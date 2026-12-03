import { useEffect, useRef } from 'react';

interface AdBannerProps {
  unitId: string;
  width?: number;
  height?: number;
}

declare global {
  interface Window {
    adfit?: {
      render: (element: HTMLElement) => void;
      destroy: (unitId: string) => void;
    };
  }
}

// ba.min.js는 async라 컴포넌트 마운트 시점에 아직 로드 전일 수 있음 → 잠시 재시도
const RETRY_INTERVAL_MS = 200;
const MAX_RETRIES = 25;

export default function AdBanner({ unitId, width = 320, height = 100 }: AdBannerProps) {
  const insRef = useRef<HTMLModElement>(null);

  useEffect(() => {
    let retries = 0;
    let timer: number | undefined;

    const tryRender = () => {
      const ins = insRef.current;
      if (!ins) return;
      if (typeof window.adfit?.render === 'function') {
        window.adfit.render(ins);
      } else if (retries++ < MAX_RETRIES) {
        timer = window.setTimeout(tryRender, RETRY_INTERVAL_MS);
      }
    };
    tryRender();

    return () => {
      window.clearTimeout(timer);
      if (typeof window.adfit?.destroy === 'function') {
        window.adfit.destroy(unitId);
      }
    };
  }, [unitId]);

  return (
    <div className="flex justify-center">
      <ins
        ref={insRef}
        className="kakao_ad_area"
        style={{ display: 'none' }}
        data-ad-unit={unitId}
        data-ad-width={width}
        data-ad-height={height}
      />
    </div>
  );
}
