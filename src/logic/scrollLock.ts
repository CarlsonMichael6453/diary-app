/** Stroke-scoped page scroll lock for the drawing surface (web).

  While a pencil stroke is in progress the page must not move: a vertical
  finger drag should draw, not scroll. The drawing surface locks every
  scrollable ancestor plus the document itself for the duration of the
  stroke, then restores each element's exact prior style values.

  Kept as pure helpers over a minimal style shape so the save/restore
  behaviour is unit-testable without a DOM.
*/

export interface LockableStyle {
  overflow: string;
  overflowY: string;
  touchAction: string;
  overscrollBehavior: string;
}

export interface SavedStyle {
  overflow: string;
  overflowY: string;
  touchAction: string;
  overscrollBehavior: string;
}

/** Remember an element's current scroll-related styles before locking it. */
export function snapshotStyle(style: LockableStyle): SavedStyle {
  return {
    overflow: style.overflow,
    overflowY: style.overflowY,
    touchAction: style.touchAction,
    overscrollBehavior: style.overscrollBehavior,
  };
}

/** Lock one element: no overflow scrolling, no browser gesture takeover. Returns the saved prior values. */
export function applyScrollLock(style: LockableStyle): SavedStyle {
  const saved = snapshotStyle(style);
  style.overflow = 'hidden';
  style.overflowY = 'hidden';
  style.touchAction = 'none';
  style.overscrollBehavior = 'none';
  return saved;
}

/** Put back exactly what applyScrollLock found, including empty strings. */
export function restoreScrollLock(style: LockableStyle, saved: SavedStyle): void {
  style.overflow = saved.overflow;
  style.overflowY = saved.overflowY;
  style.touchAction = saved.touchAction;
  style.overscrollBehavior = saved.overscrollBehavior;
}

/** Whether a box can actually scroll vertically, given its computed overflow. */
export function isScrollableBox(box: { scrollHeight: number; clientHeight: number; overflowY: string }): boolean {
  if (box.scrollHeight <= box.clientHeight) return false;
  return box.overflowY === 'auto' || box.overflowY === 'scroll' || box.overflowY === 'overlay';
}
