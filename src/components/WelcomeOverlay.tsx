import { router, usePathname, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BuddyView } from '../buddies/BuddyView';
import { getBuddy } from '../buddies/catalog';
import { useDiary } from '../store/useDiary';
import { useTheme } from '../theme/BookTheme';
import { getTheme } from '../theme/themes';
import { Button } from './ui';

/** The pals and book styles offered on first run. Everything else is in the app. */
export const INTRO_PALS = ['mochi', 'batsy', 'sprout', 'inky', 'nova', 'glitter'] as const;
export const INTRO_BOOKS = ['cutesy', 'goth', 'cottagecore', 'galaxy', 'minimal'] as const;
const STEPS = 3;

/** First run, shown once: privacy, then a pal, then a look for the first book. */
export function WelcomeOverlay() {
  const theme = useTheme();
  const path = usePathname();
  const seen = useDiary((state) => state.settings.seenWelcome);
  const buddyId = useDiary((state) => state.settings.buddyId);
  const books = useDiary((state) => state.settings.books);
  const activeBookId = useDiary((state) => state.settings.activeBookId);
  const patchSettings = useDiary((state) => state.patchSettings);
  const [step, setStep] = useState(0);
  if (seen || path.includes('pal-fit')) return null;

  const bookThemeId = books.find((book) => book.id === activeBookId)?.themeId ?? 'cutesy';

  function finish(href?: Href) {
    patchSettings({ seenWelcome: true });
    if (href) router.push(href);
  }

  function pickBook(themeId: (typeof INTRO_BOOKS)[number]) {
    patchSettings({ books: books.map((book) => (book.id === activeBookId ? { ...book, themeId } : book)) });
  }

  const title = { color: theme.colors.ink, fontFamily: theme.display, fontSize: 34 } as const;
  const body = { color: theme.colors.ink, fontFamily: theme.body, fontSize: 17, lineHeight: 26 } as const;

  return (
    <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 60, backgroundColor: theme.colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center', gap: 12 }}>
          <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, fontSize: 14 }}>
            {step + 1} of {STEPS}
          </Text>

          {step === 0 ? (
            <>
              <Text style={title}>Your diary stays here</Text>
              <Text style={body}>There is no AI in this app or on the website. Nothing reads your pages, and nothing you write is uploaded.</Text>
              <Text style={{ ...body, color: theme.colors.inkSoft, fontSize: 16, lineHeight: 24 }}>
                Pages, photos, voice notes, and drawings stay on this device. You can back them up yourself, or print and export a PDF, from Settings. Send feedback only emails the rating and note you type. It never includes diary entries.
              </Text>
              <Button label="Next" onPress={() => setStep(1)} />
              <Button label="How to back up or export a PDF" tone="ghost" onPress={() => finish('/privacy' as Href)} />
            </>
          ) : null}

          {step === 1 ? (
            <>
              <Text style={title}>Pick a pal</Text>
              <Text style={body}>Your pal keeps you company on every page. You can switch pals any time.</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                {INTRO_PALS.map((id) => {
                  const selected = buddyId === id;
                  const name = getBuddy(id)?.name ?? id;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="button"
                      accessibilityLabel={name}
                      accessibilityState={{ selected }}
                      onPress={() => patchSettings({ buddyId: id })}
                      style={{ width: 104, alignItems: 'center', paddingVertical: 8, borderRadius: theme.radius, borderWidth: 2, borderColor: selected ? theme.colors.accent : 'transparent', backgroundColor: selected ? theme.colors.card : 'transparent' }}
                    >
                      <BuddyView buddyId={id} outfits={[]} mood="happy" streak={3} writing={false} finished entryCount={6} size={76} still />
                      <Text style={{ color: theme.colors.ink, fontFamily: theme.body, fontSize: 15, marginTop: 4 }}>{name}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Button label="Next" onPress={() => setStep(2)} />
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text style={title}>Choose a look</Text>
              <Text style={body}>This styles your first book. Every book can have its own, and you can change it in Settings.</Text>
              <View style={{ gap: 8 }}>
                {INTRO_BOOKS.map((id) => {
                  const look = getTheme(id);
                  const selected = bookThemeId === id;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="button"
                      accessibilityLabel={look.name}
                      accessibilityState={{ selected }}
                      onPress={() => pickBook(id)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: theme.radius, backgroundColor: look.colors.paper, borderWidth: 2, borderColor: selected ? look.colors.ink : look.colors.line }}
                    >
                      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: look.colors.accent }} />
                      <Text style={{ flex: 1, color: look.colors.ink, fontFamily: look.display, fontSize: 20 }}>{look.name}</Text>
                      {selected ? <Text style={{ color: look.colors.ink, fontFamily: look.body, fontSize: 14 }}>Chosen</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
              <Button label="Start writing" onPress={() => finish()} />
            </>
          ) : null}

          {step > 0 ? <Button label="Back" tone="ghost" onPress={() => setStep(step - 1)} /> : null}
        </View>
      </ScrollView>
    </View>
  );
}
