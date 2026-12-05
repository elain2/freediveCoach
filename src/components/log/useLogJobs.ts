import { useCallback, useEffect, useRef, useState } from 'react';
import type { DiveLogEntry } from '../../lib/types';
import { chunkToBase64, extractAudio, type ExtractedAudio } from '../../lib/extractAudio';
import { transcribeAudio, writeDiveLog } from '../../lib/api';
import { hasSpeech } from '../../lib/diveLogText';

export interface JobProgress {
  ratio: number; // 0~1
  label: string;
}

/** 파일 하나 = 독립된 다이브 하나 */
export interface LogJob {
  id: string;
  createdAt: number; // 올린 순서. 로그에 그대로 넘겨 재시도해도 다이브 번호가 바뀌지 않게 한다
  file: File;
  status: 'extracting' | 'failed' | 'ready' | 'writing' | 'done';
  progress?: JobProgress; // 추출·작성이 실제로 진행 중일 때만
  error?: string;
  audio?: ExtractedAudio;
  audioUrl?: string;
  charged?: boolean; // 무료 횟수를 이미 쓴 작업은 재시도해도 다시 차감하지 않는다
}

/** 한 번의 '로그 작성'에 들어간 파일들 */
export interface WriteBatch {
  ids: string[];
  finished: number;
}

const message = (e: unknown) => (e instanceof Error ? e.message : '문제가 생겼어요. 다시 시도해 주세요.');

export function useLogJobs(onEntry: (entry: DiveLogEntry) => Promise<void>) {
  const [jobs, setJobs] = useState<LogJob[]>([]);
  const [batch, setBatch] = useState<WriteBatch | null>(null);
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
    // 큰 파일은 읽는 동안 수천 번 알림이 오므로 1% 단위로만 화면을 갱신한다
    let last = '';
    const onProgress = (ratio: number, label: string) => {
      const key = `${Math.floor(ratio * 100)}:${label}`;
      if (key === last) return;
      last = key;
      patch(id, { progress: { ratio, label } });
    };
    try {
      const audio = await extractAudio(file, onProgress);
      if (removed.current.has(id)) return;
      const audioUrl = URL.createObjectURL(audio.wav);
      urls.current.set(id, audioUrl);
      if (audio.chunks.length === 0) {
        patch(id, {
          status: 'failed',
          progress: undefined,
          audio,
          audioUrl,
          error: '소리가 거의 없어서 로그를 만들 수 없어요.',
        });
      } else {
        patch(id, { status: 'ready', progress: undefined, audio, audioUrl });
      }
    } catch (e) {
      patch(id, { status: 'failed', progress: undefined, error: message(e) });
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

  const writeOne = async (job: LogJob, audio: ExtractedAudio, glossary: string[]) => {
    // 진행 단계: 조각마다 받아쓰기 1단계 + 로그 정리 1단계
    const steps = audio.chunks.length + 1;
    const texts: string[] = [];
    for (const [i, chunk] of audio.chunks.entries()) {
      patch(job.id, {
        status: 'writing',
        error: undefined,
        progress: { ratio: i / steps, label: `받아쓰는 중 ${i + 1}/${audio.chunks.length}` },
      });
      texts.push(await transcribeAudio(await chunkToBase64(audio.wav, chunk), glossary));
    }
    const transcript = texts.filter(Boolean).join('\n');
    if (!hasSpeech(transcript)) {
      throw new Error('알아들을 수 있는 말소리가 없어요. 다이브에 대해 말한 부분이 있는지, 잡음이 너무 크지 않은지 확인해 주세요.');
    }

    patch(job.id, { progress: { ratio: (steps - 1) / steps, label: '로그 정리 중' } });
    await onEntry({
      id: crypto.randomUUID(),
      createdAt: job.createdAt,
      fileName: job.file.name,
      fileDate: job.file.lastModified,
      audioSec: audio.durationSec,
      transcript,
      log: await writeDiveLog(transcript, glossary),
    });
  };

  /** 대기 중인 파일을 차례로 로그로 만든다. 하나가 실패해도 나머지는 계속한다. */
  const writeAll = async (glossary: string[], onFirstUse: () => void) => {
    const targets = jobs.filter((j) => j.status === 'ready');
    setBatch({ ids: targets.map((j) => j.id), finished: 0 });
    let succeeded = false;
    for (const job of targets) {
      if (job.audio && !removed.current.has(job.id)) {
        try {
          await writeOne(job, job.audio, glossary);
          succeeded = true;
          patch(job.id, { status: 'done', progress: undefined });
        } catch (e) {
          patch(job.id, { status: 'ready', progress: undefined, error: message(e) });
        }
      }
      setBatch((b) => b && { ...b, finished: b.finished + 1 });
    }
    if (succeeded && targets.some((j) => !j.charged)) {
      onFirstUse();
      targets.forEach((j) => patch(j.id, { charged: true }));
    }
    setBatch(null);
  };

  return { jobs, batch, addFiles, remove, writeAll };
}

/** 이번 작성 묶음 전체의 진행률: 끝난 파일 수 + 진행 중인 파일의 진행률 */
export function batchRatio(batch: WriteBatch, jobs: LogJob[]): number {
  const current = jobs.find((j) => batch.ids.includes(j.id) && j.status === 'writing');
  return batch.ids.length ? (batch.finished + (current?.progress?.ratio ?? 0)) / batch.ids.length : 0;
}
