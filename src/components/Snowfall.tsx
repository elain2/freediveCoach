import { useEffect, useRef } from 'react';

const COLUMN_WIDTH = 4;
const MAX_PILE = 40;
const BASE_PILE = 4;
const MAX_FLAKES = 140;
// 카드·입력창 같은 둥근 블록 안에는 눈을 그리지 않는다
const BLOCK_SELECTOR = '.rounded-xl, .rounded-2xl';
const BLOCK_REFRESH_FRAMES = 30;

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
    // 칸마다 쌓일 수 있는 높이를 달리해 눈더미가 완만한 언덕 모양이 되게 한다
    let cap = new Float32Array(0);
    const phases = [Math.random(), Math.random(), Math.random()].map((p) => p * Math.PI * 2);
    const capAt = (x: number) => {
      const wave =
        0.55 * Math.sin(x / 90 + phases[0]) +
        0.3 * Math.sin(x / 37 + phases[1]) +
        0.15 * Math.sin(x / 17 + phases[2]);
      return MAX_PILE * (0.75 + 0.25 * wave);
    };

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      // innerHeight는 모바일 툴바와 어긋날 수 있어 실제 캔버스 크기를 쓴다
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 쌓인 눈은 새 너비에 맞춰 늘리거나 줄인다
      const old = pile;
      pile = new Float32Array(Math.ceil(width / COLUMN_WIDTH) + 1);
      cap = Float32Array.from(pile, (_, i) => capAt(i * COLUMN_WIDTH));
      for (let i = 0; i < pile.length; i++) {
        pile[i] = old.length > 0 ? old[Math.floor((i / pile.length) * old.length)] : BASE_PILE;
      }

      // 모바일 주소창 때문에 resize가 잦으니 기존 눈송이는 유지하고 개수만 맞춘다
      const count = Math.min(MAX_FLAKES, Math.round(width / 10));
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(spawn(width, height, true));
    };

    const deposit = (x: number, amount: number) => {
      const center = Math.round(x / COLUMN_WIDTH);
      for (let d = -8; d <= 8; d++) {
        const i = center + d;
        if (i < 0 || i >= pile.length) continue;
        const add = amount * Math.exp(-(d * d) / 20);
        pile[i] = Math.min(cap[i], pile[i] + add);
      }
    };

    // 이웃 칸과 조금씩 섞어 눈더미 표면을 완만하게 만든다
    const settle = () => {
      let prev = pile[0];
      for (let i = 1; i < pile.length - 1; i++) {
        const cur = pile[i];
        pile[i] = Math.min(cap[i], cur * 0.92 + (prev + pile[i + 1]) * 0.04);
        prev = cur;
      }
    };

    const drawPile = () => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - pile[0]);
      for (let i = 1; i < pile.length; i++) {
        const x0 = (i - 1) * COLUMN_WIDTH;
        const y0 = height - pile[i - 1];
        const y1 = height - pile[i];
        ctx.quadraticCurveTo(x0, y0, x0 + COLUMN_WIDTH / 2, (y0 + y1) / 2);
      }
      ctx.lineTo(width, height - pile[pile.length - 1]);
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

    let blocks: { el: Element; radius: number }[] = [];
    const refreshBlocks = () => {
      blocks = Array.from(document.querySelectorAll(BLOCK_SELECTOR), (el) => ({
        el,
        radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
      }));
    };

    const maskBlocks = () => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      for (const { el, radius } of blocks) {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > height || r.width === 0) continue;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(r.left, r.top, r.width, r.height, radius);
        else ctx.rect(r.left, r.top, r.width, r.height);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    };

    let t = 0;
    let frame = 0;
    let raf = 0;
    const tick = () => {
      t += 0.01;
      if (frame++ % BLOCK_REFRESH_FRAMES === 0) refreshBlocks();
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += Math.sin(t * 2 + f.phase) * f.drift * 0.5;

        const col = Math.round(f.x / COLUMN_WIDTH);
        const ground = height - (pile[col] ?? 0);
        if (f.y + f.r >= ground) {
          deposit(f.x, f.r * 1.4);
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

      settle();
      drawPile();
      maskBlocks();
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

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 h-full w-full" />;
}
