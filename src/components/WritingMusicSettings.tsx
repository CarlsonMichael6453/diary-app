import { Pressable, Text, View } from 'react-native';

import { WRITING_TRACKS, musicVolume, writingTrack } from '../logic/writingMusic';
import { startWritingMusic, stopWritingMusic, useAmbienceSession } from '../services/ambience';
import { useDiary } from '../store/useDiary';
import { useTheme } from '../theme/BookTheme';
import { Button, FieldLabel } from './ui';

const levels = [
  { value: 0, label: 'Muted' }, { value: 0.2, label: 'Quiet' },
  { value: 0.35, label: 'Soft' }, { value: 0.6, label: 'Full' },
];

export function WritingMusicSettings() {
  const { colors, body, display, radius } = useTheme();
  const settings = useDiary((state) => state.settings);
  const patchSettings = useDiary((state) => state.patchSettings);
  const requested = useAmbienceSession((state) => state.musicRequested);
  const status = useAmbienceSession((state) => state.musicStatus);
  const track = writingTrack(settings.musicTrack);
  const volume = musicVolume(settings.musicVolume);
  const notice = !settings.soundEnabled ? 'Turn on Sound above to play music.'
    : status === 'error' ? 'This track could not start. Tap Retry music.'
    : status === 'loading' ? `Opening ${track.name}.`
    : status === 'playing' ? `Playing ${track.name} on repeat.`
    : volume === 0 ? 'Music is muted. Choose a volume to hear it.'
    : status === 'paused' ? 'Paused while a voice note uses audio.'
    : 'Choose a track and tap Play music.';

  return (
    <View style={{ gap: 8, marginTop: 18 }}>
      <Text style={{ color: colors.ink, fontFamily: display, fontSize: 26 }}>Writing music</Text>
      <Text style={{ color: colors.inkSoft, fontFamily: body }}>
        Listen on its own or mix with ambience. Music stops when you close the book or leave the app.
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Writing track" style={{
        borderRadius: radius, overflow: 'hidden', borderWidth: 1, borderColor: colors.paperEdge,
      }}>
        {WRITING_TRACKS.map((item, index) => {
          const selected = item.id === track.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="radio"
              accessibilityLabel={`${item.name}, music, ${item.duration}`}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              onPress={() => patchSettings({ musicTrack: item.id })}
              style={({ pressed }) => ({
                flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 9,
                borderTopWidth: index ? 1 : 0, borderColor: colors.paperEdge, opacity: pressed ? 0.75 : 1,
                backgroundColor: selected ? colors.chip : colors.card,
              })}
            >
              <Text accessible={false} style={{ color: colors.accent, fontFamily: body, width: 22, textAlign: 'center' }}>
                {selected ? '✓' : String(index + 1).padStart(2, '0')}
              </Text>
              <Text style={{ flex: 1, color: colors.ink, fontFamily: body, fontSize: 16 }}>{item.name}</Text>
              <Text style={{ color: colors.inkSoft, fontFamily: body, fontSize: 13 }}>{item.duration}</Text>
            </Pressable>
          );
        })}
      </View>
      <FieldLabel>Music volume</FieldLabel>
      <View accessibilityRole="radiogroup" accessibilityLabel="Music volume" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {levels.map((step) => {
          const selected = volume === step.value;
          return (
            <Pressable
              key={step.label}
              accessibilityRole="radio"
              accessibilityLabel={`${step.label} music`}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              onPress={() => patchSettings({ musicVolume: step.value })}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: selected ? colors.accent : colors.chip }}
            >
              <Text style={{ color: selected ? colors.onAccent : colors.chipInk, fontFamily: body }}>{step.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.inkSoft, fontFamily: body, fontSize: 13 }}>{notice}</Text>
      <Button
        label={status === 'error' ? 'Retry music' : requested ? 'Stop music' : 'Play music'}
        disabled={!settings.soundEnabled || (!requested && volume === 0)}
        onPress={status === 'error' || !requested ? startWritingMusic : stopWritingMusic}
      />
    </View>
  );
}
