import { COUNT_START_OPTIONS, PREP_OPTIONS, formatPrepOption } from '../../lib/aidaCount';

interface PrepSettingsProps {
  prepSec: number;
  countStartSec: number;
  voiceEnabled: boolean;
  onPrepChange: (sec: number) => void;
  onCountStartChange: (sec: number) => void;
  onVoiceChange: (enabled: boolean) => void;
}

function OptionChips({
  options,
  value,
  onChange,
  format,
  isDisabled,
}: {
  options: number[];
  value: number;
  onChange: (sec: number) => void;
  format: (sec: number) => string;
  isDisabled?: (sec: number) => boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((sec) => (
        <button
          key={sec}
          onClick={() => onChange(sec)}
          disabled={isDisabled?.(sec)}
          className={`mono rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors disabled:opacity-30 ${
            value === sec ? 'bg-aqua text-[#04222a]' : 'bg-deep text-muted hover:text-ink'
          }`}
        >
          {format(sec)}
        </button>
      ))}
    </div>
  );
}

export default function PrepSettings({
  prepSec,
  countStartSec,
  voiceEnabled,
  onPrepChange,
  onCountStartChange,
  onVoiceChange,
}: PrepSettingsProps) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-card/40 p-5">
      <h3 className="mb-1 text-[15px] font-semibold">준비호흡</h3>
      <p className="mb-4 text-[12px] text-muted">
        준비호흡이 끝나면 OT(Official Top)와 함께 다이브가 시작돼요.
      </p>

      <div className="space-y-4">
        <div>
          <span className="mono mb-2 block text-[11px] text-muted">준비호흡 시간</span>
          <OptionChips options={PREP_OPTIONS} value={prepSec} onChange={onPrepChange} format={formatPrepOption} />
        </div>

        <div className={prepSec === 0 ? 'opacity-50' : ''}>
          <span className="mono mb-2 block text-[11px] text-muted">AIDA 카운트 시작</span>
          <OptionChips
            options={COUNT_START_OPTIONS}
            value={countStartSec}
            onChange={onCountStartChange}
            format={(sec) => (sec === 0 ? '끄기' : `${formatPrepOption(sec)} 전`)}
            isDisabled={() => prepSec === 0}
          />
          <p className="mt-2 text-[11px] text-muted">
            시작 시점부터 1분 · 30초 · 20초 · 10초 · 5-4-3-2-1 · OT 순으로 알려줘요. 준비호흡보다 길게 잡으면
            준비호흡 시작부터 카운트해요.
          </p>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-deep px-3 py-2">
          <span className="text-[13px] text-muted">음성 카운트 (영어)</span>
          <button
            onClick={() => onVoiceChange(!voiceEnabled)}
            aria-label="음성 카운트 켜기/끄기"
            className={`relative h-6 w-11 rounded-full transition-colors ${voiceEnabled ? 'bg-aqua' : 'bg-[var(--line)]'}`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                voiceEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
