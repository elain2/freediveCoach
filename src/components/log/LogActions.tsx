import { useState } from 'react';
import type { DiveLogEntry } from '../../lib/types';
import { logsToMarkdown } from '../../lib/diveLogText';
import { downloadBlob } from '../../lib/download';

const BASE = 'border border-[var(--line)] font-semibold transition-colors hover:border-aqua hover:text-aqua';
const BUTTON = `${BASE} rounded-[10px] px-3.5 py-2 text-[13px]`;
const SMALL_BUTTON = `${BASE} rounded-lg px-2.5 py-1 text-[12px]`;

interface Props {
  entries: DiveLogEntry[];
  fileName: string; // 확장자 제외
  suffix?: string;
  format?: (entries: DiveLogEntry[]) => string;
  compact?: boolean; // 날짜 목록처럼 좁은 곳에 쓰는 작은 버튼
}

export default function LogActions({ entries, fileName, suffix = '', format = logsToMarkdown, compact = false }: Props) {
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
      <button onClick={copy} className={compact ? SMALL_BUTTON : BUTTON} aria-label={`${suffix}복사`}>
        {copyState === 'copied'
          ? '✓ 복사됨'
          : copyState === 'failed'
            ? '복사하지 못했어요'
            : `📋 ${compact ? '' : suffix}복사`}
      </button>
      <button onClick={exportFile} className={compact ? SMALL_BUTTON : BUTTON} aria-label={`${suffix}내보내기`}>
        {compact ? '⬇ .md' : `⬇ ${suffix}내보내기 (.md)`}
      </button>
    </div>
  );
}
