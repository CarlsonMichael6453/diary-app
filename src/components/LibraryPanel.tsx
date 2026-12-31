import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { entriesToCsv, openSealedBackup, parseImport, sealBackup } from '../logic/backup';
import { backupSavedMessage, importedMessage, isSealedBackup } from '../logic/backupFiles';
import { backupIsDue } from '../logic/memories';
import { todayKey } from '../logic/dates';
import { setVaultEncryption } from '../services/vault';
import { exportPdf, pickTextFile, saveTextFile } from '../services/files';
import { packBackup } from '../services/photoStorage';
import { packVoiceNotes } from '../services/voiceStorage';
import { useDiary } from '../store/useDiary';
import { useTheme } from '../theme/BookTheme';
import { Button, FieldLabel, ToggleRow } from './ui';

export function LibraryPanel() {
  const theme = useTheme();
  const settings = useDiary((state) => state.settings);
  const entries = useDiary((state) => state.entries);
  const snapshot = useDiary((state) => state.snapshot);
  const importSnapshot = useDiary((state) => state.importSnapshot);
  const markBackup = useDiary((state) => state.markBackup);
  const patchSettings = useDiary((state) => state.patchSettings);
  const addBook = useDiary((state) => state.addBook);
  const setActiveBook = useDiary((state) => state.setActiveBook);
  const [passphrase, setPassphrase] = useState('');
  const [bookName, setBookName] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const due = backupIsDue(settings.lastBackupAt, todayKey(), settings.backupReminderDays);
  const mine = entries.filter((entry) => (entry.bookId ?? 'daily') === settings.activeBookId);

  async function downloadJson(encrypted: boolean) {
    if (encrypted && !passphrase) {
      setNotice('Add a passphrase to encrypt the file, or save it plain.');
      return;
    }
    if (saving) return;
    setSaving(true);
    setNotice('Packing your pages, photos and voice notes…');
    try {
      // Pages only point at their photos and voice notes, so those are copied into
      // the file here. Without this a restore on another phone has neither.
      const packed = await packBackup(snapshot());
      const voiced = await packVoiceNotes(packed.snapshot);
      const json = JSON.stringify(voiced.snapshot, null, 2);
      const body = encrypted ? sealBackup(json, passphrase) : json;
      const saved = await saveTextFile(encrypted ? 'diary-backup.enc.json' : 'diary-backup.json', body, 'application/json');
      markBackup(new Date().toISOString());
      setNotice(backupSavedMessage(saved, packed.photos, packed.missing, voiced.voices, voiced.missing));
    } catch {
      setNotice('The backup could not be saved. Nothing on this device changed.');
    } finally {
      setSaving(false);
    }
  }

  async function importFile() {
    const text = await pickTextFile();
    if (!text) return;
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    if (isSealedBackup(parsed)) {
      if (!passphrase) {
        setNotice('This backup is locked. Type its passphrase in the box above, then import it again.');
        return;
      }
      let opened: unknown;
      try {
        opened = JSON.parse(openSealedBackup(text, passphrase));
      } catch {
        setNotice('That passphrase does not open this backup.');
        return;
      }
      setNotice(importSnapshot(opened).message ?? '');
      return;
    }
    if (parsed) {
      // A Diary App backup restores everything. Other JSON, such as a Day One
      // export, is not one and falls through to the page importers below.
      const restored = importSnapshot(parsed);
      if (restored.ok) {
        setNotice(restored.message ?? '');
        return;
      }
    }
    let imported: ReturnType<typeof parseImport>;
    try {
      imported = parseImport(text);
    } catch {
      imported = { entries: [], source: 'unknown' };
    }
    if (imported.entries.length === 0) {
      setNotice('Nothing in that file could be read.');
      return;
    }
    const current = snapshot();
    const combined = [
      ...current.entries,
      ...imported.entries.map((entry, index) => ({
        id: `import-${Date.now()}-${index}`,
        date: entry.date,
        title: entry.title,
        body: entry.body,
        mood: (entry.mood as 'calm') || 'calm',
        photos: [],
        stickers: [],
        themeOverride: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        bookId: settings.activeBookId,
        tags: entry.tags ?? [],
      })),
    ];
    const result = importSnapshot({ ...current, version: 2, entries: combined });
    setNotice(result.ok ? importedMessage(imported.entries.length, imported.source) : result.message);
  }

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26 }}>Backup</Text>
      <Text style={{ color: theme.colors.ink, fontFamily: theme.body }}>
        {`Last backup: ${settings.lastBackupAt ? settings.lastBackupAt.slice(0, 16).replace('T', ' ') : 'never'}`}
      </Text>
      {due ? <Text style={{ color: theme.colors.inkSoft, fontFamily: theme.body }}>It has been a while. A backup file is the copy you can restore.</Text> : null}
      <FieldLabel>Optional passphrase. It locks a new backup and opens a locked one.</FieldLabel>
      <TextInput value={passphrase} onChangeText={setPassphrase} secureTextEntry placeholder="Leave blank for a plain backup" placeholderTextColor={theme.colors.inkSoft} style={{ backgroundColor: theme.colors.card, color: theme.colors.ink, borderRadius: 14, padding: 10, fontFamily: theme.body }} />
      <Button label={saving ? 'Saving the backup…' : 'Save JSON backup'} disabled={saving} onPress={() => downloadJson(Boolean(passphrase))} />
      <Button label="Save CSV" tone="ghost" onPress={() => saveTextFile('diary.csv', entriesToCsv(mine), 'text/csv').then((message) => { markBackup(new Date().toISOString()); setNotice(message); })} />
      <Button label="Save a readable PDF" tone="ghost" onPress={() => exportPdf(settings.bookTitle, mine).then(setNotice)} />
      <Button label="Import a backup or other diary" tone="ghost" onPress={() => { void importFile(); }} />
      <ToggleRow label="Encrypt entries on this device" value={Boolean(settings.encryptAtRest)} onChange={(encryptAtRest) => { setVaultEncryption(encryptAtRest); patchSettings({ encryptAtRest }); }} />
      <Button label="Privacy, in plain language" tone="ghost" onPress={() => router.push('/privacy' as Href)} />
      <Button label="Mood stats" tone="ghost" onPress={() => router.push('/stats' as Href)} />
      <Button label="Widget preview" tone="ghost" onPress={() => router.push('/widget-preview' as Href)} />

      <Text style={{ color: theme.colors.ink, fontFamily: theme.display, fontSize: 26, marginTop: 10 }}>Books</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {settings.books.map((book) => (
          <Button key={book.id} label={book.id === settings.activeBookId ? book.title : book.title} tone={book.id === settings.activeBookId ? 'primary' : 'ghost'} onPress={() => setActiveBook(book.id)} />
        ))}
      </View>
      <TextInput value={bookName} onChangeText={setBookName} placeholder="Travel, Secrets…" placeholderTextColor={theme.colors.inkSoft} style={{ backgroundColor: theme.colors.card, color: theme.colors.ink, borderRadius: 14, padding: 10, fontFamily: theme.body }} />
      <Button label="Add a book" tone="ghost" onPress={() => { if (bookName.trim()) { addBook(bookName.trim()); setBookName(''); } }} />
      <ToggleRow label="Show place label on new pages" value={Boolean(settings.locationOnEntry)} onChange={(locationOnEntry) => patchSettings({ locationOnEntry })} />
      <ToggleRow label="Show weather stickers on new pages" value={Boolean(settings.weatherOnEntry)} onChange={(weatherOnEntry) => patchSettings({ weatherOnEntry })} />
      <ToggleRow label="Compare with steps and sleep" value={Boolean(settings.healthCorrelation)} onChange={(healthCorrelation) => patchSettings({ healthCorrelation })} />
      <ToggleRow label="Pal reminders" value={Boolean(settings.palNotifications)} onChange={(palNotifications) => patchSettings({ palNotifications })} />
      {notice ? <Text style={{ color: theme.colors.ink, fontFamily: theme.body }}>{notice}</Text> : null}
    </View>
  );
}
