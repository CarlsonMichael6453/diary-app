# Diary App

A scrapbook diary from KoiFlame Studios LLC that runs as a website and as an iOS and Android app from one Expo codebase. Pages stay on the device. Themes, stickers, a little pal, and three mini-games all live in the same book.

## Run it on the web

```bash
npm install
npm run web
```

Open [http://localhost:43123](http://localhost:43123).

## Open it on a phone with Expo Go

1. Install [Expo Go](https://expo.dev/go) from the App Store or Google Play. This project uses Expo SDK 58, so update Expo Go if it says the project is too new.
2. From this folder:

```bash
npm install
npx expo start
```

3. Phone and computer on the same Wi-Fi: scan the QR code with the iOS camera or with Expo Go on Android.
4. If the phone is on another network, start with a tunnel instead:

```bash
npx expo start --tunnel
```

`npm run ios` and `npm run android` open a simulator or emulator when you have one installed. iOS builds need macOS.

## Live website

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) exports the web app and deploys it to GitHub Pages on every push to `main`. After the repository exists as `CarlsonMichael6453/diary-app` and Pages is set to **GitHub Actions** (Settings → Pages), the site is:

[https://carlsonmichael6453.github.io/diary-app/](https://carlsonmichael6453.github.io/diary-app/)

## What’s in the book

- **Diary** — more than one page a day, written on paper that matches the theme. A daily prompt is chosen from a built-in list and stays the same all day.
- **Mood** — one mood per page, with an emoji and a color. The calendar tints that day with it.
- **Photos** — up to four per page, stored with the page.
- **Stickers** — drag to place, drag the gold dot to resize, and use Rotate. There are 100+ original SVG stickers in themed packs.
- **Calendar** — month grid. Tap a day to open its pages or start one.
- **Search** — any word, with the matches highlighted.
- **Games** — memory match, sticker catch, and a once-a-day spin. They pay coins, and sometimes a sticker or an accessory. A daily visit gift and a writing-streak bonus stack on top.
- **Settings** — book styles for the pages and the cover, including Neon, Retro 80s, Psychedelic, Vaporwave, Galaxy, Grunge, Steampunk, Witchy, Candy, Forest, Sunset, and Cyberpunk, plus the original ten. Five animated styles are Diary Plus. A page can wear a different theme than the book.
- **Sound** — a short squeak for each pal, an original chime for each mood, fifteen recorded CC0 page turns, and original game, sticker, and reward sounds. Master, pal, page-turn, and book-opening toggles, plus volume. The phone’s silent switch is respected for effects; a voice note you tap plays anyway.
- **Pal** — Mochi, Batsy, Sprout, Glitter, Prism, Inky, Pip, Nova, Shelly, and Ghosty, or none. Ember the baby dragon and Lumi the unicorn are Diary Plus. Pals react to the mood, the streak, and whether you are writing, and they wear accessories from games, streaks, and coins.
- **Reminder** — a local daily notification on a phone. On the web, a nudge on the diary if today’s page is still blank.
- **Lock** — opening the app shows a closed book in the current style. **Lock diary on open** asks for Face ID, fingerprint, or the passcode. On the web it asks for the passcode, or a tap if none is set. Turning the toggle off still shows the cover for a moment, then opens it. Coming back from the background locks again only while the toggle is on.
- **Feedback** — Send feedback on the diary home and in Settings. A rating and a note open an email. Diary pages are not attached.
- **Review** — after a writing streak of 3 days, or after winning a mini-game, the book may ask “Enjoying Diary App?”. Never at launch, at most every 90 days, and at most 3 times.

Six sample pages are already in the book so the calendar is not empty. They are marked Sample, they do not count toward the writing streak, and Settings can remove them.

## Paywall

Diary Plus is a paid upgrade, but version 1 sells nothing. `PURCHASES_ENABLED` in [`src/logic/plus.ts`](src/logic/plus.ts) is `false`, so the paywall, coin pouches and the Diary Plus section in Settings are hidden. Plus-only items are left out of every shop and picker: Ember and Lumi, premium packs and legendary stickers, the animated book styles, moving designs and metallic shine, and Plus room goods. They are never given away. Anything already owned or in use stays visible, and a device that already has Plus sees everything.

The checkout behind the flag is still a mock, and nothing is charged. The provider lives in `src/services/purchases.ts`. To sell Diary Plus in an update, implement the same `PurchaseProvider` interface with RevenueCat or StoreKit, return it from `getPurchaseProvider()`, then set `PURCHASES_ENABLED` to `true`. Apple requires in-app purchase for unlocking features in the app. Common and rare stickers can be bought with coins. Games can drop a rare sticker, and very rarely an epic one.

## Privacy and a future sync

Entries, photos, coins, and the passcode hash stay in on-device storage (AsyncStorage, plus the platform secure store for the passcode on a phone). Settings → **Backup** → **Save JSON backup** writes a versioned JSON snapshot. Restoring that file is the same shape a cloud sync would use. The empty adapter is `src/sync/adapter.ts`.

## Sounds

Each pal has a tiny synthesized squeak (no licensed audio): Mochi, Batsy, Sprout, Glitter, Prism, Inky, Pip, Nova, Shelly, Ghosty, Ember, and Lumi. Tapping the pal plays it, and so does a reaction when the streak or a save changes. Choosing a mood plays that mood’s own short original clip instead: a bright chime, a rising sparkle, a soft bell, a two-note heart, a descending minor, a muted thump, a nervous wobble, a sleepy slide, and the same kind of gentle tone for grateful and hopeful. Those clips are synthesized by `scripts/synthesize-sounds.mjs` into `assets/sounds/moods/` and stay under a second. Unlocking Diary Plus plays a longer original rising chime from `assets/sounds/plus/`. Opening the closed book plays that cover’s own short original jingle, from `assets/sounds/open/`, and does not play a page turn. Each book style has a different tune plus a cover sound (leather creak, cloth thump, sparkle, crisp paper, metal, vinyl, a soft sky, or lava). Settings can turn that opening music off. Page turns pick one of fifteen recorded CC0 clips at random and will not repeat the same clip twice in a row. They play when a page curl lands, when you change tabs or screens, and when you change the calendar month. A sideways swipe anywhere on a page curls the paper with your finger. Letting go short of the turn lets the page fall back, quietly.

The games have their own sounds too. Memory match flips, chimes on a pair, and sighs on a miss. Sticker catch pops on each sticker, splats on an ink blot, and ticks through its last three seconds. The daily spin ticks as each wedge passes the pointer. Every reward card clinks coins, or sparkles when a sticker or an accessory drops. Placing a sticker pops, and buying one clinks. On phones these also give a light tap of haptics.

Settings → **Sound** has a master toggle, separate pal, page-turn, and book-opening toggles, and Off / Soft / Medium / Full. Mood, Plus, game, sticker, and reward sounds follow the master toggle and the volume. Every file is leveled by loudness for its role, so no sound needs its own volume cap.

On iOS and Android, effects play through `expo-audio` with `playsInSilentMode: false`, so iOS Silent and Android vibrate/silent skip them. Players are made the first time a sound is needed, and the page turns load a moment after launch. `src/services/audioMode.ts` owns the audio session: effects, voice-note playback (plays with the silent switch on), and recording (iOS only records when the session allows it). In the browser, `src/services/soundEngine.web.ts` plays through the Web Audio API: each file is decoded once, quick repeats overlap, and the volume setting works in Safari on iPhone, where an `<audio>` element's volume cannot change.

Pal squeaks, mood chimes, the Plus chime, the game, sticker, and reward sounds, and every book-opening clip are generated by `scripts/synthesize-sounds.mjs` (book openings are MP3s, so it needs ffmpeg with libmp3lame). Page turns are the files in `assets/sounds/pageturn/`. Opening clips are original and are listed in [`assets/sounds/open/LICENSES.md`](assets/sounds/open/LICENSES.md).

### Writing music

In **Settings → Writing music**, choose **Pastel Morning**, **Midnight Library**,
**Whispering Leaves**, **Late Night Pages** or **Solitude Pages** and tap
**Play music**. The selected song repeats while the diary is open. Its level
is independent of ambience and page sounds. Only the track and volume are
saved. Music starts off, pauses for voice notes and stops when Sound is off,
the book closes, or the app or tab leaves the foreground.

The five supplied recordings are bundled in `assets/sounds/music/` as stereo
AAC files, with smoothed loop joins and matched loudness. The web player loads only the chosen song. See [writing music provenance](assets/sounds/music/LICENSES.md). **Midnight Library** in
the ambience section remains the original room and fireplace soundscape.

### Writing ambience

Settings → **Writing ambience** adds four optional soundscapes: **Rainy Window**
(rain and soft wind), **Midnight Library** (quiet room and fireplace),
**Enchanted Forest** (leaves and distant birds), and **Cozy Café** (a soft café
murmur and rain). These are original synthesized loops bundled with the app;
native playback does not need a network connection. Their source and provenance
are in `scripts/synthesize-ambience.mjs` and `assets/sounds/ambience/LICENSES.md`.

Ambience starts **off**. Choose a scene and tap **Play** for the current session;
the scene and its separate volume setting are remembered, but playback is never
restored automatically after restarting. The Sound master switch and native
silent mode still apply. Leaving the app or browser tab, or closing the book,
stops the session. Voice notes temporarily suspend ambience so it cannot overlap
their recording or playback. Existing page, pal, mood, and game sounds retain
their own settings.

### Sound credits

Attribution is not required. These page turns are CC0. Full notes are in [`assets/sounds/pageturn/LICENSES.md`](assets/sounds/pageturn/LICENSES.md).

- `real-1-slow-journal.mp3` — Great page that turns #1, DenisChardonnet / BigSoundBank. CC0 1.0. https://bigsoundbank.com/great-page-that-turns-1-s0363.html
- `real-2-journal-rustle.mp3` — Great Page that Turns #1, DenisChardonnet / BigSoundBank. CC0 1.0. https://bigsoundbank.com/great-page-that-turns-1-s0362.html
- `real-4-book-page-turn.mp3` — Turn over the book page 1, phantastonia, with sounds by Hörspiel-Werkstatt Bad Hersfeld. CC0 1.0. https://freesound.org/people/phantastonia/sounds/457919/
- `real-5-book-page-flip.mp3` — Turn over the book page 2, phantastonia, with sounds by Hörspiel-Werkstatt Bad Hersfeld. CC0 1.0. https://freesound.org/people/phantastonia/sounds/457916/
- `real-6-heavy-sketchbook.mp3` — Paper Sketchbook Page Flips 1 (one turn), OwlStorm. Optional credit: Ashe Kirk or Owlish Media. CC0 1.0. https://freesound.org/people/OwlStorm/sounds/320148/

Each of those five also has a `-faster` and a `-slower` file. Those ten clips are speed-modified derivatives of the same CC0 sources, not new recordings. They stay CC0, and the same optional credits apply.

## Closed book

On launch the diary is a closed cover painted in the current book style, title included. **Lock diary on open** (on by default) keeps it shut until Face ID, fingerprint, or the existing passcode opens it. The web app has no biometrics, so it uses the passcode, or an Open button when a passcode has not been set. With the toggle off, the cover shows for a moment and then opens on its own, with a page-turn sound and a short cover animation. Reduce Motion skips that animation. Leaving the app and coming back closes the book again only when the toggle is on.

## Book styles

Free styles are the original ten (Cutesy, Goth, Girlypop, Rainbow, Cottagecore, Y2K, Minimal, Kawaii, Dark Academia, Ocean) plus Neon, Retro 80s, Psychedelic, Vaporwave, Galaxy, Grunge, Steampunk, Witchy, Candy, Forest, Sunset, and Cyberpunk.

Diary Plus adds the animated covers: Neon Glow, Galaxy Drift, Lava Lamp, Sparkle Rain, and Aurora. The motion is a few drifting shapes. Reduce Motion shows those styles without the movement. They use the same mock paywall as Ember and Lumi.

## Books, backups, and stats

The home screen can hold more than one book (Daily, Travel, Secrets, or whatever you name). Each book keeps the style you pick while it is open. Search can filter the open book by a tag.

**On this day** shows a page from the same month and day in an earlier year and opens it.

**Mood stats** is a year-in-pixels grid, mood counts, and “On good days you…” when a tag or activity keeps showing up on the kinder days.

Settings → **Backup** shows the last backup time and reminds you when it has been quiet. You can save JSON (plain or passphrase-encrypted), CSV, or a readable PDF. On a phone the share sheet can put the file in iCloud Drive, Google Drive, or Files. On the web it downloads, and import reads a file you choose. Day One JSON, a Day One zip that contains JSON, Daylio CSV, and plain text can be imported. Photos and settings travel inside the Diary App JSON backup: photos live in IndexedDB on the web and in the app's files on a phone, so saving a backup copies each picture into the file, and restoring stores them again. If the passphrase box is empty when you import a locked backup, the app asks for it instead of guessing. **Erase everything on this device** resets every book, not just the open one.

**Encrypt entries on this device** scrambles the on-device copy with a key in the secure store. The website keeps that key in local storage, which is weaker than a phone. **Privacy** explains that diary words are not uploaded. Place labels and weather stickers are optional, manually chosen, and stored on the device with the page. They do not request location access or use a weather service. Existing saved place and weather strings are preserved. The two settings simply expand their respective fields on new pages.

Voice notes, a drawing layer, and page templates (gratitude, travel, therapy recap, dream log, daily check-in, goals, blank) live on the page. A voice note is stored like a photo, behind a `diary-voice://` reference: in IndexedDB on the web and in the app's documents folder on phones, never in the recorder's own temporary file. Backups carry voice notes, and restoring stores them again. Pal reminders use a pool of more than 50 sayings, skip the one just used, and stay quiet during quiet hours (10pm–7am).

Home-screen widgets (mood check-in, write today, streak, pal peek) and Apple Health / Health Connect need a development or EAS build. They do not run in Expo Go or on the website. Settings → **Widget preview** shows the cards. Stickers are the artwork only: no tile behind them. Rarity is a small glow and badge.

The first launch says there is no AI and that the diary stays on the device, with a link to backups and PDF export. The same promise is on the Privacy screen. Send feedback still emails only what you type.

**Sticker packs** in the store have a cover, a preview, and a mock price. Some cost coins and some are Diary Plus. Packs you own are grouped in the sticker album.

**Shake to open** uses the phone accelerometer. On the web, wiggling the pointer over the cover does the same thing. If the diary is locked, that motion asks for Face ID or the passcode instead of skipping it. Tap to open stays available, and Reduce Motion or the Settings toggle turns the gesture off.

## Feedback

**Send feedback** sits at the top of Settings and on the diary home. The form asks for a thumbs up or down, or 1 to 5 stars, a note, and an optional reply-to email. It adds the app version, the platform (web, iOS, or Android), and the OS version, then opens a `mailto:` link. There is no backend.

The only destination address is `FEEDBACK_EMAIL` in [`src/config.ts`](src/config.ts). If that value is ever set back to the `feedback@example.com` placeholder, the form says feedback isn’t configured and does not open a mail link.

The form says “Your diary entries are never included.” The mail body is only the rating, the note, the optional reply-to, the version, the platform, and the OS version. Entries, titles, moods, photos, search terms, and sticker data are not read and not attached.

## Store review

The store's own review card can appear right after a page is saved on a writing streak of at least 3 days, or after a mini-game win (memory, a catch round with a score, or the daily spin). It never appears at launch, and there is no question of ours in front of it: Apple and Google both ask apps to call their review card directly. It opens through `expo-store-review`. On the web that call does nothing.

The last-asked time and the count are stored on the device, apart from the diary. The gap is 90 days and the cap is 3 asks. Those thresholds live next to `FEEDBACK_EMAIL` in [`src/config.ts`](src/config.ts).

## Widgets

The iPhone has six widgets, all following the book style and pal you're using:

- **Write today** (small, medium, Lock Screen): today's prompt and a saying from your pal. Opens today's page.
- **Mood check-in** (small, medium, Lock Screen): tap a face to log today's mood without opening the app. The app picks it up the next time it opens, and a new page for that day starts with it.
- **Streak** (small, medium, and three Lock Screen sizes): days in a row with a page. The medium size shows each day's mood.
- **Pal peek** (small, Lock Screen): your pal and one of their sayings.
- **On this day** (small, medium, large, Lock Screen): a page from this date in past years. Its words and photo appear only when **Show page words and photos** is on in Settings, and Lock Screen widgets never show them.
- **Today** (large): prompt, pal and the week in one.

How it fits together:

- `src/logic/widgetSnapshot.ts` builds a small snapshot of the diary for today and the next two days. `src/components/WidgetSync.tsx` sends it whenever the diary changes, through the local module in `modules/diary-widgets`, to an App Group the widgets can read.
- The widgets themselves are SwiftUI in `targets/widgets`. `plugins/withDiaryWidgets.js` copies them into the iOS project on prebuild and adds the extension target, the App Group and the EAS signing details.
- The pal pictures in `targets/widgets/WidgetAssets.xcassets` were rendered from the app's own pal drawings, in six moods each.
- They need iOS 17 and a development, TestFlight or App Store build. They don't run in Expo Go or on the web. The **iPhone build** check on pull requests compiles the app and its widgets so mistakes show up before an EAS build.
- Android widgets aren't built yet.

Turning off word/photo sharing publishes a private snapshot immediately and
invalidates outstanding photo work. The native bridge checks the current
permission and revision again before writing thumbnails, so an earlier copy
cannot restore a photo after revocation. Widget privacy tests include deferred
JavaScript operations and native shared-cache checks. A new native build is
needed for the bridge changes; the website deployment alone does not update an
installed iPhone app. See [device checks](docs/widgets-and-ambience-device-checks.md)
for real-iPhone privacy, WidgetKit refresh, and audio verification.

## Shipping to the App Store

- The iOS bundle identifier is `com.koiflame.diary`. The widget extension is `com.koiflame.diary.widgets`, and the app and widgets share the App Group `group.com.koiflame.diary`. The Android package name is `com.koiflame.diary`. `eas.json` does not set a separate identifier; EAS reads these from the Expo config.
- `eas.json` has a `preview` profile (internal install) and a `production` profile that bumps the build number on the server. Build with `eas build --platform ios --profile production` and send it to TestFlight with `eas submit --platform ios`.
- Every permission has its own explanation in `app.json`: microphone (voice notes), camera and photos (page photos), and motion (shake to open). There is no background audio and no location permission.
- The app is iPhone only for now (`supportsTablet: false`).
- Entries can be encrypted with standard algorithms (`@noble/ciphers`), so `ITSAppUsesNonExemptEncryption` is `true`. In App Store Connect, answer that the app uses standard encryption algorithms. Apple then asks about France, and a yearly self-classification report goes to the US government.
- New users see three short screens first: privacy, pick a pal, and choose a look.

## Tests

```bash
npm test
```

## Adding a pal

1. Add a `BuddyDef` in `src/buddies/catalog.ts` (copy, perch, anchors, premium flag).
2. Draw the pal in `src/buddies/BuddyView.tsx` and register it on `BUDDY_DRAW`.

Accessories are an `OutfitDef` plus a branch in `drawOutfit`.

## Adding a sticker

Add a row in `src/stickers/catalog.ts`. If the art is new, add a key to `ART_KEYS` and a drawing function in `src/stickers/art.ts`.
