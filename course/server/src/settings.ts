/** Reader settings, persisted in .course-state/settings.json so they survive restarts and follow the learner across browsers. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.js';

export interface Settings {
  theme: 'dark' | 'light' | 'system';
  /** Reading font size in px. The default (18) means AUTOMATIC: 17px on a 14-inch laptop, 18px mid-size, 22px on screens ≥ 2200px wide. Same idea for codeSize (15 → 16 on large screens) and columnWidth (1100 → 1200). */
  readingSize: number;
  codeSize: number;
  readingFont: 'sans' | 'serif' | 'dyslexic';
  lineHeight: number;
  /** Maximum text measure of the lesson column in px. */
  columnWidth: number;
  reduceMotion: boolean;
  ideFontSize: number;
  ideFollowsTheme: boolean;
  ideOpenByDefault: boolean;
  solutionsExpanded: boolean;
  /** Colour a new highlight gets until the reader picks another one. */
  highlightColor: 'yellow' | 'green' | 'blue' | 'pink';
  /** Off hides the highlight colours in lessons (the highlights and notes are kept). */
  highlightsVisible: boolean;
  /** Width of the lesson column as a percentage of the lesson | IDE split (the divider between them). */
  splitPct: number;
  /** Height in px the learner dragged the Build sheet (over the IDE) to; 0 = the automatic default (about a third of the pane). */
  sheetHeight: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  readingSize: 18,
  codeSize: 15,
  readingFont: 'sans',
  lineHeight: 1.6,
  columnWidth: 1100,
  reduceMotion: false,
  ideFontSize: 14,
  ideFollowsTheme: true,
  ideOpenByDefault: true,
  solutionsExpanded: false,
  highlightColor: 'yellow',
  highlightsVisible: true,
  splitPct: 50,
  sheetHeight: 0,
};

export const SETTING_RANGES = {
  readingSize: { min: 14, max: 28, step: 1 },
  codeSize: { min: 12, max: 22, step: 1 },
  lineHeight: { min: 1.3, max: 2, step: 0.05 },
  columnWidth: { min: 640, max: 1600, step: 20 },
  ideFontSize: { min: 11, max: 22, step: 1 },
} as const;

const file = () => path.join(PATHS.state, 'settings.json');

/** Merge unknown input onto a base, dropping anything of the wrong type and clamping numbers to their ranges. */
export function sanitizeSettings(input: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
  const out: Settings = { ...base };
  if (typeof input !== 'object' || input === null) return out;
  const src = input as Record<string, unknown>;
  if (src['theme'] === 'dark' || src['theme'] === 'light' || src['theme'] === 'system') out.theme = src['theme'];
  if (src['readingFont'] === 'sans' || src['readingFont'] === 'serif' || src['readingFont'] === 'dyslexic') out.readingFont = src['readingFont'];
  for (const k of Object.keys(SETTING_RANGES) as Array<keyof typeof SETTING_RANGES>) {
    const v = src[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const { min, max, step } = SETTING_RANGES[k];
    const snapped = Math.round(Math.min(max, Math.max(min, v)) / step) * step;
    out[k] = Math.round(snapped * 100) / 100;
  }
  if (src['highlightColor'] === 'yellow' || src['highlightColor'] === 'green' || src['highlightColor'] === 'blue' || src['highlightColor'] === 'pink') out.highlightColor = src['highlightColor'];
  // pane layout: free values, clamped again by the page to what the window allows
  if (typeof src['splitPct'] === 'number' && Number.isFinite(src['splitPct'])) out.splitPct = Math.round(Math.min(75, Math.max(25, src['splitPct'])) * 10) / 10;
  if (typeof src['sheetHeight'] === 'number' && Number.isFinite(src['sheetHeight'])) out.sheetHeight = src['sheetHeight'] <= 0 ? 0 : Math.round(Math.min(4000, Math.max(160, src['sheetHeight'])));
  for (const k of ['reduceMotion', 'ideFollowsTheme', 'ideOpenByDefault', 'solutionsExpanded', 'highlightsVisible'] as const) {
    if (typeof src[k] === 'boolean') out[k] = src[k] as boolean;
  }
  return out;
}

export function readSettings(): Settings {
  if (!existsSync(file())) return { ...DEFAULT_SETTINGS };
  try { return sanitizeSettings(JSON.parse(readFileSync(file(), 'utf8'))); } catch { return { ...DEFAULT_SETTINGS }; }
}

export function writeSettings(patch: unknown): Settings {
  const next = sanitizeSettings(patch, readSettings());
  mkdirSync(PATHS.state, { recursive: true });
  const tmp = `${file()}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2));
  renameSync(tmp, file());
  return next;
}

export function resetSettings(): Settings {
  mkdirSync(PATHS.state, { recursive: true });
  writeFileSync(file(), JSON.stringify(DEFAULT_SETTINGS, null, 2));
  return { ...DEFAULT_SETTINGS };
}
