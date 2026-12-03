import type { VercelRequest, VercelResponse } from '@vercel/node';
import { callGemini, extractJson } from './_lib/gemini.js';

// 다이빙 시뮬레이터용: 자연어 다이브 계획 → 파라미터 + 수심 알림
interface SimPlanAlarm {
  depth: number;
  label: string;
  phase: 'descent' | 'ascent' | 'both';
}

interface SimPlan {
  targetDepth?: number;
  descentSpeed?: number;
  freefallDepth?: number;
  freefallSpeed?: number;
  mouthfillDepths?: number[];
  bottomHoldSec?: number;
  ascentSpeed?: number;
  alarms: SimPlanAlarm[];
}

const MAX_TEXT_LENGTH = 1000;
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
  "descentSpeed": 숫자(m/s, 프리폴 전 피닝/풀링 하강 속도),
  "freefallDepth": 숫자(미터, 프리폴 시작 수심. 프리폴을 안 한다고 하면 0),
  "freefallSpeed": 숫자(m/s, 프리폴 하강 속도),
  "mouthfillDepths": [숫자(미터)], // 마우스필 차징 수심. 여러 번 차징하면 각각
  "bottomHoldSec": 숫자(초, 바닥/턴 체류),
  "ascentSpeed": 숫자(m/s),
  "alarms": [{ "depth": 숫자(미터), "label": "짧은 한국어 라벨(10자 이내)", "phase": "descent|ascent|both" }]
}

규칙:
- 수심은 모두 양수 미터.
- 속도 대신 구간 시간이 주어지면 거리/시간으로 m/s를 계산하라.
- alarms에는 마우스필·프리폴·턴처럼 위 필드로 표현되는 이벤트를 넣지 말고, 그 밖에 특정 수심에서 하라고 한 일(이퀄라이징 체크, 세이프티 미팅, 킥 전환, 리커버리 준비 등)만 넣어라. 하강/상승 중 언제인지 불분명하면 "both".
- alarms의 depth는 목표 수심보다 얕아야 한다. 없으면 빈 배열.
- 다른 말 없이 JSON만 출력(코드펜스 금지).`;

    const raw = extractJson<unknown>(await callGemini([{ text: prompt }], 2048));
    res.status(200).json(normalize(raw));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '서버 오류' });
  }
}

function normalize(raw: unknown): SimPlan {
  const p = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const plan: SimPlan = { alarms: [] };

  const target = pos(p.targetDepth);
  if (target != null) plan.targetDepth = target;
  const descent = pos(p.descentSpeed);
  if (descent != null) plan.descentSpeed = descent;
  const ff = nonNeg(p.freefallDepth);
  if (ff != null) plan.freefallDepth = ff;
  const ffSpeed = pos(p.freefallSpeed);
  if (ffSpeed != null) plan.freefallSpeed = ffSpeed;
  if (Array.isArray(p.mouthfillDepths)) {
    plan.mouthfillDepths = p.mouthfillDepths.map(pos).filter((d): d is number => d != null);
  }
  const bottom = nonNeg(p.bottomHoldSec);
  if (bottom != null) plan.bottomHoldSec = bottom;
  const ascent = pos(p.ascentSpeed);
  if (ascent != null) plan.ascentSpeed = ascent;

  if (Array.isArray(p.alarms)) {
    for (const a of p.alarms) {
      if (typeof a !== 'object' || a === null) continue;
      const alarm = a as Record<string, unknown>;
      const depth = pos(alarm.depth);
      if (depth == null) continue;
      plan.alarms.push({
        depth,
        label: typeof alarm.label === 'string' ? alarm.label.slice(0, 20) : `${depth}m`,
        phase: PHASES.includes(String(alarm.phase)) ? (alarm.phase as SimPlanAlarm['phase']) : 'both',
      });
    }
  }
  return plan;
}

function pos(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function nonNeg(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}
