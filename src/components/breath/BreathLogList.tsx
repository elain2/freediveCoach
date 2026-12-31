import { useState } from 'react';
import type { BreathLogEntry } from '../../lib/types';
import { summarizeBreathLog } from '../../lib/breathLog';
import { formatTime, formatTimeCompact } from '../../lib/breathTable';

interface BreathLogListProps {
  logs: BreathLogEntry[];
  error: string;
  onDelete: (id: string) => void;
}

export default function BreathLogList({ logs, error, onDelete }: BreathLogListProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section className="mt-10">
      <h2 className="mb-3 text-[17px] font-bold">훈련 로그</h2>
      {error && (
        <p role="alert" className="mb-3 text-[13px] text-coral">
          {error}
        </p>
      )}
      {logs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-[14px] text-muted">
          아직 훈련 로그가 없어요. 1라운드 이상 마치면 자동으로 저장됩니다.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {logs.map((log) => (
            <BreathLogRow
              key={log.id}
              log={log}
              open={openId === log.id}
              onToggle={() => setOpenId(openId === log.id ? null : log.id)}
              onDelete={() => onDelete(log.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

interface BreathLogRowProps {
  log: BreathLogEntry;
  open: boolean;
  onToggle: () => void;
  onDelete: () => void;
}

function BreathLogRow({ log, open, onToggle, onDelete }: BreathLogRowProps) {
  const { finished, holdSec, contractionCount, firstContractionSec } = summarizeBreathLog(log);

  return (
    <article className="rounded-xl border border-[var(--line)] bg-card/40 transition-colors hover:border-aqua">
      <div className="flex items-center gap-3 p-3.5">
        <button className="min-w-0 flex-1 text-left" onClick={onToggle} aria-expanded={open}>
          <div className="text-[14px] font-semibold">
            {log.mode === 'co2' ? 'CO₂' : 'O₂'} 테이블 · PB {formatTime(log.pbSec)}
          </div>
          <div className="mono mt-0.5 text-[11px] text-muted">
            {new Date(log.createdAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}
          </div>
          <div className="mt-1.5 text-[13px]">
            {log.completedRounds}/{log.rounds.length} 라운드
            {!finished && <span className="text-amber"> · 중단</span>} · 숨참기 {formatTimeCompact(holdSec)}
          </div>
          <div className="text-[13px] text-muted">
            {firstContractionSec === null
              ? '컨트랙션 기록 없음'
              : `첫 컨트랙션 ${formatTime(firstContractionSec)} · 총 ${contractionCount}회`}
          </div>
        </button>
        <button onClick={onDelete} className="mono flex-none px-2 py-1 text-[12px] text-muted hover:text-coral">
          삭제
        </button>
      </div>
      {open && <BreathLogRounds log={log} />}
    </article>
  );
}

function BreathLogRounds({ log }: { log: BreathLogEntry }) {
  return (
    <table className="w-full border-t border-[var(--line)] text-[13px]">
      <thead>
        <tr className="text-muted">
          <th className="py-2 pl-4 text-left font-medium">라운드</th>
          <th className="py-2 text-center font-medium">호흡</th>
          <th className="py-2 text-center font-medium">숨참기</th>
          <th className="py-2 pr-4 text-center font-medium">컨트랙션</th>
        </tr>
      </thead>
      <tbody>
        {log.rounds.map((r, i) => {
          const contractions = log.contractions[i];
          const done = i < log.completedRounds;
          return (
            <tr key={r.round} className={`border-t border-[var(--line)] ${done ? '' : 'text-muted'}`}>
              <td className="py-2 pl-4">
                {r.round}
                {!done && <span className="ml-1.5 text-[11px]">미완료</span>}
              </td>
              <td className="mono py-2 text-center">{formatTime(r.breatheSec)}</td>
              <td className="mono py-2 text-center">{formatTime(r.holdSec)}</td>
              <td className="mono py-2 pr-4 text-center text-[12px]">
                {contractions.length > 0 ? (
                  <span className="text-coral">{contractions.map(formatTime).join(', ')}</span>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
