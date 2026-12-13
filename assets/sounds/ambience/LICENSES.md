# Writing ambience

These four files are original procedural audio created for this app by
`scripts/synthesize-ambience.mjs`. There are no third-party recordings, samples,
copied melodies, or recorded voices. No third-party sample attribution is needed.
The café crowd texture is filtered noise and soft harmonic grains, with no
phonemes, words, or intelligible speech.

| File | Soundscape |
| --- | --- |
| `rainy-window.wav` | Soft continuous rain, small window droplets, and distant wind. |
| `midnight-library.wav` | A quiet low room wash with a subdued fireplace and gentle crackles. |
| `enchanted-forest.wav` | Moving leaves, soft wind, and occasional distant bird-like calls. |
| `cozy-cafe.wav` | Diffuse crowd-like murmur, rain, and a few quiet cup textures. |

Each loop is 24 seconds of mono 16-bit PCM at 22,050 Hz. The four files total
4,233,776 bytes (about 4.04 MiB). They are bundled for offline use. WAV avoids
encoder padding at the loop boundary. Periodic filtering and wrapped event tails
keep the boundary continuous; there is no inserted silence or whole-loop fade.

The initial mastering target is -26 dBFS RMS, with no peak above -11 dBFS.
This is waveform RMS, not perceived loudness or LUFS. The in-app ambience volume
is separate from the effects volume. Final perceived level and loop playback
should still be auditioned on iPhone speakers, headphones, and Safari.

To reproduce the assets, run `node scripts/synthesize-ambience.mjs` from the
repository root. The generator has fixed seeds and uses only Node's standard
library; it downloads nothing and does not require ffmpeg. The provenance is the
same as the app's other original synthesized sounds in `../open/LICENSES.md`.
