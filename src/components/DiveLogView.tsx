import { useCallback, useEffect, useState } from 'react';
import type { DiveLogEntry } from '../lib/types';
import { deleteDiveLog, listDiveLogs, saveDiveLog } from '../lib/storage';
import { canAnalyze, getUsage, incrementUsage } from '../lib/usageLimit';
import { hasConsented } from '../lib/consent';
import { writeDiveLog } from '../lib/api';
import { dayKey, dayLabel, dayToMarkdown, groupSessions, sessionsToMarkdown } from '../lib/diveLogText';
import { GLOSSARY_KEY, parseGlossary } from '../lib/glossary';
import { loadSetting, saveSetting } from '../lib/settings';
import ConsentModal from './ConsentModal';
import PaywallModal from './PaywallModal';
import DiveLogCard from './log/DiveLogCard';
import GlossaryInput from './log/GlossaryInput';
import JobRow from './log/JobRow';
import LogActions from './log/LogActions';
import ProgressBar, { percent } from './log/ProgressBar';
import { batchRatio, useLogJobs } from './log/useLogJobs';

const MEDIA_EXTENSION = /\.(mp4|mov|m4v|webm|mkv|mp3|m4a|aac|wav|ogg|opus|flac|caf)$/i;
// 일부 브라우저는 확장자에 따라 type을 비워 두므로 이름도 함께 본다
const isMedia = (f: File) => /^(video|audio)\//.test(f.type) || MEDIA_EXTENSION.test(f.name);

