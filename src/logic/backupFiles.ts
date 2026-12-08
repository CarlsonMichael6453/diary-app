/**
 * A file's bytes as a string with one character per byte (Latin-1). The Day
 * One zip reader takes a zip this way. Reading a zip as text instead turns
 * every byte above 0x7F into U+FFFD, and the archive no longer opens.
 */
export function bytesToBinaryString(bytes: Uint8Array): string {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return out;
}

/** True for a picked file that has to be read as bytes rather than as text. */
export function isZipName(name: string | null | undefined): boolean {
  return /\.zip$/i.test(name ?? '');
}

/** True when parsed JSON is a passphrase-sealed Diary App backup. */
export function isSealedBackup(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && (value as { encrypted?: unknown }).encrypted === true);
}

const SOURCE_NAMES: Record<string, string> = {
  'day-one': 'Day One',
  daylio: 'Daylio',
  text: 'a text file',
  json: 'a JSON file',
  zip: 'a zip file',
};

/** The notice after other diaries' pages are added to this book. */
export function importedMessage(count: number, source: string): string {
  return `Added ${count} ${count === 1 ? 'page' : 'pages'} from ${SOURCE_NAMES[source] ?? 'that file'}.`;
}

/** The notice after a backup file is saved, including photos that could not be read. */
export function backupSavedMessage(saved: string, photos: number, missing: number, voices = 0, voicesMissing = 0): string {
  const carried = photos > 0 ? ` ${photos} ${photos === 1 ? 'photo is' : 'photos are'} inside it.` : '';
  const lost = missing > 0 ? ` ${missing} ${missing === 1 ? 'photo' : 'photos'} could not be read on this device and stayed out.` : '';
  const spoken = voices > 0 ? ` ${voices} ${voices === 1 ? 'voice note is' : 'voice notes are'} inside it.` : '';
  const silent = voicesMissing > 0 ? ` ${voicesMissing} ${voicesMissing === 1 ? 'voice note' : 'voice notes'} could not be read on this device and stayed out.` : '';
  return `${saved}${carried}${lost}${spoken}${silent}`;
}
