/**
 * MP4/MOV에서 AAC 오디오 트랙만 뽑아 ADTS 스트림으로 만든다.
 * 필요한 바이트만 slice로 읽으므로 수 GB 영상도 메모리에 통째로 올리지 않는다.
 */

export class NoAudioTrackError extends Error {}

interface Box {
  type: string;
  start: number; // 본문 시작
  end: number;
}

interface AacConfig {
  objectType: number;
  freqIndex: number;
  channels: number;
}

interface Chunk {
  offset: number;
  sizes: number[];
}

const READ_BATCH = 32;
const ADTS_HEADER = 7;
const MAX_MOOV_BYTES = 256 * 1024 * 1024;

/**
 * @returns ADTS 바이트. MP4가 아니거나 지원하지 않는 구조면 null(호출 측에서 전체 디코딩으로 폴백).
 * @throws NoAudioTrackError 오디오 트랙이 아예 없는 영상
 */
export async function extractAacFromMp4(
  file: Blob,
  onProgress?: (ratio: number) => void
): Promise<ArrayBuffer | null> {
  const moov = await readMoov(file);
  if (!moov) return null;

  const tracks = boxes(moov, 0, moov.byteLength).filter((b) => b.type === 'trak');
  const audio = tracks.filter((t) => handlerType(moov, t) === 'soun');
  if (tracks.length > 0 && audio.length === 0) throw new NoAudioTrackError();

  // 아이폰 공간 음향처럼 트랙이 여러 개면 읽을 수 있는 AAC 트랙을 쓴다
  for (const trak of audio) {
    const stbl = find(moov, trak, 'mdia', 'minf', 'stbl');
    if (!stbl) continue;
    const config = aacConfig(moov, stbl);
    const chunks = config && sampleChunks(moov, stbl);
    if (config && chunks?.length) return readAdts(file, config, chunks, onProgress);
  }
  return null;
}

async function readMoov(file: Blob): Promise<DataView | null> {
  let pos = 0;
  while (pos + 8 <= file.size) {
    const head = new DataView(await file.slice(pos, pos + 16).arrayBuffer());
    let size = head.getUint32(0);
    let headerSize = 8;
    if (size === 1 && head.byteLength >= 16) {
      size = Number(head.getBigUint64(8));
      headerSize = 16;
    } else if (size === 0) {
      size = file.size - pos;
    }
    if (size < headerSize) return null;
    if (fourcc(head, 4) === 'moov') {
      if (size > MAX_MOOV_BYTES) return null;
      return new DataView(await file.slice(pos + headerSize, pos + size).arrayBuffer());
    }
    pos += size;
  }
  return null;
}

async function readAdts(
  file: Blob,
  config: AacConfig,
  chunks: Chunk[],
  onProgress?: (ratio: number) => void
): Promise<ArrayBuffer> {
  const total = chunks.reduce((sum, c) => sum + c.sizes.reduce((a, s) => a + s + ADTS_HEADER, 0), 0);
  const out = new Uint8Array(total);
  let pos = 0;

  for (let i = 0; i < chunks.length; i += READ_BATCH) {
    const batch = chunks.slice(i, i + READ_BATCH);
    const data = await Promise.all(
      batch.map((c) => file.slice(c.offset, c.offset + c.sizes.reduce((a, s) => a + s, 0)).arrayBuffer())
    );
    batch.forEach((c, j) => {
      const bytes = new Uint8Array(data[j]);
      let read = 0;
      for (const size of c.sizes) {
        if (read + size > bytes.length) return; // 잘린 파일: 남은 만큼만 쓴다
        writeAdtsHeader(out, pos, config, size + ADTS_HEADER);
        out.set(bytes.subarray(read, read + size), pos + ADTS_HEADER);
        read += size;
        pos += size + ADTS_HEADER;
      }
    });
    onProgress?.(Math.min(1, (i + READ_BATCH) / chunks.length));
  }
  return pos === total ? out.buffer : out.buffer.slice(0, pos);
}

function writeAdtsHeader(out: Uint8Array, at: number, c: AacConfig, frameLength: number): void {
  out[at] = 0xff;
  out[at + 1] = 0xf1; // MPEG-4, CRC 없음
  out[at + 2] = ((c.objectType - 1) << 6) | (c.freqIndex << 2) | (c.channels >> 2);
  out[at + 3] = ((c.channels & 3) << 6) | (frameLength >> 11);
  out[at + 4] = (frameLength >> 3) & 0xff;
  out[at + 5] = ((frameLength & 7) << 5) | 0x1f;
  out[at + 6] = 0xfc;
}

