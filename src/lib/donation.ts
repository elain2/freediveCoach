// 카카오페이 송금 링크 (후원 버튼 공용)
export const KAKAOPAY_LINK = 'https://qr.kakaopay.com/FFIzFGTdD';

// 위 링크를 담은 QR (public/kakaopay-qr.svg, `npx qrcode -t svg`로 생성)
export const KAKAOPAY_QR_SRC = '/kakaopay-qr.svg';

// 카카오페이 링크는 모바일에서만 열리므로 데스크톱에서는 QR을 보여준다
export function isMobileDevice(): boolean {
  const ua = navigator.userAgent;
  // iPadOS는 데스크톱 Safari UA를 쓰므로 터치 지원 여부로 구분
  return /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
