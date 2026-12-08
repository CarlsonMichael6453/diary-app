import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { applyPackPurchase } from '../src/logic/packs';
import { PURCHASES_ENABLED } from '../src/logic/plus';
import { mergeDiaryData } from '../src/logic/syncMerge';
import { stickersInPack } from '../src/stickers/catalog';
import type { DiaryEntry, Settings, Wallet } from '../src/models/types';

function wallet(partial: Partial<Wallet>): Wallet {
  return {
    coins: 0,
    ownedStickerIds: [],
    ownedPackIds: ['spark', 'desk'],
    ownedOutfitIds: ['ribbon'],
    premium: false,
    loginStreak: 0,
    lastLoginDate: null,
    writingBonusDates: [],
    lastSpinDate: null,
    dropDates: {},
    purchases: [],
    ...partial,
  };
}

describe('pack purchases (QA Dec 7: coins taken, pack never granted)', () => {
  it('deducts the coins AND grants the pack with all of its stickers', () => {
    const before = wallet({ coins: 95 });
    const result = applyPackPurchase('girly', before, { today: '2026-12-07', birthday: null });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.wallet.coins, 15);
    assert.ok(result.wallet.ownedPackIds.includes('girly'));
    const packStickerIds = stickersInPack('girly').map((sticker) => sticker.id);
    assert.ok(packStickerIds.length > 0);
    assert.ok(packStickerIds.every((id) => result.wallet.ownedStickerIds.includes(id)));
    // The buyer's original wallet object is untouched (pure function).
    assert.equal(before.coins, 95);
    assert.equal(before.ownedPackIds.includes('girly'), false);
  });

  it('refuses with a clear message and changes nothing when coins are short', () => {
    const before = wallet({ coins: 15 });
    const result = applyPackPurchase('girly', before, { today: '2026-12-07', birthday: null });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.match(result.message, /You need 80 coins/);
    assert.match(result.message, /you have 15/);
  });

  it('refuses a pack that is already owned instead of charging again', () => {
    const result = applyPackPurchase('girly', wallet({ coins: 200, ownedPackIds: ['spark', 'desk', 'girly'] }), { today: '2026-12-07', birthday: null });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.match(result.message, /already have this pack/);
  });

  it('keeps premium packs behind Diary Plus, or includes them free while there is no store', () => {
    const result = applyPackPurchase('goth', wallet({ coins: 500 }), { today: '2026-12-07', birthday: null });
    if (PURCHASES_ENABLED) {
      assert.equal(result.ok, false);
      if (result.ok) return;
      assert.match(result.message, /Diary Plus/);
      return;
    }
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.wallet.coins, 500);
    assert.ok(result.wallet.ownedPackIds.includes('goth'));
  });
});

describe('cross-tab merge (QA Dec 7: tabs silently overwrote each other)', () => {
  const settings = { bookTitle: 'Diary' } as unknown as Settings;
  const entry = (id: string, updatedAt: number, title = id): DiaryEntry =>
    ({ id, date: '2026-12-07', title, body: '', mood: 'calm', tags: [], stickers: [], photos: [], createdAt: updatedAt, updatedAt }) as unknown as DiaryEntry;

  it('keeps a purchase made in the other tab instead of clobbering it', () => {
    const local = { settings, entries: [entry('a', 100)], wallet: wallet({ coins: 95 }) };
    const incoming = { settings, entries: [entry('a', 100)], wallet: wallet({ coins: 15, ownedPackIds: ['spark', 'desk', 'girly'] }) };
    const merged = mergeDiaryData(local, incoming);
    assert.ok(merged.wallet.ownedPackIds.includes('girly'));
    assert.equal(merged.wallet.coins, 95); // max: neither tab's balance is lost
  });

  it('keeps the newest edit of a page and pages that exist on only one side', () => {
    const local = { settings, entries: [entry('a', 200, 'newer'), entry('b', 50)], wallet: wallet({}) };
    const incoming = { settings, entries: [entry('a', 100, 'older'), entry('c', 60)], wallet: wallet({}) };
    const merged = mergeDiaryData(local, incoming);
    assert.equal(merged.entries.find((item) => item.id === 'a')?.title, 'newer');
    assert.deepEqual(merged.entries.map((item) => item.id).sort(), ['a', 'b', 'c']);
  });

  it('unions owned stickers and outfits from both tabs', () => {
    const local = { settings, entries: [], wallet: wallet({ ownedStickerIds: ['s1'], ownedOutfitIds: ['ribbon'] }) };
    const incoming = { settings, entries: [], wallet: wallet({ ownedStickerIds: ['s2'], ownedOutfitIds: ['ribbon', 'scarf'] }) };
    const merged = mergeDiaryData(local, incoming);
    assert.deepEqual(merged.wallet.ownedStickerIds.sort(), ['s1', 's2']);
    assert.ok(merged.wallet.ownedOutfitIds.includes('scarf'));
  });
});

describe('QA Dec 7 UI fixes stay in place', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

  it('the sticker shop says the result of a buy out loud', () => {
    const store = read('../app/sticker-store.tsx');
    assert.match(store, /setNote\(result\.message\)/);
  });

  it('the daily gift is granted on Collect, not on opening', () => {
    const games = read('../app/(tabs)/games.tsx');
    assert.match(games, /peekLoginReward\(\)/);
    assert.match(games, /collectLoginReward\(reward\)/);
  });

  it('a new page is not persisted until it has content', () => {
    const entry = read('../app/entry/[id].tsx');
    assert.equal(entry.includes('upsertEntry({ ...sibling'), false);
    assert.match(entry, /router\.push\(`\/entry\/new\?date=/);
  });

  it('the settings passcode sheet is a Modal, not an absolute view in the scroll page', () => {
    const settings = read('../app/(tabs)/settings.tsx');
    assert.match(settings, /<Modal visible/);
    assert.match(settings, /lockOnOpen: true/);
  });

  it('the lock screen offers passcode recovery that keeps the diary', () => {
    const lock = read('../src/components/LockScreen.tsx');
    assert.match(lock, /Forgot passcode\?/);
    assert.match(lock, /clearPasscode\(\)/);
    assert.match(lock, /Your diary pages, stickers and coins all stay/);
  });

  it('route changes have a Suspense loading fallback', () => {
    const layout = read('../app/_layout.tsx');
    assert.match(layout, /<Suspense fallback=/);
    assert.match(layout, /Turning the page…/);
  });

  it('the editor shows a saving state and its back button names its destination', () => {
    const entry = read('../app/entry/[id].tsx');
    assert.match(entry, /Saving…/);
    assert.match(entry, /Saved ✓ on this device/);
    assert.match(entry, /‹ Back to book/);
  });
});
