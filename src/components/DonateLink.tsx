import { useState, type MouseEvent, type ReactNode } from 'react';
import { KAKAOPAY_LINK, KAKAOPAY_QR_SRC, isMobileDevice } from '../lib/donation';

interface Props {
  className?: string;
  children: ReactNode;
}

// 모바일: 카카오페이 링크로 이동 / 데스크톱: QR 모달 표시
export default function DonateLink({ className, children }: Props) {
  const [showQr, setShowQr] = useState(false);

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (isMobileDevice()) return;
    e.preventDefault();
    setShowQr(true);
  };

  return (
    <>
      <a href={KAKAOPAY_LINK} target="_blank" rel="noopener noreferrer" onClick={handleClick} className={className}>
        {children}
      </a>

      {showQr && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-5"
          onClick={() => setShowQr(false)}
        >
          <div
            className="w-full max-w-[320px] rounded-2xl border border-[var(--line)] bg-card p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-2 text-lg font-bold text-ink">카카오페이로 후원하기</h2>
            <p className="mb-5 text-[13px] text-muted">휴대폰 카메라로 QR을 스캔해 주세요</p>
            <img
              src={KAKAOPAY_QR_SRC}
              alt="카카오페이 후원 QR 코드"
              width={200}
              height={200}
              className="mx-auto mb-5 rounded-lg bg-white p-2"
            />
            <button
              onClick={() => setShowQr(false)}
              className="w-full rounded-xl border border-[var(--line)] py-2.5 text-[14px] text-muted hover:text-ink"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </>
  );
}
