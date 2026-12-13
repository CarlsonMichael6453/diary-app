import { Pressable, Text, View } from 'react-native';

import { AMBIENCE_SCENES, ambienceScene, ambienceVolume } from '../logic/ambience';
import { startAmbience, stopAmbience, useAmbienceSession } from '../services/ambience';
import { useDiary } from '../store/useDiary';
import { useTheme } from '../theme/BookTheme';
import { Button, FieldLabel } from './ui';

export function AmbienceSettings() {
  const theme = useTheme();
  const settings = useDiary((state) => state.settings);
  const patchSettings = useDiary((state) => state.patchSettings);
  const requested = useAmbienceSession((state) => state.requested);
  const status = useAmbienceSession((state) => state.status);
  const sceneId = ambienceScene(settings.ambienceScene);
  const volume = ambienceVolume(settings.ambienceVolume);
  const scene = AMBIENCE_SCENES.find((item) => item.id === sceneId)!;
  const notice = !settings.soundEnabled ? 'Turn on Sound above to play ambience.'
    : status === 'error' ? 'That sound could not start. Tap Try again.'
    : status === 'loading' ? `Opening ${scene.name}…`
    : status === 'playing' ? `${scene.name} is playing.`
    : requested && volume === 0 ? 'Ambience is muted. Choose a volume to hear it.'
    : status === 'paused' ? 'Paused while a voice note uses audio.'
    : 'Off. Choose a scene and tap Play when you want it.';

  return (
    <View style={{ gap: 8, marginTop: 18 }}>
      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26 }}>Writing ambience</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body }}>
        A little atmosphere for your pages. Off each time you open the app, with its own volume. Stops when you leave the app and pauses for voice notes.
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Ambience scene" style={{ gap: 8 }}>
        {AMBIENCE_SCENES.map((item) => {
          const selected = sceneId === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="radio"
              accessibilityLabel={`${item.name}. ${item.description}`}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              onPress={() => patchSettings({ ambienceScene: item.id })}
              style={({ pressed }) => ({
                flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12,
                backgroundColor: selected ? theme.colors.chip : theme.colors.card,
                borderWidth: selected ? 2 : 1, borderColor: selected ? theme.colors.accent : theme.colors.paperEdge,
                borderRadius: theme.radius, opacity: pressed ? 0.8 : 1,
              })}
            >
              <Text accessible={false} style={{ fontSize: 25 }}>{item.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.ink, fontFamily: theme.body, fontSize: 16 }}>{item.name}</Text>
                <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, fontSize: 13 }}>{item.description}</Text>
              </View>
              <Text accessible={false} style={{ color: theme.colors.ink, fontFamily: theme.body }}>{selected ? '●' : '○'}</Text>
            </Pressable>
          );
        })}
      </View>
      <FieldLabel>Ambience volume</FieldLabel>
      <View accessibilityRole="radiogroup" accessibilityLabel="Ambience volume" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[{ value: 0, label: 'Muted' }, { value: 0.2, label: 'Quiet' }, { value: 0.35, label: 'Soft' }, { value: 0.6, label: 'Full' }].map((step) => {
          const selected = volume === step.value;
          return (
            <Pressable
              key={step.label}
              accessibilityRole="radio"
              accessibilityLabel={`${step.label} ambience`}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              onPress={() => patchSettings({ ambienceVolume: step.value })}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: selected ? theme.colors.accent : theme.colors.chip }}
            >
              <Text style={{ color: selected ? theme.colors.onAccent : theme.colors.chipInk, fontFamily: theme.body }}>{step.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.inkSoft, fontFamily: theme.body, fontSize: 13 }}>{notice}</Text>
      <Button
        label={status === 'error' ? 'Try again' : requested ? 'Stop ambience' : 'Play ambience'}
        disabled={!settings.soundEnabled}
        onPress={status === 'error' || !requested ? startAmbience : stopAmbience}
      />
    </View>
  );
}
