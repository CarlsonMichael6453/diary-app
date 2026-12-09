/**
 * Diary Plus is a paid upgrade, but version 1 sells nothing: no Diary Plus and
 * no coin pouches. While PURCHASES_ENABLED is false the paywall stays closed and
 * Plus-only items are left out of every shop and picker, so nothing on screen
 * points at something that can't be bought. Plus items are never given away:
 * anything already owned or in use stays visible, and so does everything on a
 * device that already has Plus.
 *
 * To sell Diary Plus: connect a real store in src/services/purchases.ts, then
 * set PURCHASES_ENABLED to true.
 */
export const PURCHASES_ENABLED = false;

/** Whether Plus-only items are listed: while Plus is on sale, or when this device already has it. */
export function showPlusItems(wallet: { premium: boolean }): boolean {
  return PURCHASES_ENABLED || wallet.premium;
}
