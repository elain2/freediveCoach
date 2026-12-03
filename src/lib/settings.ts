// localStorage에 저장하는 사용자 설정 (프라이빗 모드 등에서 실패해도 기본값으로 동작)

export function loadSetting(key: string, fallback: number): number;
export function loadSetting(key: string, fallback: boolean): boolean;
export function loadSetting(key: string, fallback: string): string;
export function loadSetting(key: string, fallback: number | boolean | string): number | boolean | string {
  try {
    const stored = localStorage.getItem(key);
    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored);
      if (typeof parsed === typeof fallback) return parsed as number | boolean | string;
    }
  } catch { /* ignore */ }
  return fallback;
}

export function loadJson(key: string): unknown {
  try {
    const stored = localStorage.getItem(key);
    if (stored !== null) return JSON.parse(stored);
  } catch { /* ignore */ }
  return undefined;
}

export function saveSetting(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* ignore */ }
}
