import type { AnalysisResult, AnalysisMode, DisciplineId, DiveLog, DivePlan } from './types';

async function parseJsonResponse<T>(res: Response, fallbackError: string): Promise<T> {
  const text = await res.text();
  try {
    const data = JSON.parse(text);
    if (!res.ok) throw new Error(data?.error || fallbackError);
    return data as T;
  } catch (e) {
    if (e instanceof SyntaxError) {
      throw new Error(fallbackError);
    }
    throw e;
  }
}

export async function analyzeFrames(params: {
  discipline: DisciplineId;
  mode: AnalysisMode;
  segment?: { startSec: number; endSec: number };
  frames: string[];
}): Promise<AnalysisResult> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<AnalysisResult>(res, '분석 요청에 실패했어요. 잠시 후 다시 시도해 주세요.');
}

// 응답은 신뢰하지 않고 호출 측(diveSim.mergeSimParams/sanitizeAlarms)에서 검증한다
export async function parseDiveSimPlan(text: string): Promise<unknown> {
  const res = await fetch('/api/parse-dive-sim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  return parseJsonResponse<unknown>(res, '다이브 계획을 이해하지 못했어요. 잠시 후 다시 시도해 주세요.');
}

export async function parsePlan(text: string): Promise<DivePlan> {
  const res = await fetch('/api/parse-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  return parseJsonResponse<DivePlan>(res, '플랜을 이해하지 못했어요. 잠시 후 다시 시도해 주세요.');
}

/** WAV 조각(base64)을 받아쓴다. 말이 없으면 빈 문자열 */
export async function transcribeAudio(audio: string, glossary: string[]): Promise<string> {
  const fallback = '음성을 받아쓰지 못했어요. 잠시 후 다시 시도해 주세요.';
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio, glossary }),
  });
  const data = await parseJsonResponse<{ text?: unknown } | null>(res, fallback);
  if (typeof data?.text !== 'string') throw new Error(fallback);
  return data.text;
}

export async function writeDiveLog(transcript: string, glossary: string[]): Promise<DiveLog> {
  const fallback = '로그를 작성하지 못했어요. 잠시 후 다시 시도해 주세요.';
  const res = await fetch('/api/dive-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, glossary }),
  });
  const data = await parseJsonResponse<DiveLog | null>(res, fallback);
  const valid =
    typeof data?.title === 'string' &&
    typeof data.summary === 'string' &&
    [data.wentWell, data.toImprove, data.nextSteps].every(Array.isArray);
  if (!valid) throw new Error(fallback);
  return data;
}
