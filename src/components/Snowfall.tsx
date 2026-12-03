import { useEffect, useRef } from 'react';

const COLUMN_WIDTH = 4;
const MAX_PILE = 34;
const MAX_FLAKES = 140;

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  drift: number;
  phase: number;
}

// 12월 1일 ~ 1월 6일에만 눈이 내린다
export function isSnowSeason(now = new Date()): boolean {
  const m = now.getMonth();
  return m === 11 || (m === 0 && now.getDate() <= 6);
}

function spawn(width: number, height: number, anywhere: boolean): Flake {
  const r = 1 + Math.random() * 2.6;
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : -10,
    r,
    vy: 0.35 + r * 0.28,
    drift: 0.3 + Math.random() * 0.7,
    phase: Math.random() * Math.PI * 2,
  };
}

export default function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let pile = new Float32Array(0);

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 쌓인 눈은 새 너비에 맞춰 늘리거나 줄인다
      const old = pile;
      pile = new Float32Array(Math.ceil(width / COLUMN_WIDTH) + 1);
      for (let i = 0; i < pile.length && old.length > 0; i++) {
        pile[i] = old[Math.floor((i / pile.length) * old.length)];
      }

      // 모바일 주소창 때문에 resize가 잦으니 기존 눈송이는 유지하고 개수만 맞춘다
      const count = Math.min(MAX_FLAKES, Math.round(width / 10));
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(spawn(width, height, true));
    };

    const deposit = (x: number, amount: number) => {
      const center = Math.round(x / COLUMN_WIDTH);
      for (let d = -4; d <= 4; d++) {
        const i = center + d;
        if (i < 0 || i >= pile.length) continue;
        const add = amount * Math.exp(-(d * d) / 6);
        pile[i] = Math.min(MAX_PILE, pile[i] + add);
      }
    };

    const drawPile = () => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let i = 0; i < pile.length; i++) {
        ctx.lineTo(i * COLUMN_WIDTH, height - pile[i]);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, height - MAX_PILE, 0, height);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(1, 'rgba(214, 238, 240, 0.95)');
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(255, 255, 255, 0.6)';
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    };

    let t = 0;
    let raf = 0;
    const tick = () => {
      t += 0.01;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += Math.sin(t * 2 + f.phase) * f.drift * 0.5;

        const col = Math.round(f.x / COLUMN_WIDTH);
        const ground = height - (pile[col] ?? 0);
        if (f.y + f.r >= ground) {
          deposit(f.x, f.r * 0.5);
          flakes[i] = spawn(width, height, false);
          continue;
        }
        if (f.x < -10 || f.x > width + 10) {
          flakes[i] = spawn(width, height, false);
          continue;
        }

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      drawPile();
      raf = requestAnimationFrame(tick);
    };

    resize();
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20" />;
}
