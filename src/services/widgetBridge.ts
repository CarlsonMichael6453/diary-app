import { requireOptionalNativeModule } from 'expo-modules-core';

import type { WidgetPhoto } from '../logic/widgetSnapshot';

/** The local module in modules/diary-widgets. It exists only in an iPhone build. */
type NativeDiaryWidgets = {
  isAvailable(): boolean;
  setSnapshot(json: string): void;
  takePendingMoods(): string;
  setPhotos(json: string): Promise<void>;
  setSnapshotWithRevision?(json: string): string;
  setPhotosWithRevision?(json: string, revision: string): Promise<boolean>;
};

const native = requireOptionalNativeModule<NativeDiaryWidgets>('DiaryWidgets');

/** True in an iPhone build with the widgets. False in Expo Go, on Android for now, and on the web. */
export function widgetsAvailable(): boolean {
  try {
    return Boolean(native?.isAvailable());
  } catch {
    return false;
  }
}

/** Returns a native revision only after the snapshot and privacy cleanup succeeded. */
export function setWidgetSnapshot(json: string): string | null {
  try {
    if (native?.setSnapshotWithRevision && native.setPhotosWithRevision) {
      return native.setSnapshotWithRevision(json);
    }
    // A newer JS bundle on an older binary must not start unsafe photo writes.
    // Keep the original method signatures for this upgrade path and hide private
    // content until the updated native module is installed.
    if (native) {
      const hidden = JSON.parse(json);
      hidden.showWords = false;
      for (const day of Object.values(hidden.days ?? {}) as Array<{ onThisDay?: { words: string | null; hasPhoto: boolean } }>) {
        if (day.onThisDay) {
          day.onThisDay.words = null;
          day.onThisDay.hasPhoto = false;
        }
      }
      native.setSnapshot(JSON.stringify(hidden));
      void native.setPhotos('[]').catch(() => {});
    }
  } catch {
    // Widgets are extra. The diary works the same without them.
  }
  return null;
}

/** Moods tapped on the Mood check-in widget since the app last looked, as JSON. Reading them clears them. */
export function takePendingMoods(): string {
  try {
    return native?.takePendingMoods() ?? '[]';
  } catch {
    return '[]';
  }
}

export async function setWidgetPhotos(photos: WidgetPhoto[], revision: string): Promise<boolean> {
  // Do not swallow errors: the coordinator must retry a failed cleanup or copy.
  if (!native?.setPhotosWithRevision) return false;
  return native.setPhotosWithRevision(JSON.stringify(photos), revision);
}
