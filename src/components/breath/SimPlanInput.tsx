import { useState, useEffect } from 'react';
import { parseDiveSimPlan } from '../../lib/api';
import {
  type SimParams,
  type SimpleParams,
  type DepthAlarm,
  fromSimple,
  getTimeline,
  isSimplePlan,
  mergeSimParams,
  sanitizeAlarms,
  sanitizeNotes,
  toSimple,
  formatTime,
} from '../../lib/diveSim';
import { loadSetting, saveSetting } from '../../lib/settings';
import { useSpeechInput } from '../../lib/useSpeechInput';
import { MouthfillEditor, SegmentEditor } from './PlanEditors';

type InputMode = 'param' | 'prompt';

const MODE_STORAGE_KEY = 'descent-sim-input-mode';
const PROMPT_STORAGE_KEY = 'descent-sim-prompt';
const MAX_PROMPT_LENGTH = 1000;

const PROMPT_PLACEHOLDER =
  'CWT 45m. 15m까지 1m/s 피닝, 15~22m는 0.8m/s로 천천히, 22m부터 프리폴 1.2m/s. 마우스필 15m, 30m 두 번 차징. 바텀 3초. 상승은 30m까지 0.9m/s, 이후 1.1m/s. 하강 10m 이퀄 체크, 상승 20m 킥 리듬 알림.';

const SIMPLE_FIELDS: { key: keyof SimpleParams; label: string; step: number }[] = [
  { key: 'descentSpeed', label: '피닝 하강 (m/s)', step: 0.1 },
  { key: 'freefallDepth', label: '프리폴 시작 (m, 0=없음)', step: 1 },
  { key: 'freefallSpeed', label: '프리폴 속도 (m/s)', step: 0.1 },
  { key: 'ascentSpeed', label: '상승 속도 (m/s)', step: 0.1 },
];

interface SimPlanInputProps {
  params: SimParams;
  disabled: boolean;
  onParamsChange: (params: SimParams) => void;
  onPlanParsed: (params: SimParams, alarms: DepthAlarm[]) => void;
}

