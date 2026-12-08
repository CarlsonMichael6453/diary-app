import type { Birthday } from './seasons';
import { isSeasonalPack, packOnSale, shopToday } from './seasons';
import { STICKERS, getPack, stickersInPack } from '../stickers/catalog';
import type { PackDef, StickerDef } from '../stickers/types';
import type { Wallet } from '../models/types';
import { hasPlus } from './plus';

export type PackOffer = { kind: 'free' | 'coins' | 'premium'; coins: number };

export function packOffer(pack: PackDef): PackOffer {
  if (pack.premium) return { kind: 'premium', coins: 0 };
  if (pack.coinPrice && pack.coinPrice > 0) return { kind: 'coins', coins: pack.coinPrice };
  if (pack.id === 'spark' || pack.id === 'desk') return { kind: 'free', coins: 0 };
  return { kind: 'coins', coins: 80 };
}

export function packIsOwned(pack: PackDef, ownedPackIds: string[], premium: boolean): boolean {
  const offer = packOffer(pack);
  if (offer.kind === 'free') return true;
  if (ownedPackIds.includes(pack.id)) return true;
  if (offer.kind === 'premium' && premium && !pack.seasonal) return true;
  return false;
}

/** Year-round packs, plus seasonal packs you own or that are in the shop today. */
export function packIsListed(pack: PackDef, ownedPackIds: string[], today: string, birthday: Birthday | null): boolean {
  if (ownedPackIds.includes(pack.id)) return true;
  if (pack.hidden) return false;
  if (!pack.seasonal) return true;
  return packOnSale(pack.id, today, birthday);
}

/** Game and login rewards can earn a seasonal sticker only while its pack is in the shop. */
export function earnableStickers(today: string, birthday: Birthday | null): StickerDef[] {
  return STICKERS.filter((sticker) => !isSeasonalPack(sticker.packId) || packOnSale(sticker.packId, today, birthday));
}

export function rewardPoolFor(debugDate: string | null | undefined, birthday: Birthday | null, now = new Date()): StickerDef[] {
  return earnableStickers(shopToday(debugDate, now), birthday);
}

export type PackPurchase = { ok: true; message: string; wallet: Wallet } | { ok: false; message: string };

/**
 * Pure pack purchase: either the wallet comes back with the coins deducted AND
 * the pack (plus every sticker in it) granted, or nothing changes at all.
 * Keeping this pure makes the shop's money path testable — a purchase must
 * never take coins without granting the pack.
 */
export function applyPackPurchase(
  packId: string,
  wallet: Wallet,
  opts: { today: string; birthday: Birthday | null },
): PackPurchase {
  const pack = getPack(packId);
  if (!pack) return { ok: false, message: 'That pack is not in the shop.' };
  if (pack.seasonal && !packOnSale(pack.id, opts.today, opts.birthday)) {
    return { ok: false, message: 'That pack is between seasons.' };
  }
  const offer = packOffer(pack);
  if (offer.kind === 'premium' && !hasPlus(wallet)) return { ok: false, message: 'That pack is Diary Plus.' };
  if (wallet.ownedPackIds.includes(pack.id) || offer.kind === 'free') {
    return { ok: false, message: 'You already have this pack.' };
  }
  if (offer.kind === 'coins' && wallet.coins < offer.coins) {
    return { ok: false, message: `You need ${offer.coins} coins for ${pack.name} — you have ${wallet.coins}.` };
  }
  const ids = stickersInPack(pack.id).map((sticker) => sticker.id);
  return {
    ok: true,
    message: `${pack.name} is in the sticker book.`,
    wallet: {
      ...wallet,
      coins: offer.kind === 'coins' ? wallet.coins - offer.coins : wallet.coins,
      ownedPackIds: [...wallet.ownedPackIds, pack.id],
      ownedStickerIds: Array.from(new Set([...wallet.ownedStickerIds, ...ids])),
    },
  };
}

export const PACK_EMOJI: Record<string, string> = {
  spark: '✨',
  critters: '🐰',
  girly: '💖',
  goth: '🦇',
  cottage: '🍄',
  rainbow: '🌈',
  y2k: '💿',
  cafe: '🍰',
  academia: '📖',
  ocean: '🐚',
  desk: '📎',
  foil: '👑',
};
