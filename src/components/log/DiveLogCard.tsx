import type { DiveLogEntry } from '../../lib/types';
import { logFields, logLists } from '../../lib/diveLogText';
import { baseName } from '../../lib/download';
import LogActions from './LogActions';
import TranscriptEditor from './TranscriptEditor';

interface Props {
  entry: DiveLogEntry;
  diveNo?: number;
  onDelete: () => void;
  onRewrite: (transcript: string) => Promise<void>;
}

export default function DiveLogCard({ entry, diveNo, onDelete, onRewrite }: Props) {
  const { log } = entry;
  return (
    <article className="rounded-2xl border border-[var(--line)] bg-card/50 p-5">
      <div className="mono mb-1 flex items-center justify-between gap-3 text-[11px] text-muted">
        <span className="min-w-0 truncate">
          {diveNo && <span className="text-aqua">다이브 {diveNo} · </span>}
          {new Date(entry.fileDate).toLocaleDateString('ko-KR')} · {entry.fileName}
        </span>
        <button onClick={onDelete} className="flex-none hover:text-coral">
          삭제
        </button>
      </div>
      <h3 className="text-[18px] font-bold">{log.title}</h3>
      <p className="mt-2 text-[14.5px] leading-relaxed">{log.summary}</p>

      {logFields(log).length > 0 && (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl bg-white/[0.03] p-3.5 text-[14px]">
          {logFields(log).map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-muted">{name}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {logLists(log).map(([name, items]) => (
        <div key={name} className="mt-4">
          <h4 className="mb-1 text-[13px] font-semibold text-aqua">{name}</h4>
          <ul className="list-disc space-y-1 pl-5 text-[14px]">
            {items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      ))}

      {/* 다시 작성하면 내용이 바뀌므로 key로 편집 상태를 초기화한다 */}
      <TranscriptEditor key={entry.transcript} transcript={entry.transcript} onRewrite={onRewrite} />

      <div className="mt-4">
        <LogActions entries={[entry]} fileName={`${baseName(entry.fileName)}-다이빙로그`} />
      </div>
    </article>
  );
}
