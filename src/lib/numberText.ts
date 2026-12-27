// 숫자 입력란의 표시 문자열에서 불필요한 앞자리 0을 없앤다. ("05" → "5", "0.5"는 유지)
// typed: 방금 입력한 글자. 커서가 0 앞에 있을 때(0 → "50")도 0을 대체하기 위해 쓴다
export function normalizeNumberText(next: string, prev: string, typed: string | null): string {
  if (prev === '0' && typed && /^[1-9]$/.test(typed) && next === `${typed}0`) return typed;
  return next.replace(/^(-?)0+(?=\d)/, '$1');
}
