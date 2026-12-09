import { requireOptionalNativeModule } from 'expo-modules-core';

import type { WidgetPhoto } from '../logic/widgetSnapshot';

/** The local module in modules/diary-widgets. It exists only in an iPhone build. */
type NativeDiaryWidgets = {
  isAvailable(): boolean;
  setSnapshot(json: string): void;
  takePendingMoods(): string;
  setPhotos(json: string): Promise<void>;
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

export function setWidgetSnapshot(json: string): void {
  try {
    native?.setSnapshot(json);
  } catch {
    // Widgets are extra. The diary works the same without them.
  }
}

/** Moods tapped on the Mood check-in widget since the app last looked, as JSON. Reading them clears them. */
export function takePendingMoods(): string {
  try {
    return native?.takePendingMoods() ?? '[]';
  } catch {
    return '[]';
  }
}

export async function setWidgetPhotos(photos: WidgetPhoto[]): Promise<void> {
  try {
    await native?.setPhotos(JSON.stringify(photos));
  } catch {
    // A missing photo just shows the lock tile.
  }
}
