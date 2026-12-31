import type { BreathLogEntry, BreathTable, TimerPhase } from './types';

export interface BreathLogSummary {
  finished: boolean;
  holdSec: number; // 마친 라운드의 숨참기 합계
  contractionCount: number;
  firstContractionSec: number | null; // 훈련에서 처음 기록한 컨트랙션 (숨참기 시작 후 경과 초)
}

/** 숨참기까지 마친 라운드 수 */
export function completedRounds(phase: TimerPhase, currentRound: number, totalRounds: number): number {
  if (phase === 'idle') return 0;
  return phase === 'complete' ? totalRounds : currentRound;
}

/** 한 라운드도 마치지 못한 훈련은 남기지 않으므로 null */
export function buildBreathLog(
  session: { id: string; createdAt: number },
  table: BreathTable,
  phase: TimerPhase,
  currentRound: number,
  contractions: number[][]
): BreathLogEntry | null {
  const completed = completedRounds(phase, currentRound, table.rounds.length);
  if (completed === 0) return null;
  return {
    ...session,
    mode: table.mode,
    pbSec: table.pbSec,
    rounds: table.rounds,
    completedRounds: completed,
    contractions: table.rounds.map((_, i) => contractions[i] ?? []),
  };
}

export function summarizeBreathLog(log: BreathLogEntry): BreathLogSummary {
  const all = log.contractions.flat();
  return {
    finished: log.completedRounds >= log.rounds.length,
    holdSec: log.rounds.slice(0, log.completedRounds).reduce((sum, r) => sum + r.holdSec, 0),
    contractionCount: all.length,
    firstContractionSec: all[0] ?? null,
  };
}
