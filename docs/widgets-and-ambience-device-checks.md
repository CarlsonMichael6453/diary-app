# Widget privacy and writing ambience: device checks

Use a signed development or TestFlight build on an iPhone. The native widget
bridge changes require a new native build; a web deploy does not update an
installed iPhone app. Use fictional diary text and test photos for these checks.

## Widget privacy

1. Upgrade a build from PR #50 with an On this day photo already cached. Confirm
   that the words/photos switch retains its current value, and that a new
   installation still starts with sharing off.
2. Add small, medium, and large On this day widgets. With sharing off, confirm
   that the shared snapshot has no page words, its photo flags are false, and no
   `otd-*.jpg` files remain in the App Group container.
3. With sharing enabled, show photos for today and the next two days. Hold a
   photo resolution or native render in a debug build, turn sharing off, then
   release it. The old request must not restore any thumbnail.
4. Repeat with rapid ON → OFF → ON → OFF transitions, an entry deletion, and a
   replacement photo. A stale request must not overwrite the current photo or
   delete the latest request's files.
5. Turn sharing off and immediately background or terminate the app. Reopen it
   and inspect the App Group again. Check an upgrade with a stale thumbnail and
   a missing photo; original diary photos must remain intact.
6. Inspect Home Screen, Smart Stack, Lock Screen, StandBy, and Always-On Display
   where supported. Lock Screen widgets must never show page words/photos.
   Record how long iOS keeps any previously rendered Home Screen content: a
   timeline reload request is not an immediate purge of system-rendered images.
7. Reboot, cross midnight without opening the app, and exercise all six widgets
   and mood check-in. Existing widget sizes, themes, pals, links, and privacy
   defaults must keep working.

## Writing ambience

1. On a fresh install and after reopening, ambience must be off. Select each of
   Rainy Window, Midnight Library, Enchanted Forest, and Cozy Café, then tap Play.
   Check that the selection and volume survive restart but playback does not.
2. Listen through at least two loop boundaries for each track with headphones
   and the phone speaker. Check for clicks, abrupt repeats, harsh peaks, and
   comparable perceived loudness. Check the quietest volume in a quiet room.
3. Change scenes rapidly while a track is loading. Only the latest selection
   may play, and Stop must also cancel an unfinished load.
4. Adjust ambience volume independently of effects. Turn the Sound master off
   during playback. Check silent/vibrate modes and an incoming interruption.
5. Record a voice note with ambience playing. Ambience must stop before the
   microphone records, and no ambience should be captured by the recording.
   Play, pause, finish, and delete a voice note; confirm the audio session returns
   to the correct mode without overlapping loops.
6. Close the book, switch away, lock the phone, and unplug headphones. Confirm
   no unexpected playback continues or starts when returning. Start again using
   the visible Play control.
7. In iPhone Safari, start using a tap, change volume, switch tabs, and return.
   Check browser autoplay restrictions, hidden-tab stopping, and voice recording
   permission cancellation. Verify desktop web and Android playback as available.
8. In an installed native build, enable airplane mode and repeat all four tracks;
   their bundled audio must not need a network connection. On the web, assets
   need to have loaded before testing without connectivity.

Automated TypeScript tests and a simulator compile cover code behavior and
integration. They do not replace listening tests, a signed device's App Group
entitlements, or real WidgetKit refresh and audio-session behavior.
