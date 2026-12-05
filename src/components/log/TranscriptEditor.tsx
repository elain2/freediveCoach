import { useState } from 'react';

interface Props {
  transcript: string;
  onRewrite: (transcript: string) => Promise<void>;
}

/** 받아쓴 내용을 보여 주고, 잘못 들은 부분을 고쳐 로그를 다시 작성하게 한다 */
export default function TranscriptEditor({ transcript, onRewrite }: Props) {
  const [draft, setDraft] = useState<string | null>(null); // null이면 보기 모드
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (draft == null || !draft.trim()) return;
    setBusy(true);
    setError('');
    try {
      await onRewrite(draft.trim());
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '로그를 다시 작성하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const button =
    'rounded-lg border border-[var(--line)] px-3 py-1.5 text-[12px] font-semibold transition-colors hover:border-aqua hover:text-aqua disabled:opacity-45';

  return (
    <details className="mt-4 text-[13px] text-muted" open={draft != null || undefined}>
      <summary className="cursor-pointer hover:text-ink">받아쓴 내용 보기 · 고치기</summary>
      {draft == null ? (
        <>
          <p className="mt-2 whitespace-pre-wrap leading-relaxed">{transcript}</p>
          <button onClick={() => setDraft(transcript)} className={`${button} mt-2.5`}>
            ✏️ 고치고 로그 다시 작성
          </button>
        </>
      ) : (
        <>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={busy}
            rows={Math.min(12, Math.max(4, draft.split('\n').length + 2))}
            aria-label="받아쓴 내용"
            className="mt-2 w-full rounded-lg border border-[var(--line)] bg-deep p-3 text-[14px] leading-relaxed text-ink focus:border-aqua focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button onClick={submit} disabled={busy || !draft.trim()} className={`${button} text-aqua`}>
              {busy ? '다시 작성 중…' : '이 내용으로 로그 다시 작성'}
            </button>
            <button onClick={() => setDraft(null)} disabled={busy} className={button}>
              취소
            </button>
          </div>
          {error && <p className="mt-2 text-coral">{error}</p>}
        </>
      )}
    </details>
  );
}
