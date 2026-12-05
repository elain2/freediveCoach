export default function ProgressBar({ ratio, label }: { ratio: number; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]"
    >
      <div className="h-full rounded-full bg-aqua transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

export const percent = (ratio: number) => `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`;
