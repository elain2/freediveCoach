import assert from 'node:assert/strict';
import { openAsBlob, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { normalizeDiveLog } from '../api/_lib/diveLog.ts';
import { formatDuration, logsToMarkdown } from '../src/lib/diveLogText.ts';
import { NoAudioTrackError, extractAacFromMp4 } from '../src/lib/mp4Audio.ts';
import { SAMPLE_RATE, planChunks, wavHeader } from '../src/lib/pcm.ts';

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url);

test('MP4에서 뽑은 AAC가 ffmpeg 결과와 같다', async () => {
  const aac = await extractAacFromMp4(await openAsBlob(fixture('with-audio.mp4')));
  assert.ok(aac);
  assert.deepEqual(Buffer.from(aac), readFileSync(fixture('with-audio.aac')));
});

test('오디오 트랙이 없는 영상은 NoAudioTrackError', async () => {
  await assert.rejects(extractAacFromMp4(await openAsBlob(fixture('no-audio.mp4'))), NoAudioTrackError);
});

test('MP4가 아니면 null (전체 디코딩으로 폴백)', async () => {
  assert.equal(await extractAacFromMp4(await openAsBlob(fixture('with-audio.aac'))), null);
  assert.equal(await extractAacFromMp4(new Blob([])), null);
});

const tone = (sec: number) => new Int16Array(sec * SAMPLE_RATE).fill(5000);

test('90초 이하는 한 조각, 무음은 조각 없음', () => {
  assert.deepEqual(planChunks(tone(90)), [{ start: 0, end: 90 * SAMPLE_RATE }]);
  assert.deepEqual(planChunks(new Int16Array(10 * SAMPLE_RATE)), []);
});

test('긴 음성은 빈틈 없이, 조용한 지점에서 나눈다', () => {
  const pcm = tone(200);
  pcm.fill(0, 80 * SAMPLE_RATE, 81 * SAMPLE_RATE);
  const chunks = planChunks(pcm);
  const cut = chunks[0].end / SAMPLE_RATE;
  assert.ok(cut >= 80 && cut <= 81, `cut at ${cut}s`);
  chunks.forEach((c, i) => {
    assert.equal(c.start, i === 0 ? 0 : chunks[i - 1].end);
    assert.ok(c.end - c.start <= 90 * SAMPLE_RATE);
  });
  assert.equal(chunks.at(-1)?.end, pcm.length);
});

test('WAV 헤더 크기 필드', () => {
  const v = new DataView(wavHeader(100));
  assert.equal(v.byteLength, 44);
  assert.equal(v.getUint32(4, true), 236);
  assert.equal(v.getUint32(40, true), 200);
});

test('모델 응답 정규화: 잘못된 값은 비우고, 요약이 없으면 거부', () => {
  const log = normalizeDiveLog({
    summary: ' 좋은 다이브 ',
    depthM: '32m',
    diveTimeSec: -5,
    waterTempC: 0,
    location: 'null',
    wentWell: ['이완', 3, ''],
    toImprove: '없음',
  });
  assert.equal(log?.summary, '좋은 다이브');
  assert.equal(log?.depthM, 32);
  assert.equal(log?.diveTimeSec, null);
  assert.equal(log?.waterTempC, 0);
  assert.equal(log?.location, null);
  assert.deepEqual(log?.wentWell, ['이완']);
  assert.deepEqual(log?.toImprove, []);
  assert.equal(normalizeDiveLog({ title: 'x' }), null);
  assert.equal(normalizeDiveLog([]), null);
});

test('마크다운: 언급된 항목만, 여러 개면 다이브 번호', () => {
  const log = normalizeDiveLog({ title: '첫 다이브', summary: '요약', depthM: 20, diveTimeSec: 95, nextSteps: ['턴 연습'] })!;
  const entry = { id: 'a', createdAt: 0, fileName: 'a.mp4', fileDate: 0, audioSec: 1, transcript: '원문', log };
  const one = logsToMarkdown([entry]);
  assert.match(one, /^## 첫 다이브\n/);
  assert.match(one, /\*\*수심\*\*: 20m\n- \*\*다이브 타임\*\*: 1분 35초/);
  assert.match(one, /### 다음 다이브\n\n- 턴 연습/);
  assert.doesNotMatch(one, /수온|잘된 점|null/);
  const many = logsToMarkdown([entry, entry]);
  assert.match(many, /## 다이브 1 — 첫 다이브/);
  assert.match(many, /## 다이브 2 — 첫 다이브/);
  assert.equal(formatDuration(119.6), '2분');
});
