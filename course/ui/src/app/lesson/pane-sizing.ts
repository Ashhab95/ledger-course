/**
 * Sizing rules for the two resizable parts of the lesson page: the Build sheet over the IDE (height) and the divider
 * between the lesson and the IDE (lesson width in percent). Pure functions, so they are unit-tested without a browser.
 */

/** The sheet is never shorter than this while open… */
export const SHEET_MIN = 160;
/** …and always leaves this much of the pane's top visible. */
export const SHEET_TOP_GAP = 8;
/** Releasing the handle with the pointer this close to the pane's bottom closes the sheet. */
export const SHEET_CLOSE_BELOW = 96;
/** Releasing within this distance of the tallest height counts as "full". */
export const SHEET_FULL_SNAP = 6;

export const SPLIT_MIN_LEFT = 480;
export const SPLIT_MIN_RIGHT = 380;
export const SPLIT_DEFAULT = 50;

/** Tallest sheet a pane of `paneH` px allows (never below the minimum, so a very short pane still shows a usable sheet). */
export function sheetMax(paneH: number): number {
  return Math.max(SHEET_MIN, Math.floor(paneH - SHEET_TOP_GAP));
}

/** The height the sheet has when the learner never resized it: about a third of the pane, at most 340px. */
export function sheetDefault(paneH: number): number {
  return clampSheet(Math.min(paneH * 0.36, 340), paneH);
}

export function clampSheet(h: number, paneH: number): number {
  return Math.round(Math.min(sheetMax(paneH), Math.max(SHEET_MIN, h)));
}

/** Height to show: full, the remembered height, or the default — always clamped to the pane as it is NOW (window resizes). */
export function sheetHeight(opts: { paneH: number; remembered: number; full: boolean; dragH?: number }): number {
  const { paneH, remembered, full, dragH } = opts;
  if (dragH !== undefined) return clampSheet(dragH, paneH);
  if (full) return sheetMax(paneH);
  return remembered > 0 ? clampSheet(remembered, paneH) : sheetDefault(paneH);
}

/**
 * Height the sheet should have while the handle is dragged: its top edge follows the pointer 1:1.
 * `grabOffset` is how far below the sheet's top edge the pointer was when the drag started.
 */
export function sheetFromPointer(paneBottom: number, pointerY: number, grabOffset: number): number {
  return paneBottom - pointerY + grabOffset;
}

export type SheetRelease = { action: 'close' } | { action: 'full' } | { action: 'keep'; height: number };

/** What a release at the raw (unclamped) height `rawH` means. */
export function sheetRelease(rawH: number, paneH: number): SheetRelease {
  if (rawH < SHEET_CLOSE_BELOW) return { action: 'close' };
  const h = clampSheet(rawH, paneH);
  if (h >= sheetMax(paneH) - SHEET_FULL_SNAP) return { action: 'full' };
  return { action: 'keep', height: h };
}

/** Keyboard on the sheet handle: arrows resize in steps (Shift = larger), Home = smallest, End = full. */
export function sheetKey(key: string, shift: boolean, current: number, paneH: number): SheetRelease | undefined {
  const step = shift ? 96 : 24;
  if (key === 'ArrowUp') return sheetRelease(Math.max(SHEET_CLOSE_BELOW, current + step), paneH);
  if (key === 'ArrowDown') return { action: 'keep', height: clampSheet(current - step, paneH) };
  if (key === 'Home') return { action: 'keep', height: SHEET_MIN };
  if (key === 'End') return { action: 'full' };
  return undefined;
}

/** Allowed range of the divider, in percent of a split `width` px wide: both sides keep their minimum widths. */
export function splitRange(width: number): { min: number; max: number } {
  if (!(width > 0)) return { min: 25, max: 75 };
  const min = Math.max(25, (SPLIT_MIN_LEFT / width) * 100);
  const max = Math.min(75, 100 - (SPLIT_MIN_RIGHT / width) * 100);
  return max < min ? { min, max: min } : { min, max };
}

export function clampSplit(pct: number, width: number): number {
  const { min, max } = splitRange(width);
  return Math.round(Math.min(max, Math.max(min, pct)) * 10) / 10;
}

/** Divider position for a pointer at `pointerX`, keeping the offset inside the handle where it was grabbed. */
export function splitFromPointer(pointerX: number, left: number, width: number, grabOffset = 0): number {
  return clampSplit(((pointerX - grabOffset - left) / width) * 100, width);
}

export function splitKey(key: string, shift: boolean, current: number, width: number): number | undefined {
  const step = shift ? 10 : 2;
  const { min, max } = splitRange(width);
  if (key === 'ArrowLeft') return clampSplit(current - step, width);
  if (key === 'ArrowRight') return clampSplit(current + step, width);
  if (key === 'Home') return Math.round(min * 10) / 10;
  if (key === 'End') return Math.round(max * 10) / 10;
  return undefined;
}

/**
 * One drag of a handle with pointer capture. All four end events finish the drag (a lost capture or a cancelled pointer
 * must never leave it stuck), moves are coalesced to one update per animation frame, and the listeners live on the
 * captured element, so they keep receiving the pointer while it is over an iframe or outside the window.
 */
export function trackDrag(el: HTMLElement, ev: PointerEvent, on: { move: (e: PointerEvent) => void; end: (e: PointerEvent | undefined, cancelled: boolean) => void }): () => void {
  let raf = 0;
  let last: PointerEvent | undefined;
  let done = false;
  try { el.setPointerCapture(ev.pointerId); } catch { /* a synthetic event without an active pointer */ }
  const flush = () => { raf = 0; if (last && !done) on.move(last); };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== ev.pointerId) return;
    // a move with no button down means the release was missed (it happened where no event could reach us): end here
    if (e.pointerType === 'mouse' && e.buttons === 0) { finish(e, false); return; }
    last = e;
    if (!raf) raf = requestAnimationFrame(flush);
  };
  const finish = (e: PointerEvent | undefined, cancelled: boolean) => {
    if (done) return;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (last && !cancelled) on.move(e && e.type === 'pointerup' ? e : last); // the final position is never dropped
    done = true;
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', cancel);
    el.removeEventListener('lostpointercapture', lost);
    try { if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId); } catch { /* ignore */ }
    on.end(e, cancelled);
  };
  const up = (e: PointerEvent) => { if (e.pointerId === ev.pointerId) finish(e, false); };
  const cancel = (e: PointerEvent) => { if (e.pointerId === ev.pointerId) finish(e, true); };
  const lost = (e: PointerEvent) => { if (e.pointerId === ev.pointerId) finish(last, false); };
  // NOT ended on window blur: code-server takes keyboard focus when it boots, which blurs the window mid-drag
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('lostpointercapture', lost);
  return () => finish(last, true);
}
