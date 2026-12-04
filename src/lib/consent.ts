// 제공 항목이 다르므로 이미지 프레임과 음성은 따로 동의받는다
export type ConsentScope = 'frames' | 'audio';

const CONSENT_KEYS: Record<ConsentScope, string> = {
  frames: 'descent:thirdPartyConsent',
  audio: 'descent:thirdPartyConsent:audio',
};

export interface ConsentData {
  agreedAt: number;
  version: string;
}

const CURRENT_VERSION = '1.0';

export function hasConsented(scope: ConsentScope = 'frames'): boolean {
  const raw = localStorage.getItem(CONSENT_KEYS[scope]);
  if (!raw) return false;
  try {
    const data: ConsentData = JSON.parse(raw);
    return data.version === CURRENT_VERSION;
  } catch {
    return false;
  }
}

export function saveConsent(scope: ConsentScope = 'frames'): void {
  const data: ConsentData = {
    agreedAt: Date.now(),
    version: CURRENT_VERSION,
  };
  localStorage.setItem(CONSENT_KEYS[scope], JSON.stringify(data));
}

export function revokeConsent(scope: ConsentScope = 'frames'): void {
  localStorage.removeItem(CONSENT_KEYS[scope]);
}
