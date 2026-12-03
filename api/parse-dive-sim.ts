import type { VercelRequest, VercelResponse } from '@vercel/node';
import { callGemini, extractJson } from './_lib/gemini.js';

// 다이빙 시뮬레이터용: 자연어 다이브 계획 → 속도 구간 + 수심 알림
interface SimPlanAlarm {
  depth: number;
  label: string;
  phase: 'descent' | 'ascent' | 'both';
}

interface SimPlanSegment {
  fromDepth: number;
  speed: number;
  label: string;
  freefall?: boolean;
}

interface SimPlan {
  targetDepth?: number;
  descentSegments?: SimPlanSegment[];
  ascentSegments?: SimPlanSegment[];
  mouthfillDepths?: number[];
  bottomHoldSec?: number;
  alarms: SimPlanAlarm[];
  notes: string[];
}

const MAX_TEXT_LENGTH = 1000;
const MAX_ITEMS = 12;
const PHASES = ['descent', 'ascent', 'both'];

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const { text } = req.body as { text?: unknown };
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: '다이브 계획을 입력해 주세요.' });
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: `다이브 계획은 ${MAX_TEXT_LENGTH}자 이내로 입력해 주세요.` });
      return;
    }

    const prompt = `다음 문장은 프리다이빙 다이브 계획이다. 다이브 시뮬레이터 설정 JSON으로 구조화하라.

문장: """${text.trim()}"""

스키마 (문장에서 알 수 없는 필드는 생략):
{
  "targetDepth": 숫자(미터, 목표 수심),
  "descentSegments": [
    { "fromDepth": 숫자(미터, 이 수심부터), "speed": 숫자(m/s), "label": "짧은 한국어(피닝, 프리폴, 풀링 등)", "freefall": 불리언(프리폴 구간이면 true) }
  ],
  "ascentSegments": [
    { "fromDepth": 숫자(미터, 상승 중 이 수심부터), "speed": 숫자(m/s), "label": "짧은 한국어" }
  ],
  "mouthfillDepths": [숫자(미터)],
  "bottomHoldSec": 숫자(초, 바닥/턴 체류),
  "alarms": [{ "depth": 숫자(미터), "label": "짧은 한국어 라벨(10자 이내)", "phase": "descent|ascent|both" }],
  "notes": ["문장에 없어서 추정한 값이나 해석이 애매했던 부분을 한국어 한 문장씩"]
}

속도 구간 규칙:
- 하강/상승 중 속도가 바뀌는 지점마다 구간을 하나씩 만든다. 구간 수 제한 없이 문장에 나온 만큼 세분화하라.
- descentSegments는 fromDepth 오름차순, 첫 구간은 0. 각 구간은 다음 구간 시작(마지막은 목표 수심)까지 이어진다.
- ascentSegments는 fromDepth 내림차순, 첫 구간은 targetDepth. 각 구간은 다음 구간 시작(마지막은 수면)까지 이어진다.
- 속도 대신 구간 시간이 주어지면 거리/시간으로 m/s를 계산하라.
- "프리폴 전후"처럼 전환 지점 주변 속도를 말하면, 전환 직전·직후를 별도 구간으로 나눠라.
- 전환 수심이 문장에 없으면 종목과 목표 수심에 맞게 합리적으로 추정하고 notes에 적어라.
- 하강/상승 속도가 하나도 언급되지 않은 쪽은 해당 Segments 필드를 생략하라.

기타 규칙:
- 수심은 모두 양수 미터.
- alarms에는 마우스필·속도 전환·턴처럼 위 필드로 표현되는 이벤트를 넣지 말고, 그 밖에 특정 수심에서 하라고 한 일(이퀄라이징 체크, 세이프티 미팅, 리커버리 준비 등)만 넣어라. 하강/상승 중 언제인지 불분명하면 "both".
- alarms의 depth는 목표 수심보다 얕아야 한다. 없으면 빈 배열. notes도 없으면 빈 배열.
- 다른 말 없이 JSON만 출력(코드펜스 금지).`;

    const raw = extractJson<unknown>(await callGemini([{ text: prompt }], 4096));
    res.status(200).json(normalize(raw));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '서버 오류' });
  }
}

function normalize(raw: unknown): SimPlan {
  const p = isRecord(raw) ? raw : {};
  const plan: SimPlan = { alarms: [], notes: [] };

  const target = pos(p.targetDepth);
  if (target != null) plan.targetDepth = target;
  const descent = segments(p.descentSegments, true);
  if (descent) plan.descentSegments = descent;
  const ascent = segments(p.ascentSegments, false);
  if (ascent) plan.ascentSegments = ascent;
  if (Array.isArray(p.mouthfillDepths)) {
    plan.mouthfillDepths = p.mouthfillDepths.map(pos).filter((d): d is number => d != null).slice(0, MAX_ITEMS);
  }
  const bottom = nonNeg(p.bottomHoldSec);
  if (bottom != null) plan.bottomHoldSec = bottom;

  if (Array.isArray(p.alarms)) {
    for (const a of p.alarms.slice(0, MAX_ITEMS)) {
      if (!isRecord(a)) continue;
      const depth = pos(a.depth);
      if (depth == null) continue;
      plan.alarms.push({
        depth,
        label: typeof a.label === 'string' ? a.label.slice(0, 20) : `${depth}m`,
        phase: PHASES.includes(String(a.phase)) ? (a.phase as SimPlanAlarm['phase']) : 'both',
      });
    }
  }
  if (Array.isArray(p.notes)) {
    plan.notes = p.notes.filter((n): n is string => typeof n === 'string').map((n) => n.slice(0, 120)).slice(0, 5);
  }
  return plan;
}

function segments(raw: unknown, allowFreefall: boolean): SimPlanSegment[] | null {
  if (!Array.isArray(raw)) return null;
  const segs: SimPlanSegment[] = [];
  for (const s of raw.slice(0, MAX_ITEMS)) {
    if (!isRecord(s)) continue;
    const fromDepth = nonNeg(s.fromDepth);
    const speed = pos(s.speed);
    if (fromDepth == null || speed == null) continue;
    const seg: SimPlanSegment = { fromDepth, speed, label: typeof s.label === 'string' ? s.label.slice(0, 20) : '' };
    if (allowFreefall && s.freefall === true) seg.freefall = true;
    segs.push(seg);
  }
  return segs.length > 0 ? segs : null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function pos(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function nonNeg(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}
