import { useCallback, useEffect, useRef, useState } from 'react';
import type { BreathLogEntry, BreathTable, TableMode } from '../lib/types';
import { generateTable } from '../lib/breathTable';
import { buildBreathLog } from '../lib/breathLog';
import { deleteBreathLog, listBreathLogs, saveBreathLog } from '../lib/storage';
import { useTimer } from '../lib/useTimer';
import BreathLogList from './breath/BreathLogList';
import TableConfig from './breath/TableConfig';
import TableDisplay from './breath/TableDisplay';
import TableTimer from './breath/TableTimer';

export default function BreathView() {
  const [mode, setMode] = useState<TableMode>('co2');
  const [pbSec, setPbSec] = useState(180); // 3분 기본값
  const [table, setTable] = useState<BreathTable | null>(null);
  const [contractions, setContractions] = useState<number[][]>([]);
  const [logs, setLogs] = useState<BreathLogEntry[]>([]);
  const [logError, setLogError] = useState('');

  const timer = useTimer({
    rounds: table?.rounds ?? [],
  });

  // 저장 전인 훈련. 저장하면 비워서 같은 훈련이 두 번 남지 않게 한다
  const sessionRef = useRef<{ id: string; createdAt: number } | null>(null);
  // 언마운트 정리 함수에서도 마지막 상태를 읽을 수 있도록 매 렌더 갱신한다
  const latestRef = useRef({ table, phase: timer.phase, currentRound: timer.currentRound, contractions });
  latestRef.current = { table, phase: timer.phase, currentRound: timer.currentRound, contractions };

  const saveTraining = useCallback(async () => {
    const session = sessionRef.current;
    const { table, phase, currentRound, contractions } = latestRef.current;
    sessionRef.current = null;
    if (!session || !table) return;
    const entry = buildBreathLog(session, table, phase, currentRound, contractions);
    if (!entry) return;
    try {
      await saveBreathLog(entry);
      setLogs((prev) => [entry, ...prev]);
    } catch {
      setLogError('훈련 로그를 저장하지 못했어요.');
    }
  }, []);

  useEffect(() => {
    listBreathLogs()
      .then(setLogs)
      .catch(() => setLogError('훈련 로그를 불러오지 못했어요.'));
  }, []);

  useEffect(() => {
    if (timer.phase === 'complete') void saveTraining();
  }, [timer.phase, saveTraining]);

  // 훈련 중 다른 탭으로 옮기면 그때까지의 훈련을 남긴다
  useEffect(() => () => void saveTraining(), [saveTraining]);

  const handleDeleteLog = async (id: string) => {
    try {
      await deleteBreathLog(id);
      setLogs((prev) => prev.filter((l) => l.id !== id));
    } catch {
      setLogError('훈련 로그를 삭제하지 못했어요.');
    }
  };

  const resetTimer = () => {
    void saveTraining();
    timer.reset();
    setContractions([]);
  };

  const handleStart = () => {
    // 새 세션 시작 시에만 기록 초기화 (일시정지 후 계속은 유지)
    if (timer.phase === 'idle' || timer.phase === 'complete') {
      setContractions([]);
      sessionRef.current = { id: crypto.randomUUID(), createdAt: Date.now() };
    }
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

      <BreathLogList logs={logs} error={logError} onDelete={handleDeleteLog} />
    </div>
  );
}
