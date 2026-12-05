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

/** level: 다이브 제목의 마크다운 제목 수준 (항목 목록은 한 단계 아래) */
export function logToMarkdown(entry: DiveLogEntry, diveNo?: number, level = 2): string {
  const h = '#'.repeat(level);
  const { log } = entry;
  const fields: [string, string][] = [
    ['파일', `${entry.fileName} (${new Date(entry.fileDate).toLocaleDateString('ko-KR')})`],
    ...logFields(log),
  ];
  return [
    `${h} ${diveNo ? `다이브 ${diveNo} — ` : ''}${log.title}`,
    fields.map(([name, value]) => `- **${name}**: ${value}`).join('\n'),
    log.summary,
    ...logLists(log).map(([name, items]) => `${h}# ${name}\n\n${items.map((i) => `- ${i}`).join('\n')}`),
  ].join('\n\n');
}

export function logsToMarkdown(entries: DiveLogEntry[]): string {
  if (entries.length === 1) return `${logToMarkdown(entries[0])}\n`;
  return `# 다이빙 로그\n\n${entries.map((e, i) => logToMarkdown(e, i + 1)).join('\n\n---\n\n')}\n`;
}

export interface DiveSession {
  day: number; // 그날 0시 (로컬 시간)
  entries: DiveLogEntry[];
}

/** 파일 날짜(보통 촬영일) 기준으로 하루 = 세션 하나로 묶는다. 오래된 세션·다이브부터. */
export function groupSessions(entries: DiveLogEntry[]): DiveSession[] {
  const sorted = [...entries].sort((a, b) => a.fileDate - b.fileDate || a.createdAt - b.createdAt);
  const sessions: DiveSession[] = [];
  for (const entry of sorted) {
    const d = new Date(entry.fileDate);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const last = sessions.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else sessions.push({ day, entries: [entry] });
  }
  return sessions;
}

/** 모든 세션을 날짜별로 묶은 마크다운. 다이브 번호는 세션마다 1부터. */
export function sessionsToMarkdown(entries: DiveLogEntry[]): string {
  const sessions = groupSessions(entries);
  const body = sessions
    .map(({ day, entries: dives }) => {
      const heading = `## ${dayLabel(day)} 세션 · 다이브 ${dives.length}회`;
      return [heading, ...dives.map((e, i) => logToMarkdown(e, i + 1, 3))].join('\n\n');
    })
    .join('\n\n---\n\n');
  return `# 다이빙 로그 — 세션 ${sessions.length}개 · 다이브 ${entries.length}회\n\n${body}\n`;
}

export const dayLabel = (day: number) => new Date(day).toLocaleDateString('ko-KR');

/** 파일 이름용 날짜 (2026-12-05) */
export function dayKey(day: number): string {
  const d = new Date(day);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** 하루 세션의 마크다운. 여러 날짜가 섞여 있으면 모든 세션 형식으로 */
export function dayToMarkdown(entries: DiveLogEntry[]): string {
  const sessions = groupSessions(entries);
  if (sessions.length !== 1) return sessionsToMarkdown(entries);
  const [{ day, entries: dives }] = sessions;
  const heading = `# ${dayLabel(day)} 다이빙 로그 · 다이브 ${dives.length}회`;
  return `${[heading, ...dives.map((e, i) => logToMarkdown(e, i + 1))].join('\n\n')}\n`;
}

/** 받아쓰기 결과에 알아들은 말이 있는지 ("(불명확)"과 문장부호만 있으면 없음) */
export function hasSpeech(transcript: string): boolean {
  return transcript.replace(/\(불명확\)/g, '').replace(/[\s.,!?…·]/g, '') !== '';
}
