import { useState } from 'react';
import type { TableMode, BreathTable } from '../lib/types';
import { generateTable } from '../lib/breathTable';
import { useTimer } from '../lib/useTimer';
import TableConfig from './breath/TableConfig';
import TableDisplay from './breath/TableDisplay';
import TableTimer from './breath/TableTimer';

export default function BreathView() {
  const [mode, setMode] = useState<TableMode>('co2');
  const [pbSec, setPbSec] = useState(180); // 3분 기본값
  const [table, setTable] = useState<BreathTable | null>(null);
  const [contractions, setContractions] = useState<number[][]>([]);

  const timer = useTimer({
    rounds: table?.rounds ?? [],
  });

  const resetTimer = () => {
    timer.reset();
    setContractions([]);
  };

  const handleStart = () => {
    // 새 세션 시작 시에만 기록 초기화 (일시정지 후 계속은 유지)
    if (timer.phase === 'idle' || timer.phase === 'complete') setContractions([]);
    timer.start();
  };

  const recordContraction = () => {
    if (!table || timer.phase !== 'hold') return;
    const round = timer.currentRound;
    const holdElapsed = table.rounds[round].holdSec - timer.remainingSec;
    setContractions((prev) => {
      const next = [...prev];
      next[round] = [...(prev[round] ?? []), holdElapsed];
      return next;
    });
  };

  const handleGenerate = () => {
    resetTimer();
    setTable(generateTable(mode, pbSec));
  };

  return (
    <div>
      <p className="mb-6 max-w-[48ch] text-[15px] text-muted">
        CO₂/O₂ 테이블로 숨참기 내성을 키우세요. PB를 입력하면 8라운드 훈련 테이블이 생성됩니다.
      </p>

      <div className="space-y-4">
        <TableConfig
          mode={mode}
          onModeChange={(m) => {
            setMode(m);
            setTable(null);
            resetTimer();
          }}
          pbSec={pbSec}
          onPbChange={setPbSec}
          onGenerate={handleGenerate}
        />

        {table && (
          <>
            <TableDisplay
              table={table}
              currentRound={timer.currentRound}
              phase={timer.phase}
              contractions={contractions}
            />
            <TableTimer
              phase={timer.phase}
              currentRound={timer.currentRound}
              totalRounds={table.rounds.length}
              remainingSec={timer.remainingSec}
              progress={timer.progress}
              isRunning={timer.isRunning}
              contractionCount={contractions[timer.currentRound]?.length ?? 0}
              onContraction={recordContraction}
              onStart={handleStart}
              onPause={timer.pause}
              onReset={resetTimer}
            />
          </>
        )}
      </div>
    </div>
  );
}
