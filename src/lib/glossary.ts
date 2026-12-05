// 다이빙 로그 받아쓰기용 내 용어집 (버디 이름, 다이빙 포인트, 자주 쓰는 표현)
export const GLOSSARY_KEY = 'descent:diveLogGlossary';
const MAX_WORDS = 50;
const MAX_WORD_LENGTH = 30;

/** 쉼표나 줄바꿈으로 나눈 단어 목록 (중복 제거, 서버 한도에 맞춤) */
export function parseGlossary(text: string): string[] {
  const words = text
    .split(/[,\n]/)
    .map((w) => w.trim().slice(0, MAX_WORD_LENGTH))
    .filter(Boolean);
  return [...new Set(words)].slice(0, MAX_WORDS);
}
