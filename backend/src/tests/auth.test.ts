import { describe, expect, it } from 'vitest';
import { createToken, hashPassword, readToken, throttle, verifyPassword } from '../core/auth';

describe('passwords', () => {
  it('hashes with a random salt and verifies', async () => {
    const [a, b] = await Promise.all([hashPassword('s3cret-pass'), hashPassword('s3cret-pass')]);
    expect(a).not.toBe(b);
    expect(a).not.toContain('s3cret');
    expect(await verifyPassword('s3cret-pass', a)).toBe(true);
    expect(await verifyPassword('s3cret-pasS', a)).toBe(false);
    expect(await verifyPassword('anything', null)).toBe(false);
  });
});
describe('session tokens', () => {
  const now = Date.UTC(2026, 11, 20);
  it('round-trips, expires after a week and rejects tampering', () => {
    const t = createToken(42, now);
    expect(readToken(t, now + 1000)).toBe(42);
    expect(readToken(t, now + 8 * 86400_000)).toBeNull();
    const [id, exp, sig] = t.split('.');
    expect(readToken(`43.${exp}.${sig}`, now)).toBeNull();
    expect(readToken(`${id}.${Number(exp) + 99999}.${sig}`, now)).toBeNull();
    expect(readToken(`${t}.x`, now)).toBeNull();
    expect(readToken(undefined, now)).toBeNull();
    expect(readToken('garbage', now)).toBeNull();
  });
});
describe('login throttle', () => {
  it('blocks after 10 failures and resets on success', () => {
    for (let i = 0; i < 10; i++) { throttle.check('k'); throttle.fail('k'); }
    expect(() => throttle.check('k')).toThrow(/Too many/);
    throttle.clear('k');
    expect(() => throttle.check('k')).not.toThrow();
  });
});
