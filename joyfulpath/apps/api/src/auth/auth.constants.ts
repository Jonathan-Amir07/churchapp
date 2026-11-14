export const ACCESS_TOKEN_COOKIE = 'ACCESS_TOKEN';

const UNIT_MS: Record<string, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

/** Converts a JWT lifetime such as "2h" or "30m" to milliseconds. */
export function durationToMs(value: string, fallbackMs = 2 * 60 * 60 * 1000) {
  const match = /^(\d+)\s*([smhd])$/.exec(value.trim());
  if (!match) return fallbackMs;
  return Number(match[1]) * UNIT_MS[match[2]];
}
