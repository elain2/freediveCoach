import type { DiveSimMilestone, DiveContraction } from './types';
import { ALARM_SOUNDS, type AlarmSoundType } from './audio';

// 속도 구간: fromDepth부터 다음 구간 시작(또는 끝)까지 이 속도로 이동한다.
// 하강 첫 구간은 수면(0), 상승 첫 구간은 목표 수심에서 시작하는 것으로 간주한다.
export interface SpeedSegment {
  fromDepth: number;
  speed: number;     // m/s
  label: string;     // 예: 피닝, 프리폴, 킥 전환
  freefall?: boolean; // 하강 전용: 프리폴 구간 표시
}

// 다이브 시뮬레이터 파라미터. 시간은 구간 속도에서 계산한다.
export interface SimParams {
  targetDepth: number;
  descentSegments: SpeedSegment[];
  mouthfillDepths: number[]; // 마우스필 차징 수심 (여러 번 가능)
  bottomHoldSec: number;
  ascentSegments: SpeedSegment[];
}

// 파라미터 모드의 고정 입력값 (피닝 → 프리폴 → 상승 한 가지 모양)
export interface SimpleParams {
  descentSpeed: number;
  freefallDepth: number; // 0 = 프리폴 없음
  freefallSpeed: number;
  ascentSpeed: number;
}

export type AlarmPhase = 'descent' | 'ascent' | 'both';

// 사용자 정의 수심 알림
export interface DepthAlarm {
  id: string;
  depth: number;
  label: string;
  phase: AlarmPhase;
  sound: AlarmSoundType;
}

export interface SimMilestone extends DiveSimMilestone {
  alarmSound?: AlarmSoundType;
}

export const ALARM_PHASE_LABELS: Record<AlarmPhase, string> = {
  descent: '하강',
  ascent: '상승',
  both: '하강+상승',
};

export const MAX_SEGMENTS = 12;
const MIN_SPEED = 0.1;
const DEFAULT_FREEFALL_SPEED = 1.3;

export function fromSimple(base: Pick<SimParams, 'targetDepth' | 'mouthfillDepths' | 'bottomHoldSec'>, s: SimpleParams): SimParams {
  const descentSegments: SpeedSegment[] = [{ fromDepth: 0, speed: s.descentSpeed, label: '피닝' }];
  if (s.freefallDepth > 0 && s.freefallDepth < base.targetDepth) {
    descentSegments.push({ fromDepth: s.freefallDepth, speed: s.freefallSpeed, label: '프리폴', freefall: true });
  }
  return {
    targetDepth: base.targetDepth,
    mouthfillDepths: base.mouthfillDepths,
    bottomHoldSec: base.bottomHoldSec,
    descentSegments,
    ascentSegments: [{ fromDepth: base.targetDepth, speed: s.ascentSpeed, label: '상승' }],
  };
}

export const DEFAULT_PARAMS: SimParams = fromSimple(
  { targetDepth: 40, mouthfillDepths: [30], bottomHoldSec: 0 },
  { descentSpeed: 1.0, freefallDepth: 25, freefallSpeed: DEFAULT_FREEFALL_SPEED, ascentSpeed: 1.0 }
);

// ─────────────────────────────────────────────────────────────────────────────
// 구간 정규화 — 정렬, 범위 밖 구간 제거, 첫 구간 시작 수심 고정
// ─────────────────────────────────────────────────────────────────────────────

export function getDescentSegments(p: SimParams): SpeedSegment[] {
  const segs = p.descentSegments
    .filter((s) => s.fromDepth < p.targetDepth)
    .sort((a, b) => a.fromDepth - b.fromDepth)
    .filter((s, i, arr) => i === 0 || s.fromDepth > arr[i - 1].fromDepth);
  if (segs.length === 0) return [{ fromDepth: 0, speed: 1, label: '하강' }];
  return [{ ...segs[0], fromDepth: 0 }, ...segs.slice(1)];
}

