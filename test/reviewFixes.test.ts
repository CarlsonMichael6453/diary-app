import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { formatListDate } from '../src/logic/dates';
import { promptForDate } from '../src/data/prompts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('delete page flow (2026-12-02 review fix)', () => {
  const entry = read('../app/entry/[id].tsx');

  it('closes the dialog, deletes, and leaves via goBack — not a bare router.back()', () => {
    assert.match(entry, /setConfirmDelete\(false\);\s*\n\s*deleteEntry\(draft\.id\);\s*\n\s*goBack\(\)/);
    assert.doesNotMatch(entry, /deleteEntry\(draft\.id\);\s*\n\s*router\.back\(\)/);
  });

  it('marks the draft deleted so the save-on-exit flush cannot resurrect it', () => {
    assert.match(entry, /const deleted = useRef\(false\)/);
    assert.match(entry, /deleted\.current = true;/);
    // Both the debounced autosave and the unmount flush check the flag.
    assert.ok((entry.match(/if \(deleted\.current\) return;/g) ?? []).length >= 2);
  });
});

describe('loading states (2026-12-02 review fix)', () => {
  it('paints a branded boot placeholder from the static HTML shell', () => {
    const html = read('../app/+html.tsx');
    assert.match(html, /#root:empty/);
    assert.match(html, /Opening your diary…/);
    // web.output is "single", so the served shell comes from this template.
    const template = read('../public/index.html');
    assert.match(template, /#root:empty/);
    assert.match(template, /Opening your diary…/);
  });

  it('shows a loading view in the root layout instead of returning null', () => {
    const layout = read('../app/_layout.tsx');
    assert.match(layout, /Opening your diary…/);
    assert.doesNotMatch(layout, /if \(\(!loaded && !error\) \|\| !hydrated\) return null;/);
  });
});

describe('sample pages (2026-12-02 review fix)', () => {
  it('labels sample pages with a Sample chip in Home, Search, and Calendar lists', () => {
    assert.match(read('../src/components/ui.tsx'), /export function SampleChip/);
    assert.match(read('../app/(tabs)/index.tsx'), /entry\.sample/);
    assert.match(read('../app/(tabs)/index.tsx'), /<SampleChip \/>/);
    assert.match(read('../app/(tabs)/search.tsx'), /<SampleChip \/>/);
    assert.match(read('../app/(tabs)/calendar.tsx'), /<SampleChip \/>/);
  });

  it('adds the year to list dates outside the current year', () => {
    assert.equal(formatListDate('2026-12-02', '2026-12-02'), 'Wed, Dec 2');
    assert.equal(formatListDate('2025-12-02', '2026-12-02'), 'Tue, Dec 2, 2025');
  });
});

describe('open today’s page (2026-12-02 review fix)', () => {
  it('opens the existing page for today when one exists, and keeps a separate new-page action', () => {
    const home = read('../app/(tabs)/index.tsx');
    assert.match(home, /if \(todayEntries\[0\]\) router\.push\(`\/entry\/\$\{todayEntries\[0\]\.id\}` as Href\);/);
    assert.match(home, /Write another page/);
  });
});

describe('daily prompt determinism', () => {
  it('always returns the same prompt for the same calendar date', () => {
    for (const date of ['2026-12-02', '2026-01-01', '2027-06-15']) {
      assert.equal(promptForDate(date), promptForDate(date));
    }
  });
});

describe('count strings (2026-12-02 review fix)', () => {
  it('builds search and streak counts as single spaced strings', () => {
    assert.match(read('../app/(tabs)/search.tsx'), /`\$\{results\.length\} \$\{results\.length === 1 \? 'page' : 'pages'\}`/);
    assert.match(read('../app/(tabs)/games.tsx'), /Writing streak: \$\{streak\} \$\{streak === 1 \? 'day' : 'days'\}/);
  });
});
