/** Whether the diary page may scroll.

  The drawing toolbar's Scroll option (drawScroll) must win even when a
  writing box, photo, or other page section would normally hold the page.
  Drawing with Scroll off stays locked so a stroke does not drag the page.
  Outside drawing, a section hold still pauses scroll the way it always has.
*/
export function pageScrollAllowed(opts: { drawingMode: boolean; drawScroll: boolean; held: boolean }): boolean {
  if (opts.drawScroll) return true;
  if (opts.drawingMode) return false;
  return !opts.held;
}
