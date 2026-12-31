import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { getBuddy } from '@/src/buddies/catalog';
import { AmbienceSettings } from '@/src/components/AmbienceSettings';
import { WritingMusicSettings } from '@/src/components/WritingMusicSettings';
import { FontFields } from '@/src/components/FontFields';
import { LibraryPanel } from '@/src/components/LibraryPanel';
import { SeasonSettings } from '@/src/components/SeasonSettings';
import { PasscodePad } from '@/src/components/LockScreen';
import { Screen } from '@/src/components/Screen';
import { Button, Confirm, FieldLabel, ToggleRow } from '@/src/components/ui';
import { syncReminder } from '@/src/services/notifications';
import { biometricAvailable } from '@/src/services/biometrics';
import { describeWait } from '@/src/logic/lockout';
import { clearPasscode, hasPasscode, savePasscode, verifyPasscode } from '@/src/services/secure';
import { useDiary } from '@/src/store/useDiary';
import { useTheme } from '@/src/theme/BookTheme';
import { pickSaying } from '@/src/logic/sayings';
import { THEMES, type ThemeId } from '@/src/theme/themes';
import { PURCHASES_ENABLED, showPlusItems } from '@/src/logic/plus';

const HOURS = [8, 12, 18, 20, 21, 22];

export default function SettingsScreen() {
  const theme = useTheme();
  const settings = useDiary((state) => state.settings);
  const wallet = useDiary((state) => state.wallet);
  const patchSettings = useDiary((state) => state.patchSettings);
  const removeSamples = useDiary((state) => state.removeSamples);
  const resetBook = useDiary((state) => state.resetBook);
  const importSnapshot = useDiary((state) => state.importSnapshot);
  const [notice, setNotice] = useState('');
  const [bio, setBio] = useState(false);
  const [pinMode, setPinMode] = useState<'off' | 'create' | 'confirm' | 'unlock-off' | 'change'>('off');
  const [firstPin, setFirstPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [backupText, setBackupText] = useState('');
  const [confirm, setConfirm] = useState<'samples' | 'erase' | null>(null);

  useEffect(() => {
    biometricAvailable().then(setBio);
  }, []);

  async function remind(enabled: boolean, hour: number) {
    const buddy = getBuddy(settings.buddyId);
    const saying = pickSaying(settings.lastSayingId, settings.buddyId);
    patchSettings({ reminderEnabled: enabled, reminderHour: hour, reminderMinute: enabled ? settings.reminderMinute : settings.reminderMinute, lastSayingId: saying.id });
    const message = await syncReminder(
      enabled,
      hour,
      enabled && hour === settings.reminderHour ? settings.reminderMinute : 0,
      settings.palNotifications && buddy ? { name: buddy.name, emoji: '📔', saying: saying.text } : undefined,
      { start: settings.quietStart, end: settings.quietEnd },
    );
    setNotice(message);
  }

  return (
    <Screen nav={false}>
      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 36 }}>Settings</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 12 }}>The book’s style, your pal, and the lock.</Text>

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26 }}>Writing</Text>
      <View style={{ gap: 8, marginTop: 8 }}>
        <ToggleRow
          label="Deep writing mode"
          hint="Hides the buttons, toolbars, and pal so a page is only for writing. Typing and page turns stay available."
          value={Boolean(settings.deepWriting)}
          onChange={(deepWriting) => patchSettings({ deepWriting })}
        />
        <ToggleRow
          label="Writing prompts"
          hint="Show a question at the top of each page to help you start writing."
          value={settings.writingPrompts !== false}
          onChange={(writingPrompts) => patchSettings({ writingPrompts })}
        />
      </View>

      <FieldLabel>Book title</FieldLabel>
      <TextInput value={settings.bookTitle} onChangeText={(bookTitle) => patchSettings({ bookTitle })} style={input(theme)} />
      <FieldLabel>Your name</FieldLabel>
      <TextInput value={settings.ownerName} onChangeText={(ownerName) => patchSettings({ ownerName })} style={input(theme)} />

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Book style</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 8 }}>This changes the whole book and its cover. A single page can still wear something else.{PURCHASES_ENABLED ? ' Animated styles are Diary Plus.' : ''}</Text>
      <Button label="Design your own colors" onPress={() => router.push('/color-designer' as Href)} />
      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Default font</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 8 }}>This book’s writing font and ink. A page can still choose its own.</Text>
      <FontFields
        fontId={settings.fontId}
        inkColor={settings.inkColor}
        onFont={(fontId) => patchSettings({ fontId, books: settings.books.map((book) => book.id === settings.activeBookId ? { ...book, fontId } : book) })}
        onInk={(inkColor) => patchSettings({ inkColor, books: settings.books.map((book) => book.id === settings.activeBookId ? { ...book, inkColor } : book) })}
      />
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginTop: 6, marginBottom: 8 }}>{PURCHASES_ENABLED ? 'Free patterns, or Diary Plus for motion and metallic shine.' : 'Choose a style for this book.'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {THEMES.filter((item) => !item.premium || showPlusItems(wallet) || item.id === settings.themeId).map((item) => {
          const selected = settings.themeId === item.id;
          const locked = Boolean(item.premium) && !wallet.premium;
          return (
            <Pressable
              key={item.id}
              accessibilityLabel={`${item.name} book style`}
              onPress={() => {
                if (locked) {
                  router.push('/paywall' as Href);
                  return;
                }
                patchSettings({
                  themeId: item.id as ThemeId,
                  books: settings.books.map((book) => (book.id === settings.activeBookId ? { ...book, themeId: item.id as ThemeId } : book)),
                });
              }}
              style={{
                width: '47%',
                backgroundColor: item.colors.paper,
                borderRadius: 16,
                padding: 12,
                borderWidth: selected ? 3 : 1,
                borderColor: selected ? item.colors.accent : item.colors.paperEdge,
                opacity: locked ? 0.72 : 1,
              }}
            >
              <Text style={{ fontSize: 20 }}>{item.emoji}</Text>
              <Text style={{ color: item.colors.paperInk, fontFamily: item.display, fontSize: 18 }}>{item.name}</Text>
              <Text style={{ color: item.colors.paperSoft, fontFamily: item.body, fontSize: 12 }}>{item.tagline}</Text>
              {item.premium && (PURCHASES_ENABLED || (item.motion && item.motion !== 'none')) ? <Text style={{ color: item.colors.accent, fontFamily: item.body, fontSize: 12, marginTop: 4 }}>{item.motion && item.motion !== 'none' ? (PURCHASES_ENABLED ? 'Animated · Plus' : 'Animated') : 'Plus'}</Text> : null}
            </Pressable>
          );
        })}
      </View>

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Your pal</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 8 }}>
        {settings.buddyId === 'none' ? 'No pal on the page.' : `${getBuddy(settings.buddyId)?.name ?? 'Pal'} is sitting in the margin.`}
      </Text>
      <Button label="Choose a pal and wardrobe" onPress={() => router.push('/buddies' as Href)} />
      <Button label="Visit their room" tone="ghost" onPress={() => router.push('/room' as Href)} />

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Daily reminder</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body }}>
        {Platform.OS === 'web' ? 'On the web this is an in-app nudge. On a phone it is a local notification.' : 'A local notification on this phone. Nothing leaves the device.'}
      </Text>
      <View style={{ marginTop: 8 }}>
        <ToggleRow label="Daily nudge" value={Boolean(settings.reminderEnabled)} onChange={(enabled) => remind(enabled, settings.reminderHour)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {HOURS.map((hour) => (
          <Pressable key={hour} onPress={() => remind(true, hour)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: settings.reminderHour === hour ? theme.colors.accent : theme.colors.chip }}>
            <Text style={{ color: settings.reminderHour === hour ? theme.colors.onAccent : theme.colors.chipInk, fontFamily: theme.body }}>{hour % 12 || 12}{hour < 12 ? 'am' : 'pm'}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Sound</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 8 }}>
        Pal squeaks and page turns stay on this device. The phone’s silent switch is respected.
      </Text>
      <View style={{ gap: 8 }}>
        <ToggleRow label="Sound" value={Boolean(settings.soundEnabled)} onChange={(soundEnabled) => patchSettings({ soundEnabled })} />
        <ToggleRow label="Pal sounds" value={Boolean(settings.buddySounds)} onChange={(buddySounds) => patchSettings({ buddySounds })} />
        <ToggleRow label="Page-turn sounds" value={Boolean(settings.pageSounds)} onChange={(pageSounds) => patchSettings({ pageSounds })} />
        <ToggleRow label="Book opening music" value={settings.bookOpenMusic !== false} onChange={(bookOpenMusic) => patchSettings({ bookOpenMusic })} />
        <FieldLabel>Volume</FieldLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[
            { value: 0, label: 'Off' },
            { value: 0.35, label: 'Soft' },
            { value: 0.7, label: 'Medium' },
            { value: 1, label: 'Full' },
          ].map((step) => {
            const selected = settings.soundVolume === step.value;
            return (
              <Pressable key={step.label} onPress={() => patchSettings({ soundVolume: step.value })} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: selected ? theme.colors.accent : theme.colors.chip }}>
                <Text style={{ color: selected ? theme.colors.onAccent : theme.colors.chipInk, fontFamily: theme.body }}>{step.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <AmbienceSettings />
      <WritingMusicSettings />

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Lock</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 8 }}>Your diary is stored privately on this device. A four-digit passcode. Face ID and fingerprint work in the phone app. On the web, the cover opens with the passcode, or with a tap if you have not set one.</Text>
      <View style={{ gap: 8, marginBottom: 8 }}>
        <ToggleRow
          label="Lock when the diary opens"
          hint={settings.lockOnOpen ? 'On: the book stays shut until you open it — with your passcode, if you set one.' : 'Off: the cover shows for a moment, then opens on its own.'}
          value={Boolean(settings.lockOnOpen)}
          onChange={(lockOnOpen) => patchSettings({ lockOnOpen })}
        />
        <ToggleRow label="Shake or wiggle to open" value={Boolean(settings.shakeToOpen)} onChange={(shakeToOpen) => patchSettings({ shakeToOpen })} />
      </View>
      <View style={{ gap: 8 }}>
        <Button
          label={settings.lockEnabled ? 'Change passcode' : 'Set a passcode'}
          onPress={() => {
            setPinError('');
            setPinMode(settings.lockEnabled ? 'change' : 'create');
          }}
        />
        {settings.lockEnabled ? <Button label="Remove passcode" tone="ghost" onPress={() => setPinMode('unlock-off')} /> : null}
        {bio ? (
          <ToggleRow label="Face ID / fingerprint" value={Boolean(settings.biometricsEnabled)} onChange={(biometricsEnabled) => patchSettings({ biometricsEnabled })} />
        ) : (
          <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body }}>Face ID and fingerprint appear on a phone with biometrics enrolled.</Text>
        )}
      </View>

      {Platform.OS === 'ios' ? (
        <>
          <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Widgets</Text>
          <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 8 }}>On this day shows only the date and mood until this is on. Lock Screen widgets never show words.</Text>
          <ToggleRow label="Show page words and photos" value={Boolean(settings.widgetShowWords)} onChange={(widgetShowWords) => patchSettings({ widgetShowWords })} />
        </>
      ) : null}

      {PURCHASES_ENABLED ? (
        <>
          <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Diary Plus</Text>
          <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body }}>{wallet.premium ? 'Unlocked on this device (test purchase).' : 'Premium packs, Ember, Lumi, and the animated book styles are locked. Purchases here are mock only.'}</Text>
          <View style={{ marginTop: 8 }}>
            <Button label={wallet.premium ? 'See Diary Plus' : 'Open the paywall'} onPress={() => router.push('/paywall' as Href)} />
          </View>
        </>
      ) : null}

      <SeasonSettings />

      <LibraryPanel />

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>On this device</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 8 }}>Pages stay in local storage. Save and restore backup files in Backup above. A backup file is the seam for a future sync.</Text>
      <View style={{ gap: 8 }}>
        <FieldLabel>Or paste backup JSON</FieldLabel>
        <TextInput value={backupText} onChangeText={setBackupText} multiline placeholder="Paste a backup here" placeholderTextColor={theme.colors.inkSoft} style={[input(theme), { minHeight: 80 }]} />
        <Button
          label="Restore pasted backup"
          tone="ghost"
          onPress={() => {
            try {
              setNotice(importSnapshot(JSON.parse(backupText)).message ?? '');
            } catch {
              setNotice('That text was not valid JSON.');
            }
          }}
        />
        <Button label="Remove sample pages" tone="ghost" onPress={() => setConfirm('samples')} />
        <Button label="Erase everything on this device" tone="danger" onPress={() => setConfirm('erase')} />
      </View>
      {notice ? <Text style={{ color: theme.colors.ink, fontFamily: theme.body, marginTop: 12 }}>{notice}</Text> : null}

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 18 }}>Feedback</Text>
      <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body, marginBottom: 8 }}>A rating and a note. Your diary entries are never included.</Text>
      <Button label="Send feedback" tone="ghost" onPress={() => router.push('/feedback' as Href)} />

      {pinMode !== 'off' ? (
        // A Modal, not an absolutely-positioned view: inside the scrolling
        // page an absolute sheet anchors to the whole scroll height, so its
        // keypad landed off-screen whenever Settings was scrolled down.
        <Modal visible transparent={false} animationType="fade" onRequestClose={() => setPinMode('off')}>
        <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: 20, justifyContent: 'center' }}>
          <PasscodePad
            title={pinMode === 'confirm' ? 'Repeat it' : pinMode === 'unlock-off' || pinMode === 'change' ? 'Current passcode' : 'Choose a passcode'}
            subtitle="Four digits. They stay on this device."
            errorMessage={pinError}
            onComplete={async (pin) => {
              if (pinMode === 'create') {
                setFirstPin(pin);
                setPinError('');
                setPinMode('confirm');
                return;
              }
              if (pinMode === 'confirm') {
                if (pin !== firstPin) {
                  setPinError('Those did not match. Start again.');
                  setPinMode('create');
                  return;
                }
                await savePasscode(pin);
                // Saving a passcode turns lock-on-open on too — otherwise the
                // notice below would promise a lock that never happens.
                patchSettings({ lockEnabled: true, lockOnOpen: true });
                setPinMode('off');
                setNotice('Passcode saved. The book locks the next time it opens.');
                return;
              }
              const result = await verifyPasscode(pin);
              if (!result.ok && result.lockedMs > 0) {
                setPinError(`Too many tries. Wait ${describeWait(result.lockedMs)}.`);
                return;
              }
              if (!result.ok && !(await hasPasscode())) {
                setPinError('No passcode is stored yet.');
                return;
              }
              if (!result.ok) {
                setPinError('That is not the current passcode.');
                return;
              }
              if (pinMode === 'unlock-off') {
                await clearPasscode();
                patchSettings({ lockEnabled: false, biometricsEnabled: false });
                setPinMode('off');
                setNotice('The lock is off.');
                return;
              }
              setPinError('');
              setPinMode('create');
            }}
          />
          <Button label="Cancel" tone="ghost" onPress={() => setPinMode('off')} />
        </View>
        </Modal>
      ) : null}

      {confirm ? (
        <Confirm
          title={confirm === 'erase' ? 'Erase everything?' : 'Remove sample pages?'}
          body={confirm === 'erase' ? 'Every book, page, and photo on this device is deleted, and coins and unlocked stickers go back to the starter book. Save a JSON backup first if you might want them back.' : 'The example pages will be deleted. Your own pages stay.'}
          confirmLabel={confirm === 'erase' ? 'Erase' : 'Remove'}
          danger={confirm === 'erase'}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm === 'erase') resetBook();
            else removeSamples();
            setConfirm(null);
          }}
        />
      ) : null}
    </Screen>
  );
}

function input(theme: ReturnType<typeof useTheme>) {
  return {
    backgroundColor: theme.colors.card,
    color: theme.colors.ink,
    fontFamily: theme.body,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  };
}
