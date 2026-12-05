import assert from 'node:assert/strict';
import { openAsBlob, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { normalizeDiveLog } from '../api/_lib/diveLog.ts';
import { quoteWords, readGlossary } from '../api/_lib/glossary.ts';
import { parseGlossary } from '../src/lib/glossary.ts';
import {
  dayKey,
  dayToMarkdown,
  formatDuration,
  groupSessions,
  hasSpeech,
  logsToMarkdown,
  sessionsToMarkdown,
} from '../src/lib/diveLogText.ts';
import { NoAudioTrackError, extractAacFromMp4 } from '../src/lib/mp4Audio.ts';
import { SAMPLE_RATE, normalizeLoudness, planChunks, toInt16, wavHeader } from '../src/lib/pcm.ts';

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

const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
const sine = (sec: number, amp: number) =>
  Float32Array.from({ length: sec * SAMPLE_RATE }, (_, i) => amp * Math.sin((2 * Math.PI * 300 * i) / SAMPLE_RATE));

test('작게 녹음된 말소리는 키우되 26dB를 넘지 않는다', () => {
  const quiet = normalizeLoudness(sine(2, 0.02));
  assert.ok(Math.abs(rms(quiet) - 0.1) < 0.005, `rms ${rms(quiet)}`);
  const tiny = normalizeLoudness(sine(2, 0.0005));
  assert.ok(Math.abs(rms(tiny) - 0.0005 * Math.SQRT1_2 * 20) < 1e-4, '최대 20배');
});

test('큰 소리가 섞여도 1을 넘지 않고, 무음은 그대로', () => {
  const x = sine(2, 0.02);
  x.fill(0.95, 1000, 1100); // 물 튀는 소리
  const y = normalizeLoudness(x);
  assert.ok(y.every((v) => Math.abs(v) <= Math.fround(0.99)));
  assert.deepEqual(normalizeLoudness(new Float32Array(SAMPLE_RATE)), new Float32Array(SAMPLE_RATE));
  assert.deepEqual([...toInt16(Float32Array.of(1, -1, 2, 0))], [32767, -32767, 32767, 0]);
});

test('용어집: 쉼표·줄바꿈으로 나누고 중복 제거, 서버에서 다시 검증', () => {
  assert.deepEqual(parseGlossary('민수, 문섬\n\n문섬 ,범섬'), ['민수', '문섬', '범섬']);
  assert.deepEqual(readGlossary(['민수', ' 문섬 ', '민수', 3, '', 'a"b`c\nd']), ['민수', '문섬', 'a b c d']);
  assert.equal(readGlossary(Array.from({ length: 80 }, (_, i) => `w${i}`)).length, 50);
  assert.deepEqual(readGlossary('민수'), []);
  assert.equal(quoteWords(['민수', '문섬']), '"민수", "문섬"');
});

test('"(불명확)"만 받아쓴 음성은 말소리 없음으로 본다', () => {
  assert.equal(hasSpeech(''), false);
  assert.equal(hasSpeech('(불명확)\n(불명확). (불명확)…'), false);
  assert.equal(hasSpeech('(불명확) 28미터 찍었어요'), true);
});

test('모든 세션: 파일 날짜별로 묶고 세션마다 다이브 번호를 1부터', () => {
  const log = (title: string) => normalizeDiveLog({ title, summary: '요약', wentWell: ['이완'] })!;
  const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
  const e = (id: string, fileDate: number, createdAt = 0) =>
    ({ id, createdAt, fileName: `${id}.mp4`, fileDate, audioSec: 1, transcript: '', log: log(id) });
  const entries = [e('c', at(5, 15)), e('a', at(3, 9)), e('b', at(5, 10), 2), e('b2', at(5, 10), 1)];

  const sessions = groupSessions(entries);
  assert.deepEqual(sessions.map((s) => s.entries.map((x) => x.id)), [['a'], ['b2', 'b', 'c']]);

  const md = sessionsToMarkdown(entries);
  assert.match(md, /^# 다이빙 로그 — 세션 2개 · 다이브 4회\n/);
  assert.match(md, /## 2026\. 12\. 3\. 세션 · 다이브 1회\n\n### 다이브 1 — a/);
  assert.match(md, /## 2026\. 12\. 5\. 세션 · 다이브 3회\n\n### 다이브 1 — b2[\s\S]*### 다이브 3 — c/);
  assert.match(md, /#### 잘된 점/);
  assert.ok(md.indexOf('12. 3.') < md.indexOf('12. 5.'), '오래된 세션부터');

  const day = dayToMarkdown(sessions[1].entries);
  assert.match(day, /^# 2026\. 12\. 5\. 다이빙 로그 · 다이브 3회\n\n## 다이브 1 — b2/);
  assert.match(day, /## 다이브 3 — c\n[\s\S]*### 잘된 점/);
  assert.doesNotMatch(day, /세션/);
  assert.match(dayToMarkdown(entries), /^# 다이빙 로그 — 세션 2개/, '여러 날짜면 모든 세션 형식');
  assert.equal(dayKey(sessions[0].day), '2026-12-03');
});
