export type DisciplineId = 'CWT' | 'CNF' | 'FIM' | 'DYN' | 'STA';

export type AnalysisMode = 'overview' | 'segment';

export interface CategoryResult {
  name: string;
  score: number; // 1~5, 0.5 step
  note: string;
  tip: string;
}

export interface AnalysisResult {
  overall: string;
  categories: CategoryResult[];
  hook: string;
}

export interface Session {
  id: string;
  createdAt: number;
  discipline: DisciplineId;
  mode: AnalysisMode;
  segment?: { startSec: number; endSec: number };
  videoName: string;
  durationSec: number;
  frameCount: number;
  thumbnail?: string;
  result: AnalysisResult;
}

// 음성으로 작성한 다이빙 로그. 말하지 않은 항목은 null
export interface DiveLog {
  title: string;
  summary: string;
  discipline: string | null;
  location: string | null;
  depthM: number | null;
  distanceM: number | null;
  diveTimeSec: number | null;
  waterTempC: number | null;
  conditions: string | null;
  buddy: string | null;
  equalization: string | null;
  bodyFeeling: string | null;
  wentWell: string[];
  toImprove: string[];
  nextSteps: string[];
}

export interface DiveLogEntry {
  id: string;
  createdAt: number;
  fileName: string;
  fileDate: number; // 파일 수정 시각 (보통 촬영일)
  audioSec: number;
  transcript: string;
  log: DiveLog;
}

export interface DivePlan {
  discipline: DisciplineId;
  targetDepth: number;
  descentSpeed: number;
  freefallStartDepth?: number;
  freefallSpeed?: number;
  ascentSpeed: number;
  bottomTimeSec?: number;
  mouthfillDepth?: number;
  safetyMeetDepth?: number;
}

export interface ProfileMarker {
  depth: number;
  t: number;
  label: string;
  phase: 'descent' | 'ascent';
  tone: 'aqua' | 'sky' | 'amber' | 'coral';
}

export interface DiveProfile {
  points: { t: number; depth: number }[];
  ffStartDepth: number;
  totalTimeSec: number;
  descentTimeSec: number;
  ascentTimeSec: number;
  markers: ProfileMarker[];
}

// ─────────────────────────────────────────────────────────────────────────────
// 호흡 훈련 (CO2/O2 테이블)
// ─────────────────────────────────────────────────────────────────────────────

export type TableMode = 'co2' | 'o2';

export interface TableRound {
  round: number;
  breatheSec: number;
  holdSec: number;
}

export interface BreathTable {
  mode: TableMode;
  pbSec: number;
  rounds: TableRound[];
  totalTimeSec: number;
  totalHoldSec: number;
}

export type TimerPhase = 'idle' | 'breathe' | 'hold' | 'complete';

export interface BreathLogEntry {
  id: string;
  createdAt: number; // 훈련 시작 시각
  mode: TableMode;
  pbSec: number;
  rounds: TableRound[]; // 계획된 전체 라운드
  completedRounds: number; // 숨참기까지 마친 라운드 수
  contractions: number[][]; // 라운드별 컨트랙션 시점 (숨참기 시작 후 경과 초)
}

// ─────────────────────────────────────────────────────────────────────────────
// 다이브 시뮬레이션
// ─────────────────────────────────────────────────────────────────────────────

export interface DiveSimParams {
  targetDepth: number;
  neutralBuoyancy: number;
}

export interface DiveSimMilestone {
  depth: number;
  timeSec: number;
  label: string;
  event: 'surface' | 'mouthfill' | 'freefall' | 'segment' | 'turn' | 'ascent' | 'complete';
}

export interface DiveContraction {
  timeSec: number;
  depth: number;
  phase: 'descent' | 'bottom' | 'ascent';
}

export const DISCIPLINES: { id: DisciplineId; label: string; ready: boolean }[] = [
  { id: 'CWT', label: '콘스턴트 웨이트 (CWT)', ready: true },
  { id: 'CNF', label: '콘스턴트 노핀 (CNF)', ready: true },
  { id: 'FIM', label: '프리 이머전 (FIM)', ready: true },
  { id: 'DYN', label: '다이나믹 (DYN)', ready: false },
  { id: 'STA', label: '스태틱 (STA)', ready: false },
];
