import { parseGlossary } from '../../lib/glossary';

interface Props {
  value: string;
  onChange: (text: string) => void;
}

export default function GlossaryInput({ value, onChange }: Props) {
  const count = parseGlossary(value).length;
  return (
    <details className="mt-3 rounded-xl border border-[var(--line)] bg-card/30 px-4 py-3 text-[13px]">
      <summary className="cursor-pointer font-semibold text-muted hover:text-ink">
        📖 내 용어집{count > 0 && <span className="text-aqua"> · {count}개</span>}
      </summary>
      <p className="mt-2 break-keep text-muted">
        버디 이름, 다이빙 포인트, 자주 쓰는 표현을 적어 두면 받아쓸 때 이 표기대로 알아들어요. 쉼표나 줄바꿈으로
        구분하고, 이 브라우저에 저장돼요.
      </p>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        placeholder="예) 민수, 지현 강사님, 문섬, 범섬, 핫샷, 노핀"
        aria-label="내 용어집"
        className="mt-2 w-full rounded-lg border border-[var(--line)] bg-deep p-3 text-[14px] text-ink placeholder:text-muted/60 focus:border-aqua focus:outline-none"
      />
    </details>
  );
}
