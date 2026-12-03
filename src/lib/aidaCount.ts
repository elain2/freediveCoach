// AIDA 대회식 카운트: 준비호흡 중 OT(Official Top)까지 남은 시간을 불러준다.

export interface AidaCall {
  remainingSec: number; // OT까지 남은 시간
  label: string;        // 화면 표시
  speech: string;       // 음성 안내 (대회 저지처럼 영어)
}

const ALL_CALLS: AidaCall[] = [
  { remainingSec: 300, label: '5분 전', speech: 'Five minutes' },
  { remainingSec: 180, label: '3분 전', speech: 'Three minutes' },
  { remainingSec: 120, label: '2분 전', speech: 'Two minutes' },
  { remainingSec: 60, label: '1분 전', speech: 'One minute' },
  { remainingSec: 30, label: '30초 전', speech: 'Thirty seconds' },
  { remainingSec: 20, label: '20초 전', speech: 'Twenty' },
  { remainingSec: 10, label: '10초 전', speech: 'Ten' },
  { remainingSec: 5, label: '5', speech: 'Five' },
  { remainingSec: 4, label: '4', speech: 'Four' },
  { remainingSec: 3, label: '3', speech: 'Three' },
  { remainingSec: 2, label: '2', speech: 'Two' },
  { remainingSec: 1, label: '1', speech: 'One' },
];

export const OFFICIAL_TOP_CALL: AidaCall = { remainingSec: 0, label: 'OT', speech: 'Official top' };

// 카운트 시작 시점 선택지 (0 = 끄기)
export const COUNT_START_OPTIONS = [0, 30, 60, 120, 180, 300];
export const DEFAULT_COUNT_START_SEC = 120;

export const PREP_OPTIONS = [0, 10, 30, 60, 120, 180, 300];
export const DEFAULT_PREP_SEC = 180;

// 준비호흡 시간과 카운트 시작 시점 안에 들어오는 콜만
export function getAidaCalls(prepSec: number, countStartSec: number): AidaCall[] {
  if (countStartSec <= 0) return [];
  return ALL_CALLS.filter((c) => c.remainingSec <= countStartSec && c.remainingSec <= prepSec);
}

export function formatPrepOption(sec: number): string {
  if (sec === 0) return '없음';
  if (sec < 60) return `${sec}초`;
  return `${sec / 60}분`;
}

// iOS Safari는 사용자 탭 안에서 한 번 말해야 이후 타이머 콜백에서도 음성이 나온다
export function primeSpeech(): void {
  try {
    if ('speechSynthesis' in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  } catch {
    // 음성 미지원 환경 무시
  }
}

export function speak(text: string): void {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  } catch {
    // 음성 미지원 환경 무시
  }
}
