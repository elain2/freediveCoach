import type { VercelRequest, VercelResponse } from '@vercel/node';
import { callGemini, extractJson } from './_lib/gemini.js';
import { quoteWords, readGlossary } from './_lib/glossary.js';

// 다이빙 로그용: 짧은 WAV 조각(base64) → 받아쓴 텍스트. 말이 없으면 빈 문자열.
const MAX_AUDIO_BASE64 = 4_200_000; // Vercel 요청 본문 한도(4.5MB) 안쪽
const MAX_TEXT_LENGTH = 10_000;

function buildPrompt(glossary: string[]): string {
  const custom = glossary.length
    ? `\n- 이 다이버가 쓰는 이름·장소·표현: ${quoteWords(glossary)}. 비슷하게 들리면 이 표기대로 적되, 들리지 않은 단어를 끼워 넣지는 마라.`
    : '';
  return `이 오디오는 프리다이빙 영상이나 음성 메모에서 잘라낸 한 조각이다. 사람이 한 말만 들리는 그대로 받아써라.

규칙:
- 물소리, 호흡 소리, 바람, 음악 등 말이 아닌 소리는 적지 마라.
- 요약하거나 다듬지 말고, 들리지 않은 말을 지어내지 마라. 알아듣기 어려운 부분은 (불명확)으로 적어라.
- 말이 전혀 없으면 text를 빈 문자열로 두어라.
- 수심·시간·수온 같은 숫자는 아라비아 숫자와 단위로 적어라. (예: 28미터, 1분 40초, 19도)
- 자주 나오는 용어: 덕다이브, 프리폴, 마우스필, 이퀄라이징, 프렌젤, 컨트랙션, 턴, 바텀, 세이프티, 버디, 부이, 랜야드, CWT, CWTB, CNF, FIM, DYN, STA.${custom}

다른 말 없이 JSON만 출력: {"text": "받아쓴 내용"}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const { audio, glossary } = (req.body ?? {}) as { audio?: unknown; glossary?: unknown };
    if (typeof audio !== 'string' || !audio) {
      res.status(400).json({ error: '음성이 없어요.' });
      return;
    }
    if (audio.length > MAX_AUDIO_BASE64) {
      res.status(413).json({ error: '음성 조각이 너무 커요.' });
      return;
    }

    const raw = extractJson<{ text?: unknown } | null>(
      await callGemini([{ inline_data: { mime_type: 'audio/wav', data: audio } }, { text: buildPrompt(readGlossary(glossary)) }], 8192, {
        temperature: 0,
        responseMimeType: 'application/json',
      })
    );
    if (typeof raw?.text !== 'string') {
      res.status(502).json({ error: '음성을 받아쓰지 못했어요. 다시 시도해 주세요.' });
      return;
    }
    res.status(200).json({ text: raw.text.trim().slice(0, MAX_TEXT_LENGTH) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '서버 오류' });
  }
}
