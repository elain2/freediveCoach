import type { DiveSimMilestone, DiveContraction } from './types';
import { ALARM_SOUNDS, type AlarmSoundType } from './audio';

// 다이브 시뮬레이터 파라미터. 시간은 속도에서 계산한다.
export interface SimParams {
  targetDepth: number;
  descentSpeed: number;      // 프리폴 전 피닝 하강 (m/s)
  freefallDepth: number;     // 프리폴 시작 수심 (0 = 프리폴 없음)
  freefallSpeed: number;     // 프리폴 하강 (m/s)
  mouthfillDepths: number[]; // 마우스필 차징 수심 (여러 번 가능)
  bottomHoldSec: number;
  ascentSpeed: number;       // m/s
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

export const DEFAULT_PARAMS: SimParams = {
  targetDepth: 40,
  descentSpeed: 1.0,
  freefallDepth: 25,
  freefallSpeed: 1.3,
  mouthfillDepths: [30],
  bottomHoldSec: 0,
  ascentSpeed: 1.0,
};

export const ALARM_PHASE_LABELS: Record<AlarmPhase, string> = {
  descent: '하강',
  ascent: '상승',
  both: '하강+상승',
};

const MIN_SPEED = 0.1;

export function hasFreefall(p: SimParams): boolean {
  return p.freefallDepth > 0 && p.freefallDepth < p.targetDepth;
}

// 하강 중 해당 수심에 도달하는 시각
export function descentTimeAt(depth: number, p: SimParams): number {
  const descentSpeed = Math.max(MIN_SPEED, p.descentSpeed);
  if (!hasFreefall(p) || depth <= p.freefallDepth) return depth / descentSpeed;
  return p.freefallDepth / descentSpeed + (depth - p.freefallDepth) / Math.max(MIN_SPEED, p.freefallSpeed);
}

export function getTimeline(p: SimParams) {
  const descentSec = descentTimeAt(p.targetDepth, p);
  const ascentStartSec = descentSec + p.bottomHoldSec;
  const ascentSec = p.targetDepth / Math.max(MIN_SPEED, p.ascentSpeed);
  return { descentSec, ascentStartSec, ascentSec, totalSec: ascentStartSec + ascentSec };
}

// 상승 중 해당 수심에 도달하는 시각
function ascentTimeAt(depth: number, p: SimParams): number {
  return getTimeline(p).ascentStartSec + (p.targetDepth - depth) / Math.max(MIN_SPEED, p.ascentSpeed);
}

export function mouthfillLabel(idx: number, count: number): string {
  return count > 1 ? `마우스필 ${idx + 1}차` : '마우스필';
}

export function calculateMilestones(p: SimParams, alarms: DepthAlarm[]): SimMilestone[] {
  const { targetDepth, bottomHoldSec } = p;
  const { descentSec, ascentStartSec, totalSec } = getTimeline(p);
  const milestones: SimMilestone[] = [{ depth: 0, timeSec: 0, label: '수면 출발', event: 'surface' }];

  const mouthfills = p.mouthfillDepths.filter((d) => d > 0 && d < targetDepth);
  mouthfills.forEach((depth, idx) => {
    milestones.push({
      depth,
      timeSec: descentTimeAt(depth, p),
      label: mouthfillLabel(idx, mouthfills.length),
      event: 'mouthfill',
    });
  });

  if (hasFreefall(p)) {
    milestones.push({ depth: p.freefallDepth, timeSec: descentTimeAt(p.freefallDepth, p), label: '프리폴', event: 'freefall' });
  }

  milestones.push({ depth: targetDepth, timeSec: descentSec, label: '턴', event: 'turn' });
  if (bottomHoldSec > 0) {
    milestones.push({ depth: targetDepth, timeSec: ascentStartSec, label: '상승 시작', event: 'ascent' });
  }
  milestones.push({ depth: 0, timeSec: totalSec, label: '수면 복귀', event: 'complete' });

  alarms.forEach((alarm) => {
    if (alarm.depth <= 0 || alarm.depth >= targetDepth) return;
    if (alarm.phase === 'descent' || alarm.phase === 'both') {
      milestones.push({
        depth: alarm.depth,
        timeSec: descentTimeAt(alarm.depth, p),
        label: `${alarm.label} (하강)`,
        event: 'freefall',
        alarmSound: alarm.sound,
      });
    }
    if (alarm.phase === 'ascent' || alarm.phase === 'both') {
      milestones.push({
        depth: alarm.depth,
        timeSec: ascentTimeAt(alarm.depth, p),
        label: `${alarm.label} (상승)`,
        event: 'ascent',
        alarmSound: alarm.sound,
      });
    }
  });

  return milestones.sort((a, b) => a.timeSec - b.timeSec);
}

export function getCurrentDepth(elapsedSec: number, p: SimParams): number {
  const { descentSec, ascentStartSec, totalSec } = getTimeline(p);
  if (elapsedSec <= 0 || elapsedSec >= totalSec) return 0;

  if (elapsedSec <= descentSec) {
    const descentSpeed = Math.max(MIN_SPEED, p.descentSpeed);
    if (!hasFreefall(p)) return elapsedSec * descentSpeed;
    const freefallStartSec = p.freefallDepth / descentSpeed;
    if (elapsedSec <= freefallStartSec) return elapsedSec * descentSpeed;
    return p.freefallDepth + (elapsedSec - freefallStartSec) * Math.max(MIN_SPEED, p.freefallSpeed);
  }

  if (elapsedSec <= ascentStartSec) return p.targetDepth;
  return p.targetDepth - (elapsedSec - ascentStartSec) * Math.max(MIN_SPEED, p.ascentSpeed);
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

export function mergeSimParams(base: SimParams, raw: unknown): SimParams {
  if (!isRecord(raw)) return base;
  const targetDepth = positive(raw.targetDepth) ?? base.targetDepth;
  const mouthfillDepths = Array.isArray(raw.mouthfillDepths)
    ? raw.mouthfillDepths
        .map(positive)
        .filter((d): d is number => d !== null && d < targetDepth)
        .sort((a, b) => a - b)
        .slice(0, 4)
    : base.mouthfillDepths;
  return {
    targetDepth,
    descentSpeed: positive(raw.descentSpeed) ?? base.descentSpeed,
    freefallDepth: nonNegative(raw.freefallDepth) ?? base.freefallDepth,
    freefallSpeed: positive(raw.freefallSpeed) ?? base.freefallSpeed,
    mouthfillDepths,
    bottomHoldSec: nonNegative(raw.bottomHoldSec) ?? base.bottomHoldSec,
    ascentSpeed: positive(raw.ascentSpeed) ?? base.ascentSpeed,
  };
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
