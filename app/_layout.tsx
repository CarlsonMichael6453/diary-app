import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { Caveat_500Medium, Caveat_700Bold } from '@expo-google-fonts/caveat';
import { PlayfairDisplay_500Medium, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { Fraunces_500Medium, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Outfit_400Regular, Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { Comfortaa_500Medium, Comfortaa_700Bold } from '@expo-google-fonts/comfortaa';
import { LibreBaskerville_400Regular, LibreBaskerville_700Bold } from '@expo-google-fonts/libre-baskerville';
import { Quicksand_500Medium, Quicksand_700Bold } from '@expo-google-fonts/quicksand';
import { Cinzel_600SemiBold, Cinzel_700Bold } from '@expo-google-fonts/cinzel';
import { Bungee_400Regular } from '@expo-google-fonts/bungee';
import { PatrickHand_400Regular } from '@expo-google-fonts/patrick-hand';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico';
import { PermanentMarker_400Regular } from '@expo-google-fonts/permanent-marker';
import { SpecialElite_400Regular } from '@expo-google-fonts/special-elite';
import { IBMPlexMono_400Regular, IBMPlexMono_500Medium, IBMPlexMono_700Bold } from '@expo-google-fonts/ibm-plex-mono';
import { Lora_400Regular, Lora_600SemiBold, Lora_700Bold } from '@expo-google-fonts/lora';
import * as Font from 'expo-font';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LockOverlay } from '@/src/components/LockScreen';
import { WelcomeOverlay } from '@/src/components/WelcomeOverlay';
import { WidgetSync } from '@/src/components/WidgetSync';
import { AmbienceSync } from '@/src/components/AmbienceSync';
import { SoundRoutes } from '@/src/components/SoundRoutes';
import { setVaultEncryption } from '@/src/services/vault';
import { useDiary, useHydrated } from '@/src/store/useDiary';
import { BookThemeProvider } from '@/src/theme/BookTheme';
import { firstPaintFontNames, pickFonts } from '@/src/theme/fontLoading';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

/** Every font a theme or the font picker can use. */
const FONTS = {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Caveat_500Medium,
  Caveat_700Bold,
  PlayfairDisplay_500Medium,
  PlayfairDisplay_700Bold,
  Fraunces_500Medium,
  Fraunces_700Bold,
  Outfit_400Regular,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Comfortaa_500Medium,
  Comfortaa_700Bold,
  LibreBaskerville_400Regular,
  LibreBaskerville_700Bold,
  Quicksand_500Medium,
  Quicksand_700Bold,
  Cinzel_600SemiBold,
  Cinzel_700Bold,
  Bungee_400Regular,
  PatrickHand_400Regular,
  Pacifico_400Regular,
  PermanentMarker_400Regular,
  SpecialElite_400Regular,
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
  IBMPlexMono_700Bold,
  Lora_400Regular,
  Lora_600SemiBold,
  Lora_700Bold,
};

/**
 * Phones carry the fonts inside the app, so all of them load at once. On the
 * web each font is a separate download (32 of them, several MB), so the first
 * screen waits only for the open book's fonts and the rest load behind it;
 * the browser swaps each one in as it arrives. A font that fails to load
 * never blocks the diary.
 */
function useFirstPaintFonts(hydrated: boolean): boolean {
  const [ready, setReady] = useState(false);
  const started = useRef(false);
  const web = Platform.OS === 'web';
  useEffect(() => {
    if (started.current || (web && !hydrated)) return;
    started.current = true;
    const first = web ? pickFonts(FONTS, firstPaintFontNames(useDiary.getState().settings)) : FONTS;
    Font.loadAsync(first)
      .catch(() => undefined)
      .finally(() => {
        setReady(true);
        if (web) Font.loadAsync(FONTS).catch(() => undefined);
      });
  }, [hydrated, web]);
  return ready;
}

export default function RootLayout() {
  const hydrated = useHydrated();
  const encryptAtRest = useDiary((state) => state.settings.encryptAtRest);
  useEffect(() => {
    if (!hydrated) return;
    setVaultEncryption(encryptAtRest);
    void useDiary.getState().migratePhotos();
    void useDiary.getState().migrateVoiceNotes();
  }, [hydrated, encryptAtRest]);
  const fontsReady = useFirstPaintFonts(hydrated);

  useEffect(() => {
    if (fontsReady && hydrated) SplashScreen.hideAsync();
  }, [fontsReady, hydrated]);

  if (!fontsReady || !hydrated) {
    // Branded loading state instead of a blank screen while fonts load and
    // the on-device diary hydrates. Colors mirror the static shell in
    // app/+html.tsx so the hand-off between the two is seamless.
    return <BrandedLoading label="Opening your diary…" full />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <BookThemeProvider>
        {/*
          On the web each route is its own download. Without a Suspense
          boundary the router paints a blank grey page while a route chunk
          loads (some took 5+ seconds and looked broken); with one, the
          reader sees the branded loading page instead.
        */}
        <Suspense fallback={<BrandedLoading label="Turning the page…" />}>
          <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
          </Stack>
        </Suspense>
        <SoundRoutes />
        <AmbienceSync />
        <LockOverlay />
        <WelcomeOverlay />
        <WidgetSync />
      </BookThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function BrandedLoading({ label, full = false }: { label: string; full?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#FFF1F4', padding: 24 }}>
      {full ? <Text style={{ fontSize: 36, fontWeight: '700', color: '#43303B' }}>Diary</Text> : null}
      <ActivityIndicator color="#C2557A" />
      <Text style={{ fontSize: 15, color: '#96707F' }}>{label}</Text>
    </View>
  );
}
