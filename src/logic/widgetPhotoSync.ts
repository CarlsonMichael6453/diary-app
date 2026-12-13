import type { WidgetPhoto } from './widgetSnapshot';

type Dependencies = {
  resolve: (uri: string) => Promise<string | null>;
  write: (photos: WidgetPhoto[], revision: string) => Promise<boolean>;
  allowed: () => boolean;
};

/** Cancels stale JS work. Native code checks the revision again at the file write. */
export function createWidgetPhotoSync(deps: Dependencies) {
  let generation = 0;

  function invalidate() {
    generation += 1;
  }

  async function sync(photos: readonly WidgetPhoto[], revision: string): Promise<boolean> {
    const current = ++generation;
    const valid = () => current === generation && deps.allowed();
    const resolved: WidgetPhoto[] = [];
    let complete = true;

    for (const photo of photos) {
      if (!valid()) return false;
      try {
        const uri = await deps.resolve(photo.uri);
        if (!valid()) return false;
        if (uri) resolved.push({ date: photo.date, uri });
        else complete = false;
      } catch {
        if (!valid()) return false;
        complete = false;
      }
    }

    // Empty writes are needed for cleanup even when sharing is off.
    if (current !== generation || (photos.length > 0 && !deps.allowed())) return false;
    const written = await deps.write(resolved, revision);
    return written && complete && current === generation;
  }

  return { sync, invalidate };
}