export function getAscentSegments(p: SimParams): SpeedSegment[] {
  const segs = p.ascentSegments
    .filter((s) => s.fromDepth > 0)
    .sort((a, b) => b.fromDepth - a.fromDepth)
    .filter((s, i, arr) => i === 0 || s.fromDepth < arr[i - 1].fromDepth);
  // 목표 수심보다 깊은 구간은 첫 구간으로 합친다
  const deeper = segs.filter((s) => s.fromDepth >= p.targetDepth);
  const rest = segs.filter((s) => s.fromDepth < p.targetDepth);
  const first = deeper[deeper.length - 1] ?? rest.shift() ?? { fromDepth: 0, speed: 1, label: '상승' };
  return [{ ...first, fromDepth: p.targetDepth }, ...rest];
}

export function hasFreefall(p: SimParams): boolean {
  return getDescentSegments(p).some((s, i) => i > 0 && s.freefall);
}

// 프리폴 외의 속도 전환이 있는지 (구간 전환 알림 표시용)
export function hasSpeedChanges(p: SimParams): boolean {
  return getDescentSegments(p).some((s, i) => i > 0 && !s.freefall) || getAscentSegments(p).length > 1;
}

// 파라미터 모드 폼으로 그대로 표현 가능한 모양인지
export function isSimplePlan(p: SimParams): boolean {
  const d = getDescentSegments(p);
  const a = getAscentSegments(p);
  return a.length === 1 && (d.length === 1 || (d.length === 2 && !!d[1].freefall));
}

