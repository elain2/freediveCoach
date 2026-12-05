import { useState } from 'react';
import type { DiveLogEntry } from '../../lib/types';
import { logsToMarkdown } from '../../lib/diveLogText';
import { downloadBlob } from '../../lib/download';

const BUTTON =
  'rounded-[10px] border border-[var(--line)] px-3.5 py-2 text-[13px] font-semibold transition-colors hover:border-aqua hover:text-aqua';

interface Props {
  entries: DiveLogEntry[];
  fileName: string; // 확장자 제외
  suffix?: string;
  format?: (entries: DiveLogEntry[]) => string;
}

export default function LogActions({ entries, fileName, suffix = '', format = logsToMarkdown }: Props) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(format(entries));
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    setTimeout(() => setCopyState('idle'), 1600);
  };

  const exportFile = () =>
    downloadBlob(new Blob([format(entries)], { type: 'text/markdown;charset=utf-8' }), `${fileName}.md`);

  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={copy} className={BUTTON}>
        {copyState === 'copied' ? '✓ 복사됨' : copyState === 'failed' ? '복사하지 못했어요' : `📋 ${suffix}복사`}
      </button>
      <button onClick={exportFile} className={BUTTON}>
        ⬇ {suffix}내보내기 (.md)
      </button>
    </div>
  );
}
