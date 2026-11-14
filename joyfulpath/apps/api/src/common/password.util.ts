import { randomInt } from 'crypto';

// No look-alike characters (0/O, 1/l/I) so printed credentials are readable.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Cryptographically random temporary password. */
export function generateTemporaryPassword(length = 10): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[randomInt(ALPHABET.length)];
  }
  return out;
}

export const MIN_PASSWORD_LENGTH = 8;
export const BCRYPT_ROUNDS = 10;
