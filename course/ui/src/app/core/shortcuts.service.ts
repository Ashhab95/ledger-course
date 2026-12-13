import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

export type ShortcutAction = 'highlight' | 'check' | 'next' | 'prev' | 'hint' | 'help' | 'toggle-drawer' | 'toggle-sidebar' | 'escape';

export interface ShortcutDef { action: ShortcutAction; keys: string[]; label: string }

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = IS_MAC ? '⌘' : 'Ctrl';

export const SHORTCUTS: ShortcutDef[] = [
  { action: 'check', keys: [MOD, 'Enter'], label: 'Check my work' },
  { action: 'next', keys: [MOD, 'Shift', '→'], label: 'Next lesson' },
  { action: 'prev', keys: [MOD, 'Shift', '←'], label: 'Previous lesson' },
  { action: 'hint', keys: [MOD, 'Shift', 'H'], label: 'Reveal the next hint' },
  { action: 'highlight', keys: ['⌥', 'H'], label: 'Highlight the selection (last colour)' },
  { action: 'toggle-drawer', keys: [MOD, 'Shift', 'B'], label: 'Toggle the build drawer' },
  { action: 'toggle-sidebar', keys: [MOD, 'Shift', 'S'], label: 'Toggle the curriculum sidebar' },
  { action: 'help', keys: ['?'], label: 'Show this list' },
];

/** Global keyboard shortcuts. Components subscribe to `actions$`; the shell owns the single keydown listener. */
@Injectable({ providedIn: 'root' })
export class ShortcutsService {
  readonly actions$ = new Subject<ShortcutAction>();
  readonly helpOpen = signal(false);

  /** Returns the matched action for a keydown event, or undefined. */
  match(ev: KeyboardEvent): ShortcutAction | undefined {
    const target = ev.target as HTMLElement | null;
    const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    const mod = IS_MAC ? ev.metaKey : ev.ctrlKey;
    if (ev.key === 'Escape') return 'escape';
    if (!typing && ev.altKey && !mod && !ev.shiftKey && ev.code === 'KeyH') return 'highlight';
    if (mod && !ev.shiftKey && !ev.altKey && ev.key === 'Enter') return 'check';
    if (mod && ev.shiftKey && ev.key === 'ArrowRight') return 'next';
    if (mod && ev.shiftKey && ev.key === 'ArrowLeft') return 'prev';
    if (mod && ev.shiftKey && (ev.key === 'H' || ev.key === 'h')) return 'hint';
    if (mod && ev.shiftKey && (ev.key === 'B' || ev.key === 'b')) return 'toggle-drawer';
    if (mod && ev.shiftKey && (ev.key === 'S' || ev.key === 's')) return 'toggle-sidebar';
    if (!typing && !mod && !ev.altKey && ev.key === '?') return 'help';
    return undefined;
  }

  dispatch(action: ShortcutAction): void {
    if (action === 'help') this.helpOpen.update((v) => !v);
    else if (action === 'escape') this.helpOpen.set(false);
    this.actions$.next(action);
  }
}
