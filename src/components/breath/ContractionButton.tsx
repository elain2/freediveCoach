interface ContractionButtonProps {
  count: number;
  onTap: () => void;
  disabled?: boolean;
  hint?: string;
}

// 숨참기 중 컨트랙션이 올 때마다 누르는 큰 탭 버튼
export default function ContractionButton({ count, onTap, disabled = false, hint }: ContractionButtonProps) {
  return (
    <button
      onClick={onTap}
      disabled={disabled}
      className="flex w-full items-center justify-between rounded-xl border border-coral/60 bg-coral/10 px-5 py-4 text-coral transition-transform active:scale-[0.98] disabled:border-[var(--line)] disabled:bg-deep disabled:text-muted disabled:active:scale-100"
    >
      <span className="text-left">
        <span className="block text-[15px] font-bold">컨트랙션 기록</span>
        {hint && <span className="block text-[11px] font-normal">{hint}</span>}
      </span>
      <span className="mono text-[20px] font-bold">{count}</span>
    </button>
  );
}
