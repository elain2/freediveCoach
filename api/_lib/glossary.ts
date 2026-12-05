// SERVER ONLY. 사용자가 적은 용어집(이름·장소·표현)을 검증해 프롬프트에 넣을 수 있게 만든다.
const MAX_WORDS = 50;
const MAX_WORD_LENGTH = 30;

export function readGlossary(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const words = v
    .filter((w): w is string => typeof w === 'string')
    // 프롬프트의 따옴표·줄 구조를 깨지 않도록 정리
    .map((w) => w.replace(/["'`\\\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_WORD_LENGTH))
    .filter(Boolean);
  return [...new Set(words)].slice(0, MAX_WORDS);
}

export function quoteWords(words: string[]): string {
  return words.map((w) => `"${w}"`).join(', ');
}
