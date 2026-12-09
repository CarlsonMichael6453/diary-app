import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUDDIES, OUTFITS } from '../src/buddies/catalog';
import { canUseItem } from '../src/logic/access';
import { PURCHASES_ENABLED, showPlusItems } from '../src/logic/plus';
import { PACKS, STICKERS } from '../src/stickers/catalog';
import { THEMES } from '../src/theme/themes';

describe('Diary Plus before it is on sale', () => {
  it('lists Plus items only while Plus is on sale or already owned', () => {
    assert.equal(showPlusItems({ premium: false }), PURCHASES_ENABLED);
    assert.equal(showPlusItems({ premium: true }), true);
  });

  it('never gives Plus items away', () => {
    const plusSticker = STICKERS.find((sticker) => sticker.unlock === 'premium');
    assert.ok(plusSticker, 'there is at least one Plus sticker');
    assert.equal(canUseItem(plusSticker, { ownedIds: [], premium: false }), false);
    assert.equal(canUseItem(plusSticker, { ownedIds: [], premium: true }), true);
  });

  it('leaves free choices in every list once Plus items are hidden', () => {
    assert.ok(BUDDIES.some((buddy) => buddy.premium) && BUDDIES.filter((buddy) => !buddy.premium).length >= 6);
    assert.ok(THEMES.some((theme) => theme.premium) && THEMES.filter((theme) => !theme.premium).length >= 10);
    assert.ok(PACKS.some((pack) => pack.premium) && PACKS.some((pack) => !pack.premium && !pack.seasonal));
    assert.ok(OUTFITS.some((outfit) => outfit.unlock !== 'premium'));
  });
});