/** stsc(청크당 샘플 수) + stsz(샘플 크기) + stco/co64(청크 위치) → 청크 목록 */
function sampleChunks(v: DataView, stbl: Box): Chunk[] | null {
  const stsc = find(v, stbl, 'stsc');
  const stsz = find(v, stbl, 'stsz');
  const stco = find(v, stbl, 'stco');
  const co64 = find(v, stbl, 'co64');
  const offsets = stco ?? co64;
  if (!stsc || !stsz || !offsets) return null;

  const fixedSize = v.getUint32(stsz.start + 4);
  const sampleCount = v.getUint32(stsz.start + 8);
  const runCount = v.getUint32(stsc.start + 4);
  const chunkCount = v.getUint32(offsets.start + 4);
  const runFirst = (i: number) => v.getUint32(stsc.start + 8 + i * 12);

  const chunks: Chunk[] = [];
  let sample = 0;
  let run = 0;
  for (let i = 0; i < chunkCount && sample < sampleCount; i++) {
    while (run + 1 < runCount && runFirst(run + 1) <= i + 1) run++;
    const perChunk = v.getUint32(stsc.start + 12 + run * 12);
    const sizes: number[] = [];
    for (let s = 0; s < perChunk && sample < sampleCount; s++, sample++) {
      sizes.push(fixedSize || v.getUint32(stsz.start + 12 + sample * 4));
    }
    const offset = stco
      ? v.getUint32(offsets.start + 8 + i * 4)
      : Number(v.getBigUint64(offsets.start + 8 + i * 8));
    chunks.push({ offset, sizes });
  }
  return chunks;
}

/** stsd의 mp4a → esds → AudioSpecificConfig. ADTS로 표현할 수 없는 설정이면 null */
function aacConfig(v: DataView, stbl: Box): AacConfig | null {
  const stsd = find(v, stbl, 'stsd');
  if (!stsd) return null;
  const entry = boxes(v, stsd.start + 8, stsd.end)[0];
  if (entry?.type !== 'mp4a') return null;

  // QuickTime은 esds를 wave 안에 넣거나 앞에 확장 필드를 두므로 위치를 직접 찾는다
  let pos = -1;
  for (let i = entry.start; i + 8 <= entry.end; i++) {
    if (fourcc(v, i) === 'esds') {
      pos = i + 8; // type(4) + version/flags(4)
      break;
    }
  }
  if (pos < 0) return null;

  while (pos < entry.end) {
    const tag = v.getUint8(pos++);
    let byte: number;
    do {
      if (pos >= entry.end) return null;
      byte = v.getUint8(pos++);
    } while (byte & 0x80);

    if (tag === 0x03) {
      const flags = v.getUint8(pos + 2);
      pos += 3;
      if (flags & 0x80) pos += 2;
      if (flags & 0x40) pos += 1 + v.getUint8(pos);
      if (flags & 0x20) pos += 2;
    } else if (tag === 0x04) {
      pos += 13;
    } else if (tag === 0x05) {
      const bits = v.getUint16(pos);
      const objectType = bits >> 11;
      const freqIndex = (bits >> 7) & 0xf;
      const channels = (bits >> 3) & 0xf;
      // HE-AAC(5, 29)는 코어가 AAC-LC라서 LC로 표기해도 디코딩된다
      const core = objectType === 5 || objectType === 29 ? 2 : objectType;
      if (core < 1 || core > 4 || freqIndex > 12 || channels < 1 || channels > 7) return null;
      return { objectType: core, freqIndex, channels };
    } else {
      return null;
    }
  }
  return null;
}

function handlerType(v: DataView, trak: Box): string {
  const hdlr = find(v, trak, 'mdia', 'hdlr');
  return hdlr ? fourcc(v, hdlr.start + 8) : '';
}

function find(v: DataView, parent: Box, ...path: string[]): Box | null {
  let cur: Box | undefined = parent;
  for (const type of path) {
    cur = boxes(v, cur.start, cur.end).find((b) => b.type === type);
    if (!cur) return null;
  }
  return cur;
}

function boxes(v: DataView, start: number, end: number): Box[] {
  const out: Box[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    const size = v.getUint32(pos);
    if (size < 8 || pos + size > end) break;
    out.push({ type: fourcc(v, pos + 4), start: pos + 8, end: pos + size });
    pos += size;
  }
  return out;
}

function fourcc(v: DataView, pos: number): string {
  return String.fromCharCode(v.getUint8(pos), v.getUint8(pos + 1), v.getUint8(pos + 2), v.getUint8(pos + 3));
}
