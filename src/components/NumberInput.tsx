import type { ChangeEvent, InputHTMLAttributes } from 'react';
import { normalizeNumberText } from '../lib/numberText';

type NumberInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

// React는 "05"와 5를 같은 값으로 보고 표시를 갱신하지 않으므로, 입력 시점에 앞자리 0을 직접 정리한다
export default function NumberInput({ value, onChange, ...rest }: NumberInputProps) {
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const typed = (e.nativeEvent as InputEvent).data ?? null;
    const text = normalizeNumberText(e.target.value, String(value ?? ''), typed);
    if (text !== e.target.value) e.target.value = text;
    onChange?.(e);
  };

  return <input {...rest} type="number" value={value} onChange={handleChange} />;
}
