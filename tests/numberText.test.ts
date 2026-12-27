import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNumberText } from '../src/lib/numberText.ts';

test('0 뒤에 숫자를 입력하면 0이 없어진다', () => {
  assert.equal(normalizeNumberText('05', '0', '5'), '5');
});

test('0 앞에 숫자를 입력해도 0이 없어진다', () => {
  assert.equal(normalizeNumberText('50', '0', '5'), '5');
});

test('0, 소수, 빈 값, 일반 숫자는 유지한다', () => {
  assert.equal(normalizeNumberText('0', '', '0'), '0');
  assert.equal(normalizeNumberText('0.5', '0', '5'), '0.5');
  assert.equal(normalizeNumberText('', '5', null), '');
  assert.equal(normalizeNumberText('50', '5', '0'), '50');
  assert.equal(normalizeNumberText('50', '0', null), '50');
});
