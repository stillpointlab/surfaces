// The run's secret and the one-time codes the printed addresses carry.
//
// The secret is what the cookie holds and a program sends as `Bearer`. It is
// never in an address: a clicked address is the browser's argument, and every
// account on the machine can read a process's arguments. The address carries a
// code instead, a different random value, which the page's first request spends
// and exchanges for the cookie. So an address read from a command line is dead
// once the person's own browser has opened it.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { MAX_UNSPENT_CODES } from './limits';

/** A new random value: 32 bytes, written as base64url (43 characters). */
export function randomSecret(): string {
  return randomBytes(32).toString('base64url');
}

/** Fixed-length digests, so comparing them takes the same time whatever was sent. */
export const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/** True when `sent` is `expected`, in a time that says nothing of how much of it matched. */
export function sameSecret(sent: string, expected: Buffer): boolean {
  return timingSafeEqual(digest(sent), expected);
}

export interface OneTimeCodes {
  /** A new code, unspent until a request spends it. */
  issue(): string;
  /**
   * Spend `sent`: true when it was an unspent code, which it is no longer. False
   * for a code spent already, dropped past the limit, or never issued.
   */
  spend(sent: string): boolean;
}

/**
 * The codes of one run, held as digests. At most `limit` wait unspent; a new one
 * past it drops the oldest. Every one is compared on each spend, so the time
 * taken says nothing of which matched.
 */
export function createOneTimeCodes(limit = MAX_UNSPENT_CODES): OneTimeCodes {
  const unspent: Buffer[] = [];
  return {
    issue() {
      const code = randomSecret();
      unspent.push(digest(code));
      if (unspent.length > limit) unspent.splice(0, unspent.length - limit);
      return code;
    },
    spend(sent) {
      const sentDigest = digest(sent);
      let found = -1;
      for (const [i, held] of unspent.entries()) {
        if (timingSafeEqual(sentDigest, held)) found = i;
      }
      if (found < 0) return false;
      unspent.splice(found, 1);
      return true;
    },
  };
}

/** The environment variable a script sets to choose the run's secret. */
export const SECRET_VARIABLE = 'SURFACES_TOKEN';

/** The fewest characters `SURFACES_TOKEN` may have. */
export const MIN_SECRET_LENGTH = 32;

/** The most characters `SURFACES_TOKEN` may have; a cookie and a header both carry it. */
export const MAX_SECRET_LENGTH = 256;

/**
 * The characters `SURFACES_TOKEN` may use: a `Bearer` value's (letters, digits,
 * `-._~+/`, then any `=`), which a cookie carries as they are. Hex, base64 and
 * base64url all fit.
 */
const SECRET_SHAPE = /^[A-Za-z0-9\-._~+/]+=*$/;

/**
 * What is wrong with a value for `SURFACES_TOKEN`, in words that never repeat it,
 * or `null` when it will do.
 */
export function secretProblem(value: string): string | null {
  if (value.length < MIN_SECRET_LENGTH) {
    return (
      `${SECRET_VARIABLE} is too short to keep anyone out. Give it at least ` +
      `${MIN_SECRET_LENGTH} random characters, or unset it for a new secret at each start.`
    );
  }
  if (value.length > MAX_SECRET_LENGTH) {
    return `${SECRET_VARIABLE} is too long. Give it at most ${MAX_SECRET_LENGTH} characters.`;
  }
  if (!SECRET_SHAPE.test(value)) {
    return (
      `${SECRET_VARIABLE} may hold only letters, digits and - . _ ~ + /, ` +
      'with any = at the end, so a cookie and an Authorization header can carry it.'
    );
  }
  return null;
}
