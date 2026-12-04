import { useCallback, useEffect, useRef, useState } from 'react';
import type { DiveLogEntry } from '../../lib/types';
import { chunkToBase64, extractAudio, type ExtractedAudio } from '../../lib/extractAudio';
import { transcribeAudio, writeDiveLog } from '../../lib/api';

/** 파일 하나 = 독립된 다이브 하나 */
export interface LogJob {
  id: string;
  createdAt: number; // 올린 순서. 로그에 그대로 넘겨 재시도해도 다이브 번호가 바뀌지 않게 한다
  file: File;
  status: 'extracting' | 'failed' | 'ready' | 'writing' | 'done';
  progress?: string;
  error?: string;
  audio?: ExtractedAudio;
  audioUrl?: string;
  charged?: boolean; // 무료 횟수를 이미 쓴 작업은 재시도해도 다시 차감하지 않는다
}

const message = (e: unknown) => (e instanceof Error ? e.message : '문제가 생겼어요. 다시 시도해 주세요.');

export function useLogJobs(onEntry: (entry: DiveLogEntry) => Promise<void>) {
  const [jobs, setJobs] = useState<LogJob[]>([]);
  const [writing, setWriting] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const removed = useRef(new Set<string>());
  const urls = useRef(new Map<string, string>());

  useEffect(() => {
    const created = urls.current;
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const patch = useCallback((id: string, p: Partial<LogJob>) => {
    setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...p } : j)));
  }, []);

  const extract = async ({ id, file }: LogJob) => {
    if (removed.current.has(id)) return;
    try {
      const audio = await extractAudio(file);
      if (removed.current.has(id)) return;
      const audioUrl = URL.createObjectURL(audio.wav);
      urls.current.set(id, audioUrl);
      if (audio.chunks.length === 0) {
        patch(id, { status: 'failed', audio, audioUrl, error: '소리가 거의 없어서 로그를 만들 수 없어요.' });
      } else {
        patch(id, { status: 'ready', audio, audioUrl });
      }
    } catch (e) {
      patch(id, { status: 'failed', error: message(e) });
    }
  };

  const addFiles = (files: File[]) => {
    const now = Date.now();
    const added = files.map((file, i): LogJob => ({
      id: crypto.randomUUID(),
      createdAt: now + i,
      file,
      status: 'extracting',
    }));
    setJobs((js) => [...js, ...added]);
    // 큰 영상 여러 개를 동시에 디코딩하면 메모리가 부족해지므로 하나씩 처리한다
    for (const job of added) queue.current = queue.current.then(() => extract(job));
  };

  const remove = (id: string) => {
    removed.current.add(id);
    const url = urls.current.get(id);
    if (url) URL.revokeObjectURL(url);
    urls.current.delete(id);
    setJobs((js) => js.filter((j) => j.id !== id));
  };

  const writeOne = async (job: LogJob, audio: ExtractedAudio) => {
    const texts: string[] = [];
    for (const [i, chunk] of audio.chunks.entries()) {
      patch(job.id, {
        status: 'writing',
        error: undefined,
        progress: `받아쓰는 중 ${i + 1}/${audio.chunks.length}`,
      });
      texts.push(await transcribeAudio(await chunkToBase64(audio.wav, chunk)));
    }
    const transcript = texts.filter(Boolean).join('\n');
    if (!transcript) throw new Error('말소리를 찾지 못했어요. 다이브에 대해 말한 부분이 있는지 확인해 주세요.');

    patch(job.id, { progress: '로그 정리 중' });
    await onEntry({
      id: crypto.randomUUID(),
      createdAt: job.createdAt,
      fileName: job.file.name,
      fileDate: job.file.lastModified,
      audioSec: audio.durationSec,
      transcript,
      log: await writeDiveLog(transcript),
    });
  };

  /** 대기 중인 파일을 차례로 로그로 만든다. 하나가 실패해도 나머지는 계속한다. */
  const writeAll = async (onFirstUse: () => void) => {
    const targets = jobs.filter((j) => j.status === 'ready');
    setWriting(true);
    let succeeded = false;
    for (const job of targets) {
      if (!job.audio || removed.current.has(job.id)) continue;
      try {
        await writeOne(job, job.audio);
        succeeded = true;
        patch(job.id, { status: 'done', progress: undefined });
      } catch (e) {
        patch(job.id, { status: 'ready', progress: undefined, error: message(e) });
      }
    }
    if (succeeded && targets.some((j) => !j.charged)) {
      onFirstUse();
      targets.forEach((j) => patch(j.id, { charged: true }));
    }
    setWriting(false);
  };

  return { jobs, writing, addFiles, remove, writeAll };
}
