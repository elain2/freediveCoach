// SERVER ONLY. 모델 응답을 다이빙 로그 스키마로 정리한다. (클라이언트 타입: src/lib/types.ts의 DiveLog)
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

const MAX_ITEMS = 10;

/** 요약이 없으면 로그로 쓸 수 없으므로 null */
export function normalizeDiveLog(raw: unknown): DiveLog | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const summary = text(r.summary, 1000);
  if (!summary) return null;

  return {
    title: text(r.title, 40) ?? '다이빙 로그',
    summary,
    discipline: text(r.discipline, 20),
    location: text(r.location, 100),
    depthM: positive(r.depthM),
    distanceM: positive(r.distanceM),
    diveTimeSec: positive(r.diveTimeSec),
    waterTempC: finite(r.waterTempC),
    conditions: text(r.conditions, 300),
    buddy: text(r.buddy, 100),
    equalization: text(r.equalization, 300),
    bodyFeeling: text(r.bodyFeeling, 300),
    wentWell: list(r.wentWell),
    toImprove: list(r.toImprove),
    nextSteps: list(r.nextSteps),
  };
}

function text(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().slice(0, max);
  return t && t.toLowerCase() !== 'null' ? t : null;
}

function finite(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function positive(v: unknown): number | null {
  const n = finite(v);
  return n != null && n > 0 ? n : null;
}

function list(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((i) => text(i, 300)).filter((i): i is string => i != null).slice(0, MAX_ITEMS);
}
