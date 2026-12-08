import type { DiaryEntry, Settings, Wallet } from '../models/types';

export type DiaryDataLike = {
  settings: Settings;
  entries: DiaryEntry[];
  wallet: Wallet;
};

function unionStrings(a: string[], b: string[]): string[] {
  return Array.from(new Set([...a, ...b]));
}

function mergeWallet(local: Wallet, incoming: Wallet): Wallet {
  const purchases = [...local.purchases];
  for (const purchase of incoming.purchases) {
    if (!purchases.some((item) => item.productId === purchase.productId && item.at === purchase.at)) purchases.push(purchase);
  }
  const dropDates: Wallet['dropDates'] = { ...local.dropDates };
  for (const key of ['memory', 'catch'] as const) {
    const theirs = incoming.dropDates[key];
    if (theirs && (!dropDates[key] || theirs > (dropDates[key] as string))) dropDates[key] = theirs;
  }
  return {
    // Coins can be earned in either tab; taking the higher balance keeps a
    // stale tab from silently un-earning (or un-buying) the other tab's work.
    // Ownership is a union for the same reason: a purchase in one tab must
    // survive a save from another tab that had not seen it yet.
    coins: Math.max(local.coins, incoming.coins),
    ownedStickerIds: unionStrings(local.ownedStickerIds, incoming.ownedStickerIds),
    ownedPackIds: unionStrings(local.ownedPackIds, incoming.ownedPackIds),
    ownedOutfitIds: unionStrings(local.ownedOutfitIds, incoming.ownedOutfitIds),
    premium: local.premium || incoming.premium,
    loginStreak: Math.max(local.loginStreak, incoming.loginStreak),
    lastLoginDate: [local.lastLoginDate, incoming.lastLoginDate].filter(Boolean).sort().pop() ?? null,
    writingBonusDates: unionStrings(local.writingBonusDates, incoming.writingBonusDates),
    lastSpinDate: [local.lastSpinDate, incoming.lastSpinDate].filter(Boolean).sort().pop() ?? null,
    dropDates,
    purchases,
  };
}

function mergeEntries(local: DiaryEntry[], incoming: DiaryEntry[]): DiaryEntry[] {
  const byId = new Map<string, DiaryEntry>();
  for (const entry of local) byId.set(entry.id, entry);
  for (const entry of incoming) {
    const existing = byId.get(entry.id);
    // A page deleted in one tab has no tombstone here, so a delete can be
    // undone by a stale tab's copy; edits at least resolve to the newest.
    if (!existing || entry.updatedAt >= existing.updatedAt) byId.set(entry.id, entry);
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Merges another tab's persisted diary into this tab's state without losing
 * work from either side: pages resolve per-page by newest edit, wallet
 * ownership and balances merge, and settings follow the most recent writer
 * (the incoming snapshot) since they are a single record with no per-field
 * timestamps.
 */
export function mergeDiaryData(local: DiaryDataLike, incoming: DiaryDataLike): DiaryDataLike {
  return {
    settings: incoming.settings,
    entries: mergeEntries(local.entries, incoming.entries),
    wallet: mergeWallet(local.wallet, incoming.wallet),
  };
}
