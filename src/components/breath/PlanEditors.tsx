import { MAX_SEGMENTS, type SpeedSegment } from '../../lib/diveSim';

const inputClass = 'rounded bg-deep px-2 py-1.5 text-[13px] text-ink disabled:opacity-50';

interface MouthfillEditorProps {
  depths: number[];
  disabled: boolean;
  onChange: (depths: number[]) => void;
}

// 마우스필 차징 수심 (여러 번)
export function MouthfillEditor({ depths, disabled, onChange }: MouthfillEditorProps) {
  return (
    <div>
      <span className="mono mb-2 block text-[11px] text-muted">마우스필 차징 (m)</span>
      <div className="flex flex-wrap items-center gap-2">
        {depths.map((depth, idx) => (
          <div key={idx} className="flex items-center gap-1 rounded bg-deep pl-2.5 pr-1">
            <span className="mono text-[11px] text-muted">{idx + 1}차</span>
            <input
              type="number"
              min={1}
              step={1}
              value={depth}
              onChange={(e) => onChange(depths.map((d, i) => (i === idx ? Number(e.target.value) : d)))}
              disabled={disabled}
              aria-label={`마우스필 ${idx + 1}차 수심`}
              className="w-14 bg-transparent py-2 text-[14px] text-ink disabled:opacity-50"
            />
            {!disabled && (
              <button
                onClick={() => onChange(depths.filter((_, i) => i !== idx))}
                aria-label={`마우스필 ${idx + 1}차 삭제`}
                className="px-1 text-muted hover:text-coral"
              >
                ×
              </button>
            )}
          </div>
        ))}
        {!disabled && depths.length < MAX_SEGMENTS && (
          <button
            onClick={() => {
              const last = depths[depths.length - 1];
              onChange([...depths, last ? last + 10 : 20]);
            }}
            className="rounded-lg bg-aqua/10 px-3 py-2 text-[12px] font-semibold text-aqua hover:bg-aqua/20"
          >
            + 차징 추가
          </button>
        )}
        {depths.length === 0 && <span className="text-[12px] text-muted">마우스필 안 함</span>}
      </div>
    </div>
  );
}

interface SegmentEditorProps {
  kind: 'descent' | 'ascent';
  segments: SpeedSegment[];
  targetDepth: number;
  disabled: boolean;
  onChange: (segments: SpeedSegment[]) => void;
}

// 속도 구간 목록. 구간 수 제한 없이(상한 MAX_SEGMENTS) 추가/수정/삭제
export function SegmentEditor({ kind, segments, targetDepth, disabled, onChange }: SegmentEditorProps) {
  const isDescent = kind === 'descent';
  // 하강은 얕은 순, 상승은 깊은 순. 입력 중에는 행이 튀지 않도록 포커스가 빠질 때만 정렬한다
  const sortSegments = (segs: SpeedSegment[]) =>
    [...segs].sort((a, b) => (isDescent ? a.fromDepth - b.fromDepth : b.fromDepth - a.fromDepth));
  const rows = segments;

  const update = (idx: number, patch: Partial<SpeedSegment>) => {
    onChange(rows.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const add = () => {
    const last = rows[rows.length - 1];
    const lastStart = last ? (rows.length === 1 ? (isDescent ? 0 : targetDepth) : last.fromDepth) : isDescent ? 0 : targetDepth;
    const end = isDescent ? targetDepth : 0;
    const fromDepth = Math.round((lastStart + end) / 2);
    onChange(sortSegments([...rows, { fromDepth, speed: last?.speed ?? 1, label: '' }]));
  };

  return (
    <div>
      <span className="mono mb-2 block text-[11px] text-muted">{isDescent ? '하강 속도 구간' : '상승 속도 구간'}</span>
      <div className="space-y-1.5">
        {rows.map((seg, idx) => (
          <div key={idx} className="flex flex-wrap items-center gap-1.5 rounded-lg bg-deep/60 px-2 py-1.5">
            {idx === 0 ? (
              <span className="mono w-[86px] text-[12px] text-muted">{isDescent ? '수면부터' : '바닥부터'}</span>
            ) : (
              <label className="mono flex w-[86px] items-center gap-1 text-[12px] text-muted">
                <input
                  type="number"
                  min={1}
                  max={targetDepth - 1}
                  step={1}
                  value={seg.fromDepth}
                  onChange={(e) => update(idx, { fromDepth: Number(e.target.value) })}
                  onBlur={() => onChange(sortSegments(rows))}
                  disabled={disabled}
                  aria-label={`${idx + 1}번째 구간 시작 수심`}
                  className={`${inputClass} w-12`}
                />
                m부터
              </label>
            )}
            <label className="mono flex items-center gap-1 text-[12px] text-muted">
              <input
                type="number"
                min={0.1}
                step={0.1}
                value={seg.speed}
                onChange={(e) => update(idx, { speed: Number(e.target.value) })}
                disabled={disabled}
                aria-label={`${idx + 1}번째 구간 속도`}
                className={`${inputClass} w-14`}
              />
              m/s
            </label>
            <input
              type="text"
              value={seg.label}
              onChange={(e) => update(idx, { label: e.target.value.slice(0, 20) })}
              disabled={disabled}
              placeholder={isDescent ? '피닝' : '상승'}
              aria-label={`${idx + 1}번째 구간 이름`}
              className={`${inputClass} min-w-0 flex-1`}
            />
            {isDescent && idx > 0 && (
              <label className="flex items-center gap-1 text-[11px] text-muted">
                <input
                  type="checkbox"
                  checked={!!seg.freefall}
                  onChange={(e) => update(idx, { freefall: e.target.checked || undefined })}
                  disabled={disabled}
                  className="accent-aqua"
                />
                프리폴
              </label>
            )}
            {!disabled && rows.length > 1 && (
              <button
                onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                aria-label={`${idx + 1}번째 구간 삭제`}
                className="px-1 text-muted hover:text-coral"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
      {!disabled && segments.length < MAX_SEGMENTS && (
        <button
          onClick={add}
          className="mt-2 rounded-lg bg-aqua/10 px-3 py-1.5 text-[12px] font-semibold text-aqua hover:bg-aqua/20"
        >
          + 구간 추가
        </button>
      )}
    </div>
  );
}
