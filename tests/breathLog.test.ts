import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBreathLog, completedRounds, summarizeBreathLog } from '../src/lib/breathLog.ts';
import type { BreathTable } from '../src/lib/types.ts';

const table: BreathTable = {
  mode: 'co2',
  pbSec: 120,
  rounds: [
    { round: 1, breatheSec: 150, holdSec: 60 },
    { round: 2, breatheSec: 100, holdSec: 60 },
    { round: 3, breatheSec: 60, holdSec: 60 },
  ],
  totalTimeSec: 490,
  totalHoldSec: 180,
};
const session = { id: 'a', createdAt: 1000 };

test('숨참기까지 끝난 라운드만 마친 것으로 센다', () => {
  assert.equal(completedRounds('idle', 0, 3), 0);
  assert.equal(completedRounds('hold', 0, 3), 0);
  assert.equal(completedRounds('breathe', 1, 3), 1);
  assert.equal(completedRounds('hold', 2, 3), 2);
  assert.equal(completedRounds('complete', 2, 3), 3);
});

test('한 라운드도 마치지 못하면 로그를 만들지 않는다', () => {
  assert.equal(buildBreathLog(session, table, 'hold', 0, [[30]]), null);
});

test('완료한 훈련을 요약한다', () => {
  const log = buildBreathLog(session, table, 'complete', 2, [[50, 55], [45], [40]]);
  assert.ok(log);
  assert.equal(log.id, 'a');
  assert.equal(log.createdAt, 1000);
  assert.deepEqual(summarizeBreathLog(log), {
    finished: true,
    holdSec: 180,
    contractionCount: 4,
    firstContractionSec: 50,
  });
});

test('중단한 훈련은 마친 숨참기만 합산하고 진행 중이던 라운드의 컨트랙션은 남긴다', () => {
  const sparse: number[][] = [];
  sparse[1] = [42];
  const log = buildBreathLog(session, table, 'hold', 1, sparse);
  assert.ok(log);
  assert.deepEqual(log.contractions, [[], [42], []]);
  assert.deepEqual(summarizeBreathLog(log), {
    finished: false,
    holdSec: 60,
    contractionCount: 1,
    firstContractionSec: 42,
  });
});

test('컨트랙션이 없으면 첫 컨트랙션은 null이다', () => {
  const log = buildBreathLog(session, table, 'complete', 2, []);
  assert.ok(log);
  assert.equal(summarizeBreathLog(log).firstContractionSec, null);
});