export function toSimple(p: SimParams): SimpleParams {
  const d = getDescentSegments(p);
  const ff = d.find((s, i) => i > 0 && s.freefall);
  return {
    descentSpeed: d[0].speed,
    freefallDepth: ff?.fromDepth ?? 0,
    freefallSpeed: ff?.speed ?? DEFAULT_FREEFALL_SPEED,
    ascentSpeed: getAscentSegments(p)[0].speed,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 타임라인 계산
// ─────────────────────────────────────────────────────────────────────────────

interface Leg {
  startSec: number;
  fromDepth: number;
  toDepth: number;
  speed: number;
}

function buildLegs(p: SimParams) {
  const descent: Leg[] = [];
  const d = getDescentSegments(p);
  let t = 0;
  d.forEach((seg, i) => {
    const toDepth = d[i + 1]?.fromDepth ?? p.targetDepth;
    const speed = Math.max(MIN_SPEED, seg.speed);
    descent.push({ startSec: t, fromDepth: seg.fromDepth, toDepth, speed });
    t += (toDepth - seg.fromDepth) / speed;
  });
  const descentSec = t;
  const ascentStartSec = descentSec + p.bottomHoldSec;

  const ascent: Leg[] = [];
  const a = getAscentSegments(p);
  t = ascentStartSec;
  a.forEach((seg, i) => {
    const toDepth = a[i + 1]?.fromDepth ?? 0;
    const speed = Math.max(MIN_SPEED, seg.speed);
    ascent.push({ startSec: t, fromDepth: seg.fromDepth, toDepth, speed });
    t += (seg.fromDepth - toDepth) / speed;
  });

  return { descent, ascent, descentSec, ascentStartSec, totalSec: t };
}

export function getTimeline(p: SimParams) {
  const { descentSec, ascentStartSec, totalSec } = buildLegs(p);
  return { descentSec, ascentStartSec, ascentSec: totalSec - ascentStartSec, totalSec };
}

// 하강 중 해당 수심에 도달하는 시각
function descentTimeAt(depth: number, legs: Leg[]): number {
  const leg = legs.find((l) => depth <= l.toDepth) ?? legs[legs.length - 1];
  return leg.startSec + (depth - leg.fromDepth) / leg.speed;
}

// 상승 중 해당 수심에 도달하는 시각
function ascentTimeAt(depth: number, legs: Leg[]): number {
  const leg = legs.find((l) => depth >= l.toDepth) ?? legs[legs.length - 1];
  return leg.startSec + (leg.fromDepth - depth) / leg.speed;
}

export function mouthfillLabel(idx: number, count: number): string {
  return count > 1 ? `마우스필 ${idx + 1}차` : '마우스필';
}

function segmentLabel(seg: SpeedSegment): string {
  return `${seg.label || '속도 변경'} · ${seg.speed}m/s`;
}

export function calculateMilestones(p: SimParams, alarms: DepthAlarm[]): SimMilestone[] {
  const { targetDepth, bottomHoldSec } = p;
  const legs = buildLegs(p);
  const milestones: SimMilestone[] = [{ depth: 0, timeSec: 0, label: '수면 출발', event: 'surface' }];

  const mouthfills = p.mouthfillDepths.filter((d) => d > 0 && d < targetDepth);
  mouthfills.forEach((depth, idx) => {
    milestones.push({
      depth,
      timeSec: descentTimeAt(depth, legs.descent),
      label: mouthfillLabel(idx, mouthfills.length),
      event: 'mouthfill',
    });
  });

  // 속도 구간이 바뀌는 지점
  getDescentSegments(p).forEach((seg, i) => {
    if (i === 0) return;
    milestones.push({
      depth: seg.fromDepth,
      timeSec: legs.descent[i].startSec,
      label: seg.freefall ? `프리폴 · ${seg.speed}m/s` : segmentLabel(seg),
      event: seg.freefall ? 'freefall' : 'segment',
    });
  });
  getAscentSegments(p).forEach((seg, i) => {
    if (i === 0) return;
    milestones.push({
      depth: seg.fromDepth,
      timeSec: legs.ascent[i].startSec,
      label: `${segmentLabel(seg)} (상승)`,
      event: 'segment',
    });
  });

  milestones.push({ depth: targetDepth, timeSec: legs.descentSec, label: '턴', event: 'turn' });
  if (bottomHoldSec > 0) {
    milestones.push({ depth: targetDepth, timeSec: legs.ascentStartSec, label: '상승 시작', event: 'ascent' });
  }
  milestones.push({ depth: 0, timeSec: legs.totalSec, label: '수면 복귀', event: 'complete' });

  alarms.forEach((alarm) => {
    if (alarm.depth <= 0 || alarm.depth >= targetDepth) return;
    if (alarm.phase === 'descent' || alarm.phase === 'both') {
      milestones.push({
        depth: alarm.depth,
        timeSec: descentTimeAt(alarm.depth, legs.descent),
        label: `${alarm.label} (하강)`,
        event: 'freefall',
        alarmSound: alarm.sound,
      });
    }
    if (alarm.phase === 'ascent' || alarm.phase === 'both') {
      milestones.push({
        depth: alarm.depth,
        timeSec: ascentTimeAt(alarm.depth, legs.ascent),
        label: `${alarm.label} (상승)`,
        event: 'ascent',
        alarmSound: alarm.sound,
      });
    }
  });

  return milestones.sort((a, b) => a.timeSec - b.timeSec);
}

export function getCurrentDepth(elapsedSec: number, p: SimParams): number {
  const legs = buildLegs(p);
  if (elapsedSec <= 0 || elapsedSec >= legs.totalSec) return 0;

  if (elapsedSec <= legs.descentSec) {
    const leg = [...legs.descent].reverse().find((l) => elapsedSec >= l.startSec) ?? legs.descent[0];
    return Math.min(leg.toDepth, leg.fromDepth + (elapsedSec - leg.startSec) * leg.speed);
  }
  if (elapsedSec <= legs.ascentStartSec) return p.targetDepth;

  const leg = [...legs.ascent].reverse().find((l) => elapsedSec >= l.startSec) ?? legs.ascent[0];
  return Math.max(leg.toDepth, leg.fromDepth - (elapsedSec - leg.startSec) * leg.speed);
}

export function getDivePhase(elapsedSec: number, p: SimParams): DiveContraction['phase'] {
  const { descentSec, ascentStartSec } = getTimeline(p);
  if (elapsedSec <= descentSec) return 'descent';
  if (elapsedSec <= ascentStartSec) return 'bottom';
  return 'ascent';
}

export function formatTime(sec: number): string {
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 저장값/AI 응답 검증 — 신뢰할 수 없는 값을 기본값 위에 덮어쓴다
// ─────────────────────────────────────────────────────────────────────────────

function positive(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function nonNegative(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function sanitizeSegments(raw: unknown, allowFreefall: boolean): SpeedSegment[] | null {
  if (!Array.isArray(raw)) return null;
  const segs = raw
    .filter(isRecord)
    .map((s): SpeedSegment | null => {
      const fromDepth = nonNegative(s.fromDepth);
      const speed = positive(s.speed);
      if (fromDepth === null || speed === null) return null;
      const seg: SpeedSegment = {
        fromDepth,
        speed,
        label: typeof s.label === 'string' ? s.label.trim().slice(0, 20) : '',
      };
      if (allowFreefall && s.freefall === true) seg.freefall = true;
      return seg;
    })
    .filter((s): s is SpeedSegment => s !== null)
    .sort((a, b) => (allowFreefall ? a.fromDepth - b.fromDepth : b.fromDepth - a.fromDepth))
    .slice(0, MAX_SEGMENTS);
  return segs.length > 0 ? segs : null;
}

export function mergeSimParams(base: SimParams, raw: unknown): SimParams {
  if (!isRecord(raw)) return base;
  const targetDepth = positive(raw.targetDepth) ?? base.targetDepth;
  const mouthfillDepths = Array.isArray(raw.mouthfillDepths)
    ? raw.mouthfillDepths
        .map(positive)
        .filter((d): d is number => d !== null && d < targetDepth)
        .sort((a, b) => a - b)
        .slice(0, MAX_SEGMENTS)
    : base.mouthfillDepths;
  const bottomHoldSec = nonNegative(raw.bottomHoldSec) ?? base.bottomHoldSec;

  let descentSegments = sanitizeSegments(raw.descentSegments, true) ?? base.descentSegments;
  let ascentSegments = sanitizeSegments(raw.ascentSegments, false) ?? base.ascentSegments;

  // 예전 저장 형식(고정 속도 필드) 호환
  if (!Array.isArray(raw.descentSegments) && ['descentSpeed', 'freefallDepth', 'freefallSpeed', 'ascentSpeed'].some((k) => k in raw)) {
    const simple = toSimple(base);
    const migrated = fromSimple(
      { targetDepth, mouthfillDepths, bottomHoldSec },
      {
        descentSpeed: positive(raw.descentSpeed) ?? simple.descentSpeed,
        freefallDepth: nonNegative(raw.freefallDepth) ?? simple.freefallDepth,
        freefallSpeed: positive(raw.freefallSpeed) ?? simple.freefallSpeed,
        ascentSpeed: positive(raw.ascentSpeed) ?? simple.ascentSpeed,
      }
    );
    descentSegments = migrated.descentSegments;
    ascentSegments = migrated.ascentSegments;
  }

  return { targetDepth, descentSegments, mouthfillDepths, bottomHoldSec, ascentSegments };
}

const PHASES: AlarmPhase[] = ['descent', 'ascent', 'both'];

export function sanitizeAlarms(raw: unknown, targetDepth: number): DepthAlarm[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isRecord)
    .map((a, idx): DepthAlarm | null => {
      const depth = positive(a.depth);
      if (depth === null || depth >= targetDepth) return null;
      const label = typeof a.label === 'string' && a.label.trim() ? a.label.trim().slice(0, 20) : `${depth}m`;
      const phase = PHASES.includes(a.phase as AlarmPhase) ? (a.phase as AlarmPhase) : 'both';
      const sound = ALARM_SOUNDS.some((s) => s.type === a.sound) ? (a.sound as AlarmSoundType) : 'single';
      const id = typeof a.id === 'string' ? a.id : `${Date.now()}-${idx}`;
      return { id, depth, label, phase, sound };
    })
    .filter((a): a is DepthAlarm => a !== null)
    .sort((a, b) => a.depth - b.depth);
}

export function sanitizeNotes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((n): n is string => typeof n === 'string' && n.trim() !== '').map((n) => n.trim().slice(0, 120)).slice(0, 5);
}
