// The run's secret and its one-time codes, alone: the host's tests hold them in
// the exchange, the command's tests in the printed address.

import { describe, expect, it } from 'vitest';

import { createOneTimeCodes, MIN_SECRET_LENGTH, randomSecret, secretProblem } from './codes';

describe('one-time codes', () => {
  it('spends each code once, and no code it never issued', () => {
    const codes = createOneTimeCodes();
    const a = codes.issue();
    const b = codes.issue();
    expect(a).toMatch(/^[\w-]{43}$/);
    expect(a).not.toBe(b);
    expect(codes.spend('never issued')).toBe(false);
    expect(codes.spend(b)).toBe(true);
    expect(codes.spend(b)).toBe(false);
    expect(codes.spend(a)).toBe(true);
    expect(codes.spend(a)).toBe(false);
  });

  it('keeps at most its limit unspent, dropping the oldest', () => {
    const codes = createOneTimeCodes(3);
    const issued = [codes.issue(), codes.issue(), codes.issue(), codes.issue()];
    expect(codes.spend(issued[0])).toBe(false);
    expect(issued.slice(1).map((code) => codes.spend(code))).toEqual([true, true, true]);
    // A spent code leaves room for a new one.
    const more = [codes.issue(), codes.issue(), codes.issue()];
    expect(more.map((code) => codes.spend(code))).toEqual([true, true, true]);
  });
});

describe('a chosen secret', () => {
  it('takes one of at least 32 characters, in the characters a Bearer value has', () => {
    expect(secretProblem(randomSecret())).toBeNull();
    expect(secretProblem('a'.repeat(MIN_SECRET_LENGTH))).toBeNull();
    expect(secretProblem('0123456789abcdef'.repeat(4))).toBeNull();
    expect(secretProblem('QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo+/w==')).toBeNull();
  });

  it('refuses one too short, too long, or that a cookie cannot carry, and never repeats it', () => {
    for (const value of [
      '',
      'a'.repeat(MIN_SECRET_LENGTH - 1),
      'a'.repeat(257),
      `${'a'.repeat(40)};x`,
      `${'a'.repeat(40)} x`,
      `${'a'.repeat(40)}=x`,
    ]) {
      const problem = secretProblem(value);
      expect(problem, value).toMatch(/^SURFACES_TOKEN /);
      if (value !== '') expect(problem).not.toContain(value);
    }
    expect(secretProblem('short')).toContain('too short');
  });
});
