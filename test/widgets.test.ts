import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { mergeCheckIns, pagesForCheckIns, parseCheckIns } from '../src/logic/widgetCheckIns';
import { buildWidgetSnapshot, contrast, excerpt, favoriteMoods, hex6, widgetPalette } from '../src/logic/widgetSnapshot';
import type { DiaryEntry, Settings } from '../src/models/types';
import { THEMES } from '../src/theme/themes';

const TODAY = '2026-12-08';

function page(date: string, extra: Partial<DiaryEntry> = {}): DiaryEntry {
  return { id: `page-${date}`, date, title: '', body: 'Snow day. Hot cocoa, two blankets, zero plans.', mood: 'happy', photos: [], updatedAt: 1, ...extra } as DiaryEntry;
}

function settings(extra: Partial<Settings> = {}): Settings {
  return {
    buddyId: 'mochi',
    books: [{ id: 'daily', title: 'Daily', themeId: 'cutesy' }],
    activeBookId: 'daily',
    themeId: 'cutesy',
    widgetShowWords: false,
    checkInMoods: {},
    ...extra,
  } as unknown as Settings;
}

/** The field names of a Codable struct in the widget's Swift code. */
function swiftFields(name: string): string[] {
  const source = readFileSync(new URL('../targets/widgets/WidgetSnapshot.swift', import.meta.url), 'utf8');
  const start = source.indexOf(`struct ${name}: Codable {`);
  assert.ok(start >= 0, `${name} is in WidgetSnapshot.swift`);
  const body = source.slice(start, source.indexOf('\n}', start));
  return [...body.matchAll(/^ {2}let (\w+):/gm)].map((match) => match[1]).sort();
}

describe('widget snapshot', () => {
  const entries = [
    page('2025-12-08', { id: 'last-year', photos: ['file:///photos/snow.jpg'], mood: 'loved' }),
    page('2026-12-05', { mood: 'calm' }),
    page('2026-12-06', { mood: 'excited' }),
    page('2026-12-07', { mood: 'tired' }),
    page('2026-12-07', { id: 'newer', mood: 'sad', updatedAt: 5 }),
    page('2026-12-08', { id: 'sample', sample: true }),
  ];

  it('matches the shape the Swift widgets decode', () => {
    const { snapshot } = buildWidgetSnapshot({ entries, settings: settings({ widgetShowWords: true }), today: TODAY });
    assert.deepEqual(Object.keys(snapshot).sort(), swiftFields('DiarySnapshot'));
    assert.deepEqual(Object.keys(snapshot.theme).sort(), swiftFields('WidgetPalette'));
    assert.deepEqual(Object.keys(snapshot.days[TODAY]).sort(), swiftFields('WidgetDayInfo'));
    assert.deepEqual(Object.keys(snapshot.days[TODAY].onThisDay ?? {}).sort(), swiftFields('WidgetMemory'));
    assert.deepEqual(Object.keys(snapshot.moodList[0]).sort(), swiftFields('WidgetMoodInfo'));
  });

  it('keeps page words and photos out unless they are allowed', () => {
    const hidden = buildWidgetSnapshot({ entries, settings: settings(), today: TODAY });
    const memory = hidden.snapshot.days[TODAY].onThisDay;
    assert.equal(memory?.id, 'last-year');
    assert.equal(memory?.yearsAgo, 1);
    assert.equal(memory?.mood, 'loved');
    assert.equal(memory?.words, null);
    assert.equal(memory?.hasPhoto, false);
    assert.deepEqual(hidden.photos, []);
    assert.ok(!JSON.stringify(hidden.snapshot).includes('cocoa'));

    const shown = buildWidgetSnapshot({ entries, settings: settings({ widgetShowWords: true }), today: TODAY });
    assert.equal(shown.snapshot.days[TODAY].onThisDay?.words, 'Snow day. Hot cocoa, two blankets, zero plans.');
    assert.equal(shown.snapshot.days[TODAY].onThisDay?.hasPhoto, true);
    assert.deepEqual(shown.photos, [{ date: TODAY, uri: 'file:///photos/snow.jpg' }]);
  });

  it('lists written days and moods, newest page first, without sample pages', () => {
    const { snapshot } = buildWidgetSnapshot({ entries, settings: settings({ checkInMoods: { '2026-12-04': 'grateful' } }), today: TODAY });
    assert.deepEqual(snapshot.written, ['2026-12-07', '2026-12-06', '2026-12-05', '2025-12-08']);
    assert.equal(snapshot.moods['2026-12-07'], 'sad');
    assert.equal(snapshot.moods['2026-12-04'], 'grateful');
    assert.equal(snapshot.moods[TODAY], undefined);
    assert.deepEqual(snapshot.pageIds, {});
  });

  it('fails closed for missing or malformed sharing settings across all three days', () => {
    const privateEntries = ['08', '09', '10'].map((day) => page(`2025-12-${day}`, {
      title: 'Private title', body: 'Private body', photos: ['diary-photo://secret.jpg'],
    }));
    for (const flag of [undefined, null, false, 'false', 'true', 0, 1]) {
      const { snapshot, photos } = buildWidgetSnapshot({
        entries: privateEntries,
        settings: settings({ widgetShowWords: flag as Settings['widgetShowWords'] }),
        today: TODAY,
      });
      assert.equal(snapshot.showWords, false);
      assert.deepEqual(photos, []);
      for (const day of Object.values(snapshot.days)) {
        assert.equal(day.onThisDay?.words, null);
        assert.equal(day.onThisDay?.hasPhoto, false);
      }
      assert.ok(!JSON.stringify(snapshot).includes('Private'));
      assert.ok(!JSON.stringify(snapshot).includes('secret.jpg'));
    }
  });

  it('covers today and the next two days, so widgets roll over at midnight', () => {
    const { snapshot } = buildWidgetSnapshot({ entries: [page(TODAY)], settings: settings(), today: TODAY });
    assert.deepEqual(Object.keys(snapshot.days).sort(), ['2026-12-08', '2026-12-09', '2026-12-10']);
    assert.equal(snapshot.pageIds[TODAY], `page-${TODAY}`);
    for (const day of Object.values(snapshot.days)) {
      assert.ok(day.prompt.length > 0);
      assert.ok(day.saying.length > 0);
    }
    assert.deepEqual(snapshot.pal, { id: 'mochi', name: 'Mochi' });
  });

  it('works with no pal', () => {
    const { snapshot } = buildWidgetSnapshot({ entries: [], settings: settings({ buddyId: 'none' as Settings['buddyId'] }), today: TODAY });
    assert.equal(snapshot.pal, null);
  });
});

