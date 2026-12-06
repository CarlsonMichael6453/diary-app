import { Platform } from 'react-native';

import { entriesToHtml, type BackupEntry } from '../logic/backup';
import { bytesToBinaryString, isZipName } from '../logic/backupFiles';
import { base64ToBytes } from '../logic/photoRefs';

export async function saveTextFile(filename: string, contents: string, mime = 'application/json'): Promise<string> {
  if (Platform.OS === 'web') {
    const blob = new Blob([contents], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    // Safari and Firefox are steadier when the link is in the page, and Safari
    // can drop a download whose blob URL is revoked straight after the click.
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return `Downloaded ${filename}.`;
  }
  const FileSystem = await import('expo-file-system/legacy');
  const Sharing = await import('expo-sharing');
  const path = `${FileSystem.cacheDirectory ?? ''}${filename}`;
  await FileSystem.writeAsStringAsync(path, contents);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(path, { mimeType: mime, dialogTitle: filename });
    return 'Share sheet opened. You can save it to iCloud Drive, Google Drive, or Files.';
  }
  return `Saved a copy at ${path}.`;
}

/** Opens a file chooser and returns the file as text. A zip comes back one character per byte. */
export async function pickTextFile(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,.csv,.txt,.zip,application/json,text/plain,text/csv,application/zip';
      input.style.display = 'none';
      // iOS Safari can let go of a file input that is not in the page before
      // it reports the choice, so it waits in the page until it is used.
      document.body.appendChild(input);
      let settled = false;
      const finish = (value: string | null) => {
        if (settled) return;
        settled = true;
        input.remove();
        resolve(value);
      };
      input.addEventListener('cancel', () => finish(null));
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          finish(null);
          return;
        }
        const read = isZipName(file.name)
          ? file.arrayBuffer().then((buffer) => bytesToBinaryString(new Uint8Array(buffer)))
          : file.text();
        read.then(finish, () => finish(null));
      };
      input.click();
    });
  }
  const DocumentPicker = await import('expo-document-picker');
  const FileSystem = await import('expo-file-system/legacy');
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  if (isZipName(asset.name)) {
    const base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
    return bytesToBinaryString(base64ToBytes(base64));
  }
  return FileSystem.readAsStringAsync(asset.uri);
}

export async function exportPdf(bookTitle: string, entries: BackupEntry[]): Promise<string> {
  const html = entriesToHtml(bookTitle, entries);
  if (Platform.OS === 'web') {
    const Print = await import('expo-print');
    await Print.printAsync({ html });
    return 'The print dialog can save a PDF. Diary text is not uploaded.';
  }
  const Print = await import('expo-print');
  const Sharing = await import('expo-sharing');
  const file = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  return 'PDF is ready to save in Files, iCloud Drive, or Google Drive.';
}
