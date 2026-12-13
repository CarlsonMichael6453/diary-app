# Widget privacy verification

The widget photo update uses a fresh native revision. Permission changes and the
final file writes share one lock, while thumbnails are rendered outside it. A
request that was valid before OFF cannot write after OFF, even after ON is selected
again. Empty requests use the same revision check so stale cleanup cannot remove
newer photos. Snapshot schema version 1, all widget layouts and the default OFF
setting are retained.

## Automated checks

- `node --import tsx --test test/widgets.test.ts test/widgetPhotoSync.test.ts test/widgets.sync.test.ts`
  covers the snapshot shape/defaults and deterministic delayed URI resolutions,
  revocation, rapid toggles, replacements, disposal, failures and retry results.
  The effect harness also verifies immediate publication, debounce cancellation
  and actual foreground/teardown wiring without starting React Native.
- On macOS, `swiftc modules/diary-widgets/ios/WidgetPhotoStore.swift test/native/WidgetPhotoStoreTests.swift -o /tmp/widget-photo-store-tests && /tmp/widget-photo-store-tests`
  executes the actual Foundation persistence class against temporary files and an
  isolated UserDefaults suite, including concurrent revocation, stale commits,
  malformed permissions, legacy cleanup and filesystem failure recovery.
- The iPhone workflow compiles both the WidgetKit extension and the host app.

## Build and upgrade

Ship a new signed native build. A JS-only OTA update cannot repair an old native
writer already in use. New JS on an old binary sends a private snapshot and requests
cleanup, and withholds photo writes until the native update. Older JS on a new
binary can still publish snapshots and clear photos, but nonempty legacy photo
requests are rejected because they have no revision. Original diary photos and
storage identifiers are unchanged.

## Physical iPhone checks (manual, still required)

Use recognizable fictional entries for today and the next two dates in an earlier
year. Run a signed development/TestFlight build with the App Group entitlement.

1. **Defaults and upgrade:** fresh install starts with sharing OFF. Upgrade a PR #50
   build that already has copied photos, turn sharing OFF, and inspect the App Group:
   no `otd-*.jpg` thumbnails remain and the snapshot has no private excerpts.
2. **Both async boundaries:** delay URI resolution in JS, then separately delay
   native rendering before commit. Toggle OFF while each is pending, release it,
   and confirm no thumbnail returns. Repeat ON → OFF → ON → OFF and entry deletion.
3. **Lifecycle:** turn OFF and immediately background, terminate or lock the app.
   Reopen and confirm cleanup is retried and sharing remains OFF after restarting
   the phone. Exercise a missing/corrupt image and verify a later valid image works.
4. **Widget refresh:** check On this day at every Home Screen size, Smart Stacks,
   StandBy and widget gallery previews. Record how long a previously rendered view
   takes to refresh. `reloadAllTimelines()` is a request; this code cannot erase an
   already-rendered iOS widget image synchronously.
5. **Lock Screen:** words and photos stay absent in all accessory widgets with the
   setting both ON and OFF. Check Always-On Display when supported.
6. **Regression:** all six widgets, mood check-ins, page deep links, themes, pals and
   midnight rollover still behave as before. The shared snapshot may retain allowed
   dates/moods/page IDs in private mode; only page words and photos are gated here.

Do not mark these device checks complete based on simulator compilation or Node tests.