describe('widget colors', () => {
  it('keeps small text and buttons readable in every book style', () => {
    for (const theme of THEMES) {
      const palette = widgetPalette(theme);
      for (const color of Object.values(palette)) assert.match(color, /^#[0-9A-F]{6}$/, `${theme.id} ${color}`);
      assert.ok(contrast(palette.ink, palette.paper) >= 4.5, `${theme.id} ink`);
      assert.ok(contrast(palette.soft, palette.paper) >= 4.5 || palette.soft === palette.ink, `${theme.id} soft`);
      assert.ok(contrast(palette.accentInk, palette.accent) >= 4.5 || palette.accentInk === palette.paper, `${theme.id} button`);
    }
  });

  it('reads three, six and eight digit hex colors', () => {
    assert.equal(hex6('#abc'), '#AABBCC');
    assert.equal(hex6('#F2A2B8'), '#F2A2B8');
    assert.equal(hex6('#F2A2B880'), '#F2A2B8');
    assert.equal(hex6('rgba(0,0,0,0.2)'), null);
  });
});

describe('widget moods', () => {
  it('starts with the usual six faces', () => {
    assert.deepEqual(favoriteMoods([], {}, TODAY), ['happy', 'calm', 'tired', 'sad', 'excited', 'loved']);
  });

  it('swaps in a mood that gets used a lot for one that does not', () => {
    const grateful = [1, 2, 3, 4].map((day) => page(`2026-12-0${day}`, { mood: 'grateful' }));
    const happy = page('2026-12-05', { mood: 'happy' });
    const faces = favoriteMoods([...grateful, happy], {}, TODAY);
    assert.equal(faces.length, 6);
    assert.ok(faces.includes('grateful'));
    assert.equal(faces[0], 'happy');
  });

  it('shortens page text to plain words', () => {
    assert.equal(excerpt({ title: '', body: '<b>Hello</b>   **there**' }), 'Hello there');
    assert.equal(excerpt({ title: 'Snow day', body: 'ignored' }), 'Snow day');
    assert.equal(excerpt({ title: '', body: '  ' }), null);
    const long = excerpt({ title: '', body: 'word '.repeat(40) }, 30);
    assert.ok(long && long.endsWith('…') && long.length <= 31);
  });
});

describe('mood check-ins from the widget', () => {
  it('ignores anything that is not a known mood on a real date', () => {
    assert.deepEqual(parseCheckIns('not json'), []);
    assert.deepEqual(parseCheckIns('{"date":"2026-12-08"}'), []);
    assert.deepEqual(
      parseCheckIns('[{"date":"2026-12-08","mood":"calm"},{"date":"yesterday","mood":"calm"},{"date":"2026-12-08","mood":"meh"}]'),
      [{ date: '2026-12-08', mood: 'calm' }],
    );
  });

  it('keeps the latest mood per day for a month', () => {
    const merged = mergeCheckIns({ '2026-10-01': 'sad', '2026-12-07': 'happy' }, [
      { date: '2026-12-07', mood: 'tired' },
      { date: TODAY, mood: 'calm' },
    ], TODAY);
    assert.deepEqual(merged, { '2026-12-07': 'tired', [TODAY]: 'calm' });
  });

  it("gives the day's newest page the mood", () => {
    const entries = [page(TODAY, { id: 'old', updatedAt: 1 }), page(TODAY, { id: 'new', updatedAt: 9 }), page(TODAY, { id: 'demo', sample: true, updatedAt: 20 })];
    const updates = pagesForCheckIns(entries, [{ date: TODAY, mood: 'sad' }, { date: TODAY, mood: 'calm' }], 100);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].id, 'new');
    assert.equal(updates[0].mood, 'calm');
    assert.equal(updates[0].updatedAt, 100);
    assert.deepEqual(pagesForCheckIns(entries, [{ date: '2026-12-01', mood: 'calm' }], 100), []);
  });
});
