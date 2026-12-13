import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { todayKey } from '../logic/dates';
import { mergeCheckIns, pagesForCheckIns, parseCheckIns } from '../logic/widgetCheckIns';
import { createWidgetPhotoSync } from '../logic/widgetPhotoSync';
import { buildWidgetSnapshot } from '../logic/widgetSnapshot';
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
    let revision: string | null = null;
    let disposed = false;
    const photoSync = createWidgetPhotoSync({
      resolve: resolvePhotoUri,
      write: setWidgetPhotos,
      allowed: () => !disposed && useDiary.getState().settings.widgetShowWords === true,
    });

    const push = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      const { entries, settings } = useDiary.getState();
      const { snapshot, photos } = buildWidgetSnapshot({ entries, settings, today: todayKey() });
      const json = JSON.stringify(snapshot);
      const photoKey = JSON.stringify(photos);
      if (json === lastSnapshot && photoKey === lastPhotos) return;
      photoSync.invalidate();
      // The native call revokes previous requests and purges old thumbnails
      // before returning. A failed call never authorizes a new photo request.
      const nextRevision = setWidgetSnapshot(json);
      if (!nextRevision) {
        // Native publication may already have saved denial before cleanup
        // failed. Never deduplicate against a snapshot native no longer has.
        revision = null;
        lastSnapshot = '';
        lastPhotos = '';
        return;
      }
      revision = nextRevision;
      lastSnapshot = json;
      lastPhotos = photoKey;
      const retry = () => {
        if (!disposed && revision === nextRevision) lastPhotos = '';
      };
      void photoSync.sync(photos, nextRevision).then((complete) => {
        if (!complete) retry();
      }).catch(retry);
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
      if ((state.settings.widgetShowWords === true) !== (previous.settings.widgetShowWords === true)) {
        photoSync.invalidate();
        push(); // Permission changes must not wait for the ordinary edit debounce.
      } else if (state.entries !== previous.entries) {
        const { photos } = buildWidgetSnapshot({ entries: state.entries, settings: state.settings, today: todayKey() });
        if (JSON.stringify(photos) !== lastPhotos) {
          photoSync.invalidate();
          push(); // A removed or replaced photo invalidates an in-flight copy.
        } else schedule();
      } else if (state.settings !== previous.settings) schedule();
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        takeMoods();
        // Retry privacy cleanup after suspension or a transient filesystem error.
        if (useDiary.getState().settings.widgetShowWords !== true) lastPhotos = '';
        push();
      }
    });
    return () => {
      disposed = true;
      photoSync.invalidate();
      unsubscribe();
      appState.remove();
      if (timer) clearTimeout(timer);
    };
  }, [hydrated]);

  return null;
}
