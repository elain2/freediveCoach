import { NoAudioTrackError, extractAacFromMp4 } from './mp4Audio';
import { SAMPLE_RATE, WAV_HEADER_BYTES, planChunks, wavHeader, type ChunkRange } from './pcm';

export interface ExtractedAudio {
  wav: Blob; // 16kHz 모노 16bit
  durationSec: number;
  chunks: ChunkRange[]; // 무음을 뺀 전송 단위
}

/** 영상/음성 파일에서 음성 인식용 WAV를 만든다. 모두 브라우저 안에서 처리된다. */
export async function extractAudio(file: File): Promise<ExtractedAudio> {
  const decoded = await decode(file);
  const pcm = toMono16(decoded);
  return {
    wav: new Blob([wavHeader(pcm.length), pcm], { type: 'audio/wav' }),
    durationSec: decoded.duration,
    chunks: planChunks(pcm),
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

async function decode(file: File): Promise<AudioBuffer> {
  // 16kHz 컨텍스트로 디코딩하면 브라우저가 리샘플링까지 해 준다
  const ctx = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  try {
    const aac = await extractAacFromMp4(file);
    if (aac) return await ctx.decodeAudioData(aac);
  } catch (e) {
    if (e instanceof NoAudioTrackError) throw new Error('소리가 녹음되지 않은 영상이에요.');
    // 구조가 예상과 다른 파일은 아래에서 통째로 디코딩해 본다
  }
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('음성을 추출하지 못했어요. 소리가 없거나 이 브라우저가 지원하지 않는 형식이에요.');
  }
}

function toMono16(buf: AudioBuffer): Int16Array<ArrayBuffer> {
  const channels = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
  const out = new Int16Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    let sum = 0;
    for (const ch of channels) sum += ch[i];
    out[i] = Math.max(-1, Math.min(1, sum / channels.length)) * 0x7fff;
  }
  return out;
}
