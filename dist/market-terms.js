export const EARLY_EXIT_BPS = 200;

export function earlyExitPenalty(grossCents, bps = EARLY_EXIT_BPS) {
  return Math.floor(grossCents * bps / 10_000);
}
