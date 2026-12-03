import { useState, useEffect } from 'react';
import { parseDiveSimPlan } from '../../lib/api';
import {
  type SimParams,
  type DepthAlarm,
  getTimeline,
  hasFreefall,
  mergeSimParams,
  sanitizeAlarms,
  formatTime,
} from '../../lib/diveSim';
import { loadSetting, saveSetting } from '../../lib/settings';
import { useSpeechInput } from '../../lib/useSpeechInput';

type InputMode = 'param' | 'prompt';

const MODE_STORAGE_KEY = 'descent-sim-input-mode';
const PROMPT_STORAGE_KEY = 'descent-sim-prompt';
const MAX_MOUTHFILLS = 4;
const MAX_PROMPT_LENGTH = 1000;

const PROMPT_PLACEHOLDER =
  'CWT 45m. 피닝 하강 1m/s, 22m부터 프리폴 1.2m/s. 마우스필은 15m, 30m에서 두 번 차징. 바텀 3초, 상승 0.9m/s. 하강 10m에서 이퀄 체크, 상승 중 20m에서 킥 리듬 알림.';

type NumberField = Exclude<keyof SimParams, 'mouthfillDepths'>;

const FIELDS: { key: NumberField; label: string; step: number }[] = [
  { key: 'targetDepth', label: '목표 수심 (m)', step: 1 },
  { key: 'descentSpeed', label: '피닝 하강 (m/s)', step: 0.1 },
  { key: 'freefallDepth', label: '프리폴 시작 (m, 0=없음)', step: 1 },
  { key: 'freefallSpeed', label: '프리폴 속도 (m/s)', step: 0.1 },
  { key: 'bottomHoldSec', label: '바텀 홀딩 (초)', step: 1 },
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

  const updateField = (key: NumberField, value: number) => {
    onParamsChange({ ...params, [key]: value });
  };

  const updateMouthfills = (depths: number[]) => {
    onParamsChange({ ...params, mouthfillDepths: depths });
  };

  const applyPrompt = async () => {
    speech.stop();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const raw = await parseDiveSimPlan(prompt);
      const nextParams = mergeSimParams(params, raw);
      const rawAlarms = typeof raw === 'object' && raw !== null ? (raw as { alarms?: unknown }).alarms : undefined;
      const alarms = sanitizeAlarms(rawAlarms, nextParams.targetDepth);
      onPlanParsed(nextParams, alarms);
      setNotice(`파라미터와 수심 알림 ${alarms.length}개를 설정했어요. 아래에서 알림을 고치거나 파라미터 모드에서 세부 조정할 수 있어요.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '다이브 계획을 이해하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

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

      {mode === 'param' ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {FIELDS.map((f) => (
              <label
                key={f.key}
                className={`mono text-[11px] text-muted ${
                  f.key === 'freefallSpeed' && !hasFreefall(params) ? 'opacity-50' : ''
                }`}
              >
                <span className="mb-1 block">{f.label}</span>
                <input
                  type="number"
                  min={0}
                  step={f.step}
                  value={params[f.key]}
                  onChange={(e) => updateField(f.key, Number(e.target.value))}
                  disabled={disabled}
                  className="w-full rounded bg-deep px-2.5 py-2 text-[14px] text-ink disabled:opacity-50"
                />
              </label>
            ))}
          </div>

          {/* 마우스필 차징 (여러 번) */}
          <div className="mt-4">
            <span className="mono mb-2 block text-[11px] text-muted">마우스필 차징 (m)</span>
            <div className="flex flex-wrap items-center gap-2">
              {params.mouthfillDepths.map((depth, idx) => (
                <div key={idx} className="flex items-center gap-1 rounded bg-deep pl-2.5 pr-1">
                  <span className="mono text-[11px] text-muted">{idx + 1}차</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={depth}
                    onChange={(e) =>
                      updateMouthfills(params.mouthfillDepths.map((d, i) => (i === idx ? Number(e.target.value) : d)))
                    }
                    disabled={disabled}
                    aria-label={`마우스필 ${idx + 1}차 수심`}
                    className="w-14 bg-transparent py-2 text-[14px] text-ink disabled:opacity-50"
                  />
                  {!disabled && (
                    <button
                      onClick={() => updateMouthfills(params.mouthfillDepths.filter((_, i) => i !== idx))}
                      aria-label={`마우스필 ${idx + 1}차 삭제`}
                      className="px-1 text-muted hover:text-coral"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              {!disabled && params.mouthfillDepths.length < MAX_MOUTHFILLS && (
                <button
                  onClick={() => {
                    const last = params.mouthfillDepths[params.mouthfillDepths.length - 1];
                    updateMouthfills([...params.mouthfillDepths, last ? last + 10 : 20]);
                  }}
                  className="rounded-lg bg-aqua/10 px-3 py-2 text-[12px] font-semibold text-aqua hover:bg-aqua/20"
                >
                  + 차징 추가
                </button>
              )}
              {params.mouthfillDepths.length === 0 && (
                <span className="text-[12px] text-muted">마우스필 안 함</span>
              )}
            </div>
          </div>
        </>
      ) : (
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

          {/* 현재 파라미터 요약 */}
          <div className="mono mt-4 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl bg-deep px-3.5 py-3 text-[12px] text-muted sm:grid-cols-3">
            <span>목표 <b className="text-ink">{params.targetDepth}m</b></span>
            <span>피닝 <b className="text-ink">{params.descentSpeed}m/s</b></span>
            <span>
              프리폴{' '}
              <b className="text-ink">
                {hasFreefall(params) ? `${params.freefallDepth}m · ${params.freefallSpeed}m/s` : '없음'}
              </b>
            </span>
            <span>
              마우스필{' '}
              <b className="text-ink">
                {params.mouthfillDepths.length > 0 ? params.mouthfillDepths.map((d) => `${d}m`).join(', ') : '없음'}
              </b>
            </span>
            <span>바텀 <b className="text-ink">{params.bottomHoldSec}초</b></span>
            <span>상승 <b className="text-ink">{params.ascentSpeed}m/s</b></span>
          </div>
        </>
      )}

      <p className="mono mt-4 text-[12px] text-muted">
        하강 {formatTime(descentSec)} · 상승 {formatTime(ascentSec)} · 총 <span className="text-ink">{formatTime(totalSec)}</span>
      </p>
    </div>
  );
}
