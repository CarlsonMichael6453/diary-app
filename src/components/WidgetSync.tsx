import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { todayKey } from '../logic/dates';
import { mergeCheckIns, pagesForCheckIns, parseCheckIns } from '../logic/widgetCheckIns';
import { buildWidgetSnapshot, type WidgetPhoto } from '../logic/widgetSnapshot';
import { resolvePhotoUri } from '../services/photoStorage';
import { setWidgetPhotos, setWidgetSnapshot, takePendingMoods, widgetsAvailable } from '../services/widgetBridge';
import { useDiary, useHydrated } from '../store/useDiary';

/**
 * Keeps the iPhone widgets in step with the diary, and brings in moods that were
 * tapped on the Mood check-in widget while the app was closed.
 */
export function WidgetSync() {
  const hydrated = useHydrated();

  useEffect(() => {
    if (!hydrated || Platform.OS !== 'ios' || !widgetsAvailable()) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastSnapshot = '';
    let lastPhotos = '';

    const push = () => {
      timer = null;
      const { entries, settings } = useDiary.getState();
      const { snapshot, photos } = buildWidgetSnapshot({ entries, settings, today: todayKey() });
      const json = JSON.stringify(snapshot);
      if (json !== lastSnapshot) {
        lastSnapshot = json;
        setWidgetSnapshot(json);
      }
      const photoKey = JSON.stringify(photos);
      if (photoKey !== lastPhotos) {
        lastPhotos = photoKey;
        void copyPhotos(photos);
      }
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(push, 700);
    };

    const takeMoods = () => {
      const checkIns = parseCheckIns(takePendingMoods());
      if (!checkIns.length) return;
      const state = useDiary.getState();
      for (const page of pagesForCheckIns(state.entries, checkIns, Date.now())) state.upsertEntry(page);
      state.patchSettings({ checkInMoods: mergeCheckIns(state.settings.checkInMoods, checkIns, todayKey()) });
    };

    takeMoods();
    push();
    const unsubscribe = useDiary.subscribe((state, previous) => {
      if (state.entries !== previous.entries || state.settings !== previous.settings) schedule();
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        takeMoods();
        push();
      }
    });
    return () => {
      unsubscribe();
      appState.remove();
      if (timer) clearTimeout(timer);
    };
  }, [hydrated]);

  return null;
}

async function copyPhotos(photos: WidgetPhoto[]): Promise<void> {
  const resolved: WidgetPhoto[] = [];
  for (const photo of photos) {
    const uri = await resolvePhotoUri(photo.uri);
    if (uri) resolved.push({ date: photo.date, uri });
  }
  await setWidgetPhotos(resolved);
}