export default function SimPlanInput({ params, disabled, onParamsChange, onPlanParsed }: SimPlanInputProps) {
  const [mode, setMode] = useState<InputMode>(() =>
    loadSetting(MODE_STORAGE_KEY, 'param') === 'prompt' ? 'prompt' : 'param'
  );
  const [prompt, setPrompt] = useState(() => loadSetting(PROMPT_STORAGE_KEY, ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [notes, setNotes] = useState<string[]>([]);

  // 마이크로 말한 문장은 기존 프롬프트 뒤에 이어 붙인다
  const speech = useSpeechInput({
    onFinal: (text) => {
      if (!text) return;
      setPrompt((prev) => {
        const base = prev.trimEnd();
        return (base ? `${base} ${text}` : text).slice(0, MAX_PROMPT_LENGTH);
      });
    },
  });

  useEffect(() => {
    saveSetting(MODE_STORAGE_KEY, mode);
  }, [mode]);

  useEffect(() => {
    saveSetting(PROMPT_STORAGE_KEY, prompt);
  }, [prompt]);

  const update = (patch: Partial<SimParams>) => onParamsChange({ ...params, ...patch });

  // 파라미터 모드: 고정 필드를 바꾸면 피닝 → 프리폴 → 상승 구간으로 다시 만든다
  const updateSimple = (key: keyof SimpleParams, value: number) => {
    onParamsChange(fromSimple(params, { ...toSimple(params), [key]: value }));
  };

  const applyPrompt = async () => {
    speech.stop();
    setBusy(true);
    setError('');
    setNotice('');
    setNotes([]);
    try {
      const raw = await parseDiveSimPlan(prompt);
      const body = typeof raw === 'object' && raw !== null ? (raw as { alarms?: unknown; notes?: unknown }) : {};
      const nextParams = mergeSimParams(params, raw);
      const alarms = sanitizeAlarms(body.alarms, nextParams.targetDepth);
      onPlanParsed(nextParams, alarms);
      setNotes(sanitizeNotes(body.notes));
      setNotice(
        `하강 ${nextParams.descentSegments.length}구간 · 상승 ${nextParams.ascentSegments.length}구간 · 수심 알림 ${alarms.length}개를 설정했어요. 아래에서 바로 고칠 수 있어요.`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : '다이브 계획을 이해하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const simple = toSimple(params);
  const { descentSec, ascentSec, totalSec } = getTimeline(params);

  return (
    <div className="rounded-2xl border border-[var(--line)] bg-card/40 p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold">다이브 계획</h3>
        <div className="flex rounded-lg bg-deep p-0.5">
          {(['param', 'prompt'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              disabled={disabled}
              className={`rounded-md px-3 py-1 text-[12px] font-semibold transition-colors ${
                mode === m ? 'bg-aqua text-[#04222a]' : 'text-muted hover:text-ink'
              }`}
            >
              {m === 'param' ? '파라미터' : '프롬프트'}
            </button>
          ))}
        </div>
      </div>

      {mode === 'prompt' && (
        <>
          <div className="relative">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={disabled || busy}
              rows={4}
              maxLength={MAX_PROMPT_LENGTH}
              placeholder={PROMPT_PLACEHOLDER}
              className={`w-full resize-none rounded-xl bg-deep px-3.5 py-3 text-[14px] text-ink outline-none disabled:opacity-50 ${
                speech.supported ? 'pb-12' : ''
              } ${speech.listening ? 'ring-1 ring-coral' : ''}`}
            />
            {speech.supported && (
              <button
                onClick={speech.listening ? speech.stop : speech.start}
                disabled={disabled || busy}
                aria-label={speech.listening ? '음성 입력 중지' : '마이크로 입력'}
                className={`absolute bottom-3 right-3 flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors disabled:opacity-40 ${
                  speech.listening ? 'animate-pulse bg-coral text-white' : 'bg-card text-aqua hover:bg-aqua/20'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <rect x="7" y="2.5" width="6" height="10" rx="3" />
                  <path d="M4 9.5a6 6 0 0012 0M10 15.5v2.5" />
                </svg>
                {speech.listening ? '듣는 중 · 탭해서 끝내기' : '말로 입력'}
              </button>
            )}
          </div>
          {speech.listening && speech.interim && (
            <p className="mt-2 text-[13px] italic text-muted">{speech.interim}</p>
          )}
          {speech.error && <p className="mt-2 text-[12px] text-coral">{speech.error}</p>}
          <p className="mt-2 text-[11px] text-muted">
            속도가 바뀌는 지점을 원하는 만큼 자세히 적어도 돼요. 구간마다 따로 계산해요.
          </p>
          <button
            onClick={applyPrompt}
            disabled={disabled || busy || !prompt.trim()}
            className="mt-3 w-full rounded-xl bg-aqua py-3 text-[14px] font-bold text-[#04222a] transition-transform hover:-translate-y-px disabled:opacity-45"
          >
            {busy ? 'AI가 읽는 중…' : 'AI로 파라미터·수심 알림 채우기'}
          </button>
          {error && (
            <div className="mt-3 rounded-xl border border-coral/35 bg-coral/10 p-3 text-[13px] text-[#ffd7c9]">{error}</div>
          )}
          {notice && <p className="mt-3 text-[12px] text-aqua">{notice}</p>}
          {notes.length > 0 && (
            <div className="mt-2 rounded-xl border border-amber/30 bg-amber/5 px-3.5 py-2.5 text-[12px] text-amber">
              <span className="font-semibold">AI가 추정한 부분 · 확인해 주세요</span>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 mb-3 flex items-baseline justify-between border-t border-[var(--line)] pt-4">
            <span className="text-[13px] font-semibold">파라미터</span>
            <span className="text-[11px] text-muted">AI가 채운 값을 바로 고칠 수 있어요</span>
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="mono text-[11px] text-muted">
          <span className="mb-1 block">목표 수심 (m)</span>
          <input
            type="number"
            min={1}
            step={1}
            value={params.targetDepth}
            onChange={(e) => update({ targetDepth: Number(e.target.value) })}
            disabled={disabled}
            className="w-full rounded bg-deep px-2.5 py-2 text-[14px] text-ink disabled:opacity-50"
          />
        </label>
        <label className="mono text-[11px] text-muted">
          <span className="mb-1 block">바텀 홀딩 (초)</span>
          <input
            type="number"
            min={0}
            step={1}
            value={params.bottomHoldSec}
            onChange={(e) => update({ bottomHoldSec: Number(e.target.value) })}
            disabled={disabled}
            className="w-full rounded bg-deep px-2.5 py-2 text-[14px] text-ink disabled:opacity-50"
          />
        </label>
      </div>

      {mode === 'param' ? (
        <>
          {!isSimplePlan(params) && (
            <p className="mt-3 rounded-lg bg-amber/10 px-3 py-2 text-[12px] text-amber">
              프롬프트 모드에서 만든 세부 속도 구간이 있어요. 아래 속도 값을 바꾸면 피닝·프리폴·상승 기본 구간으로 단순화돼요.
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-3">
            {SIMPLE_FIELDS.map((f) => (
              <label
                key={f.key}
                className={`mono text-[11px] text-muted ${
                  f.key === 'freefallSpeed' && simple.freefallDepth === 0 ? 'opacity-50' : ''
                }`}
              >
                <span className="mb-1 block">{f.label}</span>
                <input
                  type="number"
                  min={0}
                  step={f.step}
                  value={simple[f.key]}
                  onChange={(e) => updateSimple(f.key, Number(e.target.value))}
                  disabled={disabled}
                  className="w-full rounded bg-deep px-2.5 py-2 text-[14px] text-ink disabled:opacity-50"
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-4 space-y-4">
          <SegmentEditor
            kind="descent"
            segments={params.descentSegments}
            targetDepth={params.targetDepth}
            disabled={disabled}
            onChange={(descentSegments) => update({ descentSegments })}
          />
          <SegmentEditor
            kind="ascent"
            segments={params.ascentSegments}
            targetDepth={params.targetDepth}
            disabled={disabled}
            onChange={(ascentSegments) => update({ ascentSegments })}
          />
        </div>
      )}

      <div className="mt-4">
        <MouthfillEditor
          depths={params.mouthfillDepths}
          disabled={disabled}
          onChange={(mouthfillDepths) => update({ mouthfillDepths })}
        />
      </div>

      <p className="mono mt-4 text-[12px] text-muted">
        하강 {formatTime(descentSec)} · 상승 {formatTime(ascentSec)} · 총 <span className="text-ink">{formatTime(totalSec)}</span>
      </p>
    </div>
  );
}
