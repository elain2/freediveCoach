import type { DiveLog, DiveLogEntry } from './types';

export function formatDuration(sec: number): string {
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s}초`;
  return s === 0 ? `${m}분` : `${m}분 ${s}초`;
}

/** 음성에서 언급된 항목만 [이름, 값]으로 */
export function logFields(log: DiveLog): [string, string][] {
  const fields: [string, string | null][] = [
    ['종목', log.discipline],
    ['수심', log.depthM != null ? `${log.depthM}m` : null],
    ['거리', log.distanceM != null ? `${log.distanceM}m` : null],
    ['다이브 타임', log.diveTimeSec != null ? formatDuration(log.diveTimeSec) : null],
    ['장소', log.location],
    ['수온', log.waterTempC != null ? `${log.waterTempC}°C` : null],
    ['환경', log.conditions],
    ['버디', log.buddy],
    ['이퀄라이징', log.equalization],
    ['몸 상태', log.bodyFeeling],
  ];
  return fields.filter((f): f is [string, string] => !!f[1]);
}

export function logLists(log: DiveLog): [string, string[]][] {
  const lists: [string, string[]][] = [
    ['잘된 점', log.wentWell],
    ['개선할 점', log.toImprove],
    ['다음 다이브', log.nextSteps],
  ];
  return lists.filter(([, items]) => items.length > 0);
}

export function logToMarkdown(entry: DiveLogEntry, diveNo?: number): string {
  const { log } = entry;
  const fields: [string, string][] = [
    ['파일', `${entry.fileName} (${new Date(entry.fileDate).toLocaleDateString('ko-KR')})`],
    ...logFields(log),
  ];
  return [
    `## ${diveNo ? `다이브 ${diveNo} — ` : ''}${log.title}`,
    fields.map(([name, value]) => `- **${name}**: ${value}`).join('\n'),
    log.summary,
    ...logLists(log).map(([name, items]) => `### ${name}\n\n${items.map((i) => `- ${i}`).join('\n')}`),
  ].join('\n\n');
}

export function logsToMarkdown(entries: DiveLogEntry[]): string {
  if (entries.length === 1) return `${logToMarkdown(entries[0])}\n`;
  return `# 다이빙 로그\n\n${entries.map((e, i) => logToMarkdown(e, i + 1)).join('\n\n---\n\n')}\n`;
}

/** 받아쓰기 결과에 알아들은 말이 있는지 ("(불명확)"과 문장부호만 있으면 없음) */
export function hasSpeech(transcript: string): boolean {
  return transcript.replace(/\(불명확\)/g, '').replace(/[\s.,!?…·]/g, '') !== '';
}
