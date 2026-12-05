import { NoAudioTrackError, extractAacFromMp4 } from './mp4Audio';
import {
  SAMPLE_RATE,
  WAV_HEADER_BYTES,
  normalizeLoudness,
  planChunks,
  toInt16,
  wavHeader,
  type ChunkRange,
} from './pcm';

export interface ExtractedAudio {
  wav: Blob; // 16kHz 모노 16bit, 말소리가 잘 들리게 보정한 음성
  durationSec: number;
  chunks: ChunkRange[]; // 무음을 뺀 전송 단위
}

export type ProgressFn = (ratio: number, label: string) => void;

// 단계별 진행률 구간: 읽기 0~70%, 디코딩 70~85%, 보정 85~100%
const READ_END = 0.7;
const DECODE_END = 0.85;

/** 영상/음성 파일에서 음성 인식용 WAV를 만든다. 모두 브라우저 안에서 처리된다. */
export async function extractAudio(file: File, onProgress: ProgressFn = () => {}): Promise<ExtractedAudio> {
  const decoded = await decode(file, onProgress);
  const mono = downmix(decoded);
  if (mono.length === 0) throw new Error('소리가 녹음되지 않은 파일이에요.');

  onProgress(DECODE_END, '말소리 보정 중');
  const filtered = await enhanceSpeech(mono);
  // 무음 판단과 자르는 위치는 음량을 키우기 전 소리로 정한다 (잡음이 커져 말소리로 오인되지 않게)
  const chunks = planChunks(toInt16(filtered));
  const pcm = toInt16(normalizeLoudness(filtered));
  onProgress(1, '추출 완료');

  return {
    wav: new Blob([wavHeader(pcm.length), pcm], { type: 'audio/wav' }),
    durationSec: decoded.duration,
    chunks,
  };
}

/** WAV의 한 구간을 독립된 WAV로 잘라 base64로 돌려준다 (data: 접두어 없음) */
export function chunkToBase64(wav: Blob, { start, end }: ChunkRange): Promise<string> {
  const body = wav.slice(WAV_HEADER_BYTES + start * 2, WAV_HEADER_BYTES + end * 2);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(new Error('음성을 읽지 못했어요.'));
    reader.readAsDataURL(new Blob([wavHeader(end - start), body]));
  });
}

async function decode(file: File, onProgress: ProgressFn): Promise<AudioBuffer> {
  // 16kHz 컨텍스트로 디코딩하면 브라우저가 리샘플링까지 해 준다
  const ctx = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  try {
    onProgress(0, '음성 트랙 읽는 중');
    const aac = await extractAacFromMp4(file, (r) => onProgress(r * READ_END, '음성 트랙 읽는 중'));
    if (aac) {
      onProgress(READ_END, '음성 디코딩 중');
      return await ctx.decodeAudioData(aac);
    }
  } catch (e) {
    if (e instanceof NoAudioTrackError) throw new Error('소리가 녹음되지 않은 영상이에요.');
    // 구조가 예상과 다른 파일은 아래에서 통째로 디코딩해 본다
  }
  try {
    const data = await readAll(file, (r) => onProgress(r * READ_END, '파일 읽는 중'));
    onProgress(READ_END, '음성 디코딩 중');
    return await ctx.decodeAudioData(data);
  } catch {
    throw new Error('음성을 추출하지 못했어요. 소리가 없거나 이 브라우저가 지원하지 않는 형식이에요.');
  }
}

/** file.arrayBuffer()와 같지만 읽은 만큼 진행률을 알린다 */
async function readAll(file: Blob, onProgress: (ratio: number) => void): Promise<ArrayBuffer> {
  const out = new Uint8Array(file.size);
  const reader = file.stream().getReader();
  let pos = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out.set(value, pos);
    pos += value.length;
    onProgress(file.size ? pos / file.size : 1);
  }
  return out.buffer;
}

function downmix(buf: AudioBuffer): Float32Array<ArrayBuffer> {
  if (buf.numberOfChannels === 1) return buf.getChannelData(0).slice();
  const channels = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
  const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    let sum = 0;
    for (const ch of channels) sum += ch[i];
    out[i] = sum / channels.length;
  }
  return out;
}

/**
 * 말소리를 또렷하게: 바람·보트 엔진 같은 100Hz 이하 저음을 깎고,
 * 하우징 안에서 녹음돼 먹먹해진 자음 대역(약 3kHz)을 살짝 키운다.
 */
async function enhanceSpeech(mono: Float32Array<ArrayBuffer>): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, mono.length, SAMPLE_RATE);
  const buffer = ctx.createBuffer(1, mono.length, SAMPLE_RATE);
  buffer.copyToChannel(mono, 0);
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const lowCut = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 100, Q: Math.SQRT1_2 });
  const presence = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 3000, Q: 1, gain: 4 });
  source.connect(lowCut).connect(presence).connect(ctx.destination);
  source.start();
  return (await ctx.startRendering()).getChannelData(0);
}
