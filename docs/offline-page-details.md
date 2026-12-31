# Offline place labels and weather stickers

The manual controls replace automatic GPS/forecast lookups. The app no longer
depends on a forecast endpoint or location module. Do not reintroduce a network
weather service without reviewing the provider's commercial terms, data payload,
permission and consent flows, and app privacy disclosures.

The existing preference keys retain their persisted values; they now only
expand the respective manual input on new pages. Existing page strings,
including temperatures from earlier versions, remain as stored until the owner
edits or removes them. No bundle identifiers, app group, web origin, or schema
version changed.

## Release-device checklist (use only fictional entries)

- Upgrade an installed previous-version diary with a synthetic saved page and
  both legacy place/weather toggles on. Confirm existing content is visible
  and unchanged, without any location permission prompt.
- With both preferences off, open a blank page and add a place and weather
  manually. With each preference on alone, its field expands but does not
  auto-fill. Select, replace and clear each kind of detail.
- Save a metadata-only page; close/reopen, clear the last detail, and verify
  there is no accidental restoration of removed details. On two consecutive
  pages, verify edits stay on their own page. Test with keyboard open and
  page-turn gestures.
- Turn airplane mode on, restart, and repeat. Confirm no GPS request or
  forecast traffic (including after app upgrade and permission revocation).
- Verify device permissions and the exported native manifests. The Android
  build should not request fine, coarse or background location.
- Back up and restore synthetic pages containing photos, voice notes, stickers,
  legacy weather strings and manual labels. Confirm a previously saved/exported
  file is independent of later changes. Verify no widget privacy regression.
- Confirm the final app policy reflects the exact shipped build, its storage,
  sharing, platform backups, and any future integrations. Signed physical iOS
  and Android checks are still required; this branch does not deploy.
