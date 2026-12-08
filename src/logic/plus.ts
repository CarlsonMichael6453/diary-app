/**
 * Version 1 ships without in-app purchases, so there is no Diary Plus to buy
 * and no coin packs. Until real purchases exist, everything Plus would unlock
 * is included for everyone. That is worked out each time it is read and is
 * never saved, so a later version can still decide how to treat people who
 * started on version 1.
 *
 * To turn purchases on: connect a real store in src/services/purchases.ts,
 * then set PURCHASES_ENABLED to true. The paywall, the Plus labels and the
 * settings section come back with it.
 */
export const PURCHASES_ENABLED = false;

/** Whether Plus items can be used: bought on this device, or included because there is no store yet. */
export function hasPlus(wallet: { premium: boolean }): boolean {
  return !PURCHASES_ENABLED || wallet.premium;
}

/** The price shown on an item that Diary Plus unlocks. */
export const PLUS_PRICE = PURCHASES_ENABLED ? 'Diary Plus' : 'Free';