export default function DiveLogView() {
  const [fresh, setFresh] = useState<DiveLogEntry[]>([]); // 이번에 작성한 로그 (파일 순서)
  const [past, setPast] = useState<DiveLogEntry[]>([]);
  const [error, setError] = useState('');
  const [paywall, setPaywall] = useState(false);
  // 동의 후 이어서 할 일 (동의 창을 띄운 동작에 따라 다르다)
  const [consentThen, setConsentThen] = useState<(() => void) | null>(null);
  const [glossaryText, setGlossaryText] = useState(() => loadSetting(GLOSSARY_KEY, ''));

  useEffect(() => {
    listDiveLogs()
      .then(setPast)
      .catch(() => setError('지난 로그를 불러오지 못했어요.'));
  }, []);

  const onEntry = useCallback(async (entry: DiveLogEntry) => {
    setFresh((es) => [...es, entry].sort((a, b) => a.createdAt - b.createdAt));
    try {
      await saveDiveLog(entry);
    } catch {
      setError('로그를 이 브라우저에 저장하지 못했어요. 복사하거나 내보내서 보관해 주세요.');
    }
  }, []);
  const { jobs, batch, addFiles, remove, writeAll } = useLogJobs(onEntry);
  const writing = batch != null;
  const overall = batch ? batchRatio(batch, jobs) : 0;

  const ready = jobs.filter((j) => j.status === 'ready');
  // 이번에 작성한 로그 + 지난 로그 (같은 로그는 하나만)
  const all = [...new Map([...past, ...fresh].map((e) => [e.id, e])).values()];
  const sessions = groupSessions(all).reverse(); // 날짜 목록은 최근 세션부터
  const extracting = jobs.some((j) => j.status === 'extracting');
  const usage = getUsage();

  const onPick = (picked: File[]) => {
    if (picked.length === 0) return;
    const media = picked.filter(isMedia);
    const skipped = picked.length - media.length;
    setError(skipped > 0 ? `영상·음성이 아닌 파일 ${skipped}개는 제외했어요.` : '');
    addFiles(media);
  };

  const onGlossaryChange = (text: string) => {
    setGlossaryText(text);
    saveSetting(GLOSSARY_KEY, text);
  };

  const run = () => {
    if (!hasConsented('audio')) return setConsentThen(() => run);
    if (ready.some((j) => !j.charged) && !canAnalyze()) return setPaywall(true);
    setError('');
    void writeAll(parseGlossary(glossaryText), incrementUsage);
  };

  /** 고친 받아쓰기로 로그만 다시 작성한다 (음성은 다시 보내지 않으므로 무료 횟수를 쓰지 않는다) */
  const onRewrite = async (entry: DiveLogEntry, transcript: string) => {
    if (!hasConsented('audio')) {
      setConsentThen(() => () => {});
      throw new Error('제3자 제공에 동의한 뒤 다시 눌러 주세요.');
    }
    const log = await writeDiveLog(transcript, parseGlossary(glossaryText));
    const updated: DiveLogEntry = { ...entry, transcript, log };
    const replace = (es: DiveLogEntry[]) => es.map((e) => (e.id === entry.id ? updated : e));
    setFresh(replace);
    setPast(replace);
    try {
      await saveDiveLog(updated);
    } catch {
      setError('로그를 이 브라우저에 저장하지 못했어요. 복사하거나 내보내서 보관해 주세요.');
    }
  };

  const onDelete = async (id: string) => {
    try {
      await deleteDiveLog(id);
      setFresh((es) => es.filter((e) => e.id !== id));
      setPast((es) => es.filter((e) => e.id !== id));
    } catch {
      setError('로그를 삭제하지 못했어요.');
    }
  };

  return (
    <div>
      <p className="mb-6 max-w-[46ch] break-keep text-[15px] text-muted">
        다이빙 영상이나 음성 메모를 올리면 음성을 추출해 다이빙 로그로 정리해 줍니다. 여러 개를 올리면 파일마다
        다이브 하나로 작성해요.
      </p>

      <label
        className="block cursor-pointer rounded-2xl border border-dashed border-[var(--line)] bg-card/30 px-7 py-11 text-center transition-colors focus-within:border-aqua hover:border-aqua"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onPick([...e.dataTransfer.files]);
        }}
      >
        <div className="mb-3.5 text-3xl">🎙️</div>
        <div className="mb-1.5 text-base font-semibold">영상 또는 음성 올리기</div>
        <div className="text-[13px] text-muted">여러 개 선택 가능 · 길이 제한 없음 · 클릭 또는 드래그</div>
        <input
          type="file"
          accept="video/*,audio/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            onPick([...(e.target.files ?? [])]);
            e.target.value = ''; // 같은 파일을 다시 고를 수 있게
          }}
        />
      </label>

      <GlossaryInput value={glossaryText} onChange={onGlossaryChange} />

      {jobs.length > 0 && (
        <>
          <ul className="mt-5 flex flex-col gap-2.5">
            {jobs.map((job) => (
              <JobRow
                key={job.id}
                job={job}
                queued={!!batch && batch.ids.indexOf(job.id) > batch.finished}
                onRemove={() => remove(job.id)}
              />
            ))}
          </ul>
          {batch && (
            <div className="mt-5">
              <div className="mono mb-1.5 flex justify-between text-[12px] text-muted">
                <span>
                  전체 {Math.min(batch.finished + 1, batch.ids.length)}/{batch.ids.length}개 작성 중
                </span>
                <span className="text-aqua">{percent(overall)}</span>
              </div>
              <ProgressBar ratio={overall} label="전체 로그 작성 진행률" />
            </div>
          )}
          <button
            onClick={run}
            disabled={writing || extracting || ready.length === 0}
            className="mt-5 w-full rounded-xl bg-aqua py-4 text-[15px] font-bold text-[#04222a] shadow-[0_8px_30px_-10px_rgba(79,224,204,.6)] transition-transform hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-45"
          >
            {writing ? `로그 작성 중… ${percent(overall)}` : ready.length > 0 ? `다이빙 로그 ${ready.length}개 작성` : '다이빙 로그 작성'}
          </button>
          <div className="mt-3 text-center text-[12px] text-muted">
            {usage.unlocked ? (
              <span className="text-aqua">오늘 무제한 사용 가능</span>
            ) : (
              <span>오늘 {usage.remaining}회 무료 남음 · 한 번에 여러 개를 작성해도 1회</span>
            )}
          </div>
        </>
      )}

      {error && (
        <div className="mt-5 rounded-xl border border-coral/35 bg-coral/10 p-4 text-[14px] text-[#ffd7c9]">{error}</div>
      )}

      {all.length > 1 && (
        <section className="mt-8 rounded-2xl border border-aqua/25 bg-aqua/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[15px] font-bold">모든 세션</div>
              <div className="mono text-[12px] text-muted">
                세션 {sessions.length}개 · 다이브 {all.length}회 · 날짜별로 묶어요
              </div>
            </div>
            <LogActions entries={all} fileName="다이빙로그-모든세션" suffix="모든 세션 " format={sessionsToMarkdown} />
          </div>
          <ul className="mt-4 divide-y divide-[var(--line)] border-t border-[var(--line)]" aria-label="날짜별 세션">
            {sessions.map((s) => (
              <li key={s.day} className="flex flex-wrap items-center justify-between gap-2 pt-2.5 [&:not(:last-child)]:pb-2.5">
                <span className="text-[14px]">
                  {dayLabel(s.day)} <span className="mono text-[12px] text-muted">· 다이브 {s.entries.length}회</span>
                </span>
                <LogActions
                  entries={s.entries}
                  fileName={`다이빙로그-${dayKey(s.day)}`}
                  suffix={`${dayLabel(s.day)} `}
                  format={dayToMarkdown}
                  compact
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="mt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-aqua">이번에 작성한 로그</h2>
            {fresh.length > 1 && <LogActions entries={fresh} fileName="다이빙로그-전체" suffix="전체 " />}
          </div>
          <div className="flex flex-col gap-4">
            {fresh.map((e, i) => (
              <DiveLogCard
                key={e.id}
                entry={e}
                diveNo={i + 1}
                onDelete={() => onDelete(e.id)}
                onRewrite={(t) => onRewrite(e, t)}
              />
            ))}
          </div>
        </section>
      )}

      {past.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-4 text-lg font-bold">지난 로그</h2>
          <div className="flex flex-col gap-4">
            {past.map((e) => (
              <DiveLogCard key={e.id} entry={e} onDelete={() => onDelete(e.id)} onRewrite={(t) => onRewrite(e, t)} />
            ))}
          </div>
        </section>
      )}

      <p className="mt-9 border-t border-[var(--line)] pt-4 text-[12px] leading-relaxed text-muted">
        영상은 이 기기 밖으로 나가지 않고, 추출한 음성만 전송돼요. 로그는 음성에서 말한 내용으로만 작성하며 이
        브라우저에 저장됩니다. 수심·시간 같은 숫자는 잘못 들릴 수 있으니 확인해 주세요.
      </p>

      {paywall && <PaywallModal onClose={() => setPaywall(false)} onUnlock={() => setPaywall(false)} />}
      {consentThen && (
        <ConsentModal
          scope="audio"
          onClose={() => setConsentThen(null)}
          onAgree={() => {
            setConsentThen(null);
            consentThen();
          }}
        />
      )}
    </div>
  );
}
