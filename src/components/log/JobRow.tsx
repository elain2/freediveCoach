import { formatDuration } from '../../lib/diveLogText';
import { baseName, downloadBlob } from '../../lib/download';
import ProgressBar, { percent } from './ProgressBar';
import type { LogJob } from './useLogJobs';

const STATUS_LABEL: Record<LogJob['status'], string> = {
  extracting: '추출 대기',
  failed: '추출 실패',
  ready: '작성 대기',
  writing: '로그 작성 중',
  done: '✓ 로그 작성됨',
};

interface Props {
  job: LogJob;
  queued: boolean; // 이번 작성 묶음에서 아직 차례가 오지 않은 파일
  onRemove: () => void;
}

export default function JobRow({ job, queued, onRemove }: Props) {
  const { audio, progress } = job;
  const status = progress
    ? `${progress.label} · ${percent(progress.ratio)}`
    : queued
      ? '작성 차례 기다리는 중'
      : STATUS_LABEL[job.status];
  return (
    <li className="rounded-xl border border-[var(--line)] bg-card/40 p-3.5">
      <div className="flex items-center gap-3">
        {progress && <span className="sonar flex-none" />}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{job.file.name}</div>
          <div className={`mono text-[11px] ${job.status === 'done' ? 'text-aqua' : 'text-muted'}`}>
            {status}
            {audio && ` · ${formatDuration(audio.durationSec)}`}
          </div>
        </div>
        {job.status !== 'writing' && !queued && (
          <button onClick={onRemove} className="mono flex-none px-1 text-[12px] text-muted hover:text-coral">
            빼기
          </button>
        )}
      </div>

      {progress && (
        <div className="mt-2.5">
          <ProgressBar ratio={progress.ratio} label={`${job.file.name} ${progress.label}`} />
        </div>
      )}

      {job.audioUrl && audio && (
        <div className="mt-3 flex items-center gap-2">
          <audio src={job.audioUrl} controls preload="metadata" className="h-9 min-w-0 flex-1" />
          <button
            onClick={() => downloadBlob(audio.wav, `${baseName(job.file.name)}.wav`)}
            className="flex-none rounded-lg border border-[var(--line)] px-3 py-1.5 text-[12px] font-semibold hover:border-aqua hover:text-aqua"
          >
            음성 저장
          </button>
        </div>
      )}

      {job.error && <p className="mt-2 text-[13px] text-coral">{job.error}</p>}
    </li>
  );
}
