export const CATCH_ROUND_SECONDS = 25;

/** One second of the Sticker catch clock. The last three seconds tick, and zero ends the round. */
export function stepCatchClock(seconds: number): { seconds: number; tick: boolean; done: boolean } {
  const next = Math.max(0, Math.floor(seconds) - 1);
  return { seconds: next, tick: next > 0 && next <= 3, done: next === 0 };
}
