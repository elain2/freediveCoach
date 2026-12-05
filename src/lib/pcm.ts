// 음성 인식용 PCM 유틸: WAV 헤더, 전송 조각 나누기, 음량 맞춤 (브라우저 API에 의존하지 않음)

export const SAMPLE_RATE = 16_000;
export const WAV_HEADER_BYTES = 44;

/** 조각 하나의 최대 길이. 90초 WAV는 base64로 약 3.9MB — Vercel 본문 한도(4.5MB) 안쪽 */
const MAX_CHUNK_SEC = 90;
/** 말 중간에서 끊기지 않도록 조각 끝에서 이만큼을 훑어 가장 조용한 지점을 찾는다 */
const CUT_SEARCH_SEC = 15;
const CUT_WINDOW = SAMPLE_RATE / 5;
/** 이보다 작으면 무음으로 본다 (약 -54dBFS) */
const SILENCE_PEAK = 65;

export interface ChunkRange {
  start: number; // 샘플 단위
  end: number;
}

/** 16bit 모노 PCM을 전송용 조각으로 나눈다. 무음 조각은 뺀다. */
export function planChunks(pcm: Int16Array): ChunkRange[] {
  const max = MAX_CHUNK_SEC * SAMPLE_RATE;
  const ranges: ChunkRange[] = [];
  let start = 0;
  while (start < pcm.length) {
    const end = pcm.length - start <= max ? pcm.length : quietestPoint(pcm, start + max - CUT_SEARCH_SEC * SAMPLE_RATE, start + max);
    if (!isSilent(pcm, start, end)) ranges.push({ start, end });
    start = end;
  }
  return ranges;
}

function quietestPoint(pcm: Int16Array, from: number, to: number): number {
  let best = to;
  let bestEnergy = Infinity;
  for (let w = from; w + CUT_WINDOW <= to; w += CUT_WINDOW / 2) {
    let energy = 0;
    for (let i = w; i < w + CUT_WINDOW; i++) energy += Math.abs(pcm[i]);
    if (energy < bestEnergy) {
      bestEnergy = energy;
      best = w + CUT_WINDOW / 2;
    }
  }
  return best;
}

function isSilent(pcm: Int16Array, start: number, end: number): boolean {
  for (let i = start; i < end; i++) {
    if (Math.abs(pcm[i]) > SILENCE_PEAK) return false;
  }
  return true;
}

/** 16bit 모노 WAV 헤더 */
export function wavHeader(sampleCount: number): ArrayBuffer {
  const dataBytes = sampleCount * 2;
  const buf = new ArrayBuffer(WAV_HEADER_BYTES);
  const v = new DataView(buf);
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // 모노
  v.setUint32(24, SAMPLE_RATE, true);
  v.setUint32(28, SAMPLE_RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, dataBytes, true);
  return buf;
}

/** 상위 10% 구간(대개 말소리)의 RMS를 이 크기(약 -20dBFS)에 맞춘다 */
const TARGET_RMS = 0.1;
/** 잡음만 있는 파일을 과하게 키우지 않도록 최대 26dB까지만 올린다 */
const MAX_GAIN = 20;
/** 이보다 큰 소리(물 튀는 소리 등)는 CEILING 아래로 부드럽게 눌러 찌그러지지 않게 한다 */
const LIMIT = 0.9;
const CEILING = 0.99;
const LEVEL_FRAME = SAMPLE_RATE / 20;

/** 작게 녹음된 말소리를 들리는 크기로 키운다. 입력 배열을 제자리에서 바꾼다. */
export function normalizeLoudness(x: Float32Array): Float32Array {
  const levels: number[] = [];
  for (let i = 0; i + LEVEL_FRAME <= x.length; i += LEVEL_FRAME) {
    let sum = 0;
    for (let j = i; j < i + LEVEL_FRAME; j++) sum += x[j] * x[j];
    levels.push(Math.sqrt(sum / LEVEL_FRAME));
  }
  if (levels.length === 0) return x;
  levels.sort((a, b) => a - b);
  const level = levels[Math.floor(levels.length * 0.9)];
  if (level <= 0) return x;

  const gain = Math.min(MAX_GAIN, TARGET_RMS / level);
  for (let i = 0; i < x.length; i++) {
    const y = x[i] * gain;
    const a = Math.abs(y);
    const knee = CEILING - LIMIT;
    x[i] = a <= LIMIT ? y : Math.sign(y) * (LIMIT + knee * Math.tanh((a - LIMIT) / knee));
  }
  return x;
}

export function toInt16(x: Float32Array): Int16Array<ArrayBuffer> {
  const out = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = Math.max(-1, Math.min(1, x[i])) * 0x7fff;
  return out;
}
