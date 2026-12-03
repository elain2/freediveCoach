interface ContractionButtonProps {
  count: number;
  onTap: () => void;
}

// 숨참기 중 컨트랙션이 올 때마다 누르는 큰 탭 버튼
export default function ContractionButton({ count, onTap }: ContractionButtonProps) {
  return (
    <button
      onClick={onTap}
      className="flex w-full items-center justify-between rounded-xl border border-coral/60 bg-coral/10 px-5 py-4 text-coral transition-transform active:scale-[0.98]"
    >
      <span className="text-[15px] font-bold">컨트랙션 기록</span>
      <span className="mono text-[20px] font-bold">{count}</span>
    </button>
  );
}
