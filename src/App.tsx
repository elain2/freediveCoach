import { useState } from 'react';
import AnalyzeView from './components/AnalyzeView';
import DiveSimulation from './components/breath/DiveSimulation';
import BreathView from './components/BreathView';
import DiveLogView from './components/DiveLogView';
import HistoryView from './components/HistoryView';
import AdBanner from './components/AdBanner';
import DonateLink from './components/DonateLink';
import Snowfall, { isSnowSeason } from './components/Snowfall';

const ADFIT_UNIT_ID = 'DAN-qcH4DX2hbQaNFRGQ';

type Tab = 'analyze' | 'simulation' | 'breath' | 'log' | 'history';

const TABS: { id: Tab; label: string }[] = [
  { id: 'analyze', label: '폼 분석' },
  { id: 'simulation', label: '다이빙 시뮬레이터' },
  { id: 'breath', label: '호흡 훈련' },
  { id: 'log', label: '다이빙 로그' },
  { id: 'history', label: '기록' },
];

function DivingCatLogo() {
  return (
    <img
      src={isSnowSeason() ? '/diving-cat-santa.png' : '/diving-cat.png'}
      alt="Diving Cat"
      width={72}
      height={72}
      className="rounded-full drop-shadow-lg"
    />
  );
}

function Bubbles() {
  const bubbles = [
    { size: 8, left: '10%', delay: 0, duration: 12 },
    { size: 5, left: '20%', delay: 2, duration: 10 },
    { size: 6, left: '35%', delay: 4, duration: 14 },
    { size: 4, left: '50%', delay: 1, duration: 11 },
    { size: 7, left: '65%', delay: 3, duration: 13 },
    { size: 5, left: '80%', delay: 5, duration: 10 },
    { size: 6, left: '90%', delay: 2, duration: 12 },
  ];

  return (
    <div className="bubbles">
      {bubbles.map((b, i) => (
        <span
          key={i}
          style={{
            width: b.size,
            height: b.size,
            left: b.left,
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('analyze');

  return (
    <>
      <Bubbles />
      {isSnowSeason() && <Snowfall />}
      <div className="relative z-10 mx-auto flex min-h-screen max-w-[760px] flex-col px-5 pb-6">
        <header className="pt-10 pb-7">
          <div className="mb-4 flex items-end gap-4">
            <DivingCatLogo />
            <div>
              <div className="mono mb-1 flex items-center gap-2 text-[10px] uppercase tracking-[0.28em] text-aqua">
                <span className="inline-block h-px w-4 bg-aqua opacity-60" />
                Freedive Coach
              </div>
              <h1 className="text-[clamp(32px,8vw,52px)] font-extrabold leading-[1] tracking-tight">Diving Cat</h1>
            </div>
          </div>
          <p className="mt-3 max-w-[44ch] text-[15px] text-muted">
            딥다이버가 되기 위한 첫걸음!
          </p>
        </header>

        <nav className="mb-8 flex justify-between overflow-x-auto border-b border-[var(--line)] sm:justify-start sm:gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`relative flex-none whitespace-nowrap px-1.5 py-3 text-[13px] font-semibold tracking-tight transition-colors sm:px-4 sm:text-[14px] sm:tracking-normal ${
                tab === t.id ? 'text-aqua' : 'text-muted hover:text-ink'
              }`}
            >
              {t.label}
              {tab === t.id && <span className="absolute inset-x-1.5 bottom-0 h-0.5 rounded bg-aqua sm:inset-x-3" />}
            </button>
          ))}
        </nav>

        <main className="flex-1">
          {tab === 'analyze' && <AnalyzeView />}
          {tab === 'simulation' && <DiveSimulation />}
          {tab === 'breath' && <BreathView />}
          {/* 추출·작성 중에 다른 탭을 봐도 이어지도록 언마운트하지 않는다 */}
          <div hidden={tab !== 'log'}>
            <DiveLogView />
          </div>
          {tab === 'history' && <HistoryView />}
        </main>

        <footer className="mt-16 border-t border-[var(--line)] pt-6 text-center text-[13px] text-muted">
          문의는 인스타 <a href="https://instagram.com/free.young.510" target="_blank" rel="noopener noreferrer" className="text-aqua hover:underline">@free.young.510</a>으로
          {' · '}
          <DonateLink className="text-aqua hover:underline">☕ 후원하기</DonateLink>
          {ADFIT_UNIT_ID && (
            <div className="mt-4 h-[50px]">
              <AdBanner unitId={ADFIT_UNIT_ID} width={320} height={50} />
            </div>
          )}
        </footer>
      </div>
    </>
  );
}
