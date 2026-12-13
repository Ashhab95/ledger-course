/** Learner highlights and notes, one JSON file per lesson under .course-state/highlights/ (git-ignored runtime state). */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.js';

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';
const COLORS = new Set(['yellow', 'green', 'blue', 'pink']);
export interface StoredHighlight {
  id: string; color: HighlightColor; quote: string; prefix: string; suffix: string; block: number; start: number;
  note?: string; createdAt: string; updatedAt?: string;
}
const MAX_PER_LESSON = 2000, MAX_QUOTE = 4000, MAX_NOTE = 4000, MAX_CONTEXT = 64;

const dir = () => path.join(PATHS.state, 'highlights');
const fileFor = (lessonId: string) => path.join(dir(), `${lessonId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);

/** Keep only well-formed highlights; anything else in the payload is dropped (never trusted, never executed). */
export function sanitizeHighlights(input: unknown): StoredHighlight[] {
  if (!Array.isArray(input)) return [];
  const out: StoredHighlight[] = [];
  const seen = new Set<string>();
  for (const raw of input.slice(0, MAX_PER_LESSON)) {
    if (typeof raw !== 'object' || raw === null) continue;
    const h = raw as Record<string, unknown>;
    const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
    const id = str(h['id'], 64);
    const quote = str(h['quote'], MAX_QUOTE);
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id) || seen.has(id) || !quote || !COLORS.has(String(h['color']))) continue;
    seen.add(id);
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    const note = str(h['note'], MAX_NOTE).trim();
    out.push({
      id, color: h['color'] as HighlightColor, quote, prefix: str(h['prefix'], MAX_CONTEXT), suffix: str(h['suffix'], MAX_CONTEXT), block: num(h['block']), start: num(h['start']),
      ...(note ? { note } : {}), createdAt: str(h['createdAt'], 40) || new Date().toISOString(), ...(str(h['updatedAt'], 40) ? { updatedAt: str(h['updatedAt'], 40) } : {}),
    });
  }
  return out;
}

export function readHighlights(lessonId: string): StoredHighlight[] {
  const f = fileFor(lessonId);
  if (!existsSync(f)) return [];
  try { return sanitizeHighlights(JSON.parse(readFileSync(f, 'utf8'))); } catch { return []; }
}

export function writeHighlights(lessonId: string, input: unknown): StoredHighlight[] {
  const list = sanitizeHighlights(input);
  const f = fileFor(lessonId);
  if (list.length === 0) { if (existsSync(f)) unlinkSync(f); return list; }
  mkdirSync(dir(), { recursive: true });
  writeFileSync(`${f}.tmp`, JSON.stringify(list, null, 2));
  renameSync(`${f}.tmp`, f);
  return list;
}

export function clearHighlights(lessonId: string): void {
  const f = fileFor(lessonId);
  if (existsSync(f)) unlinkSync(f);
}

/** Lessons that have highlights, with counts (for the Settings page). */
export function highlightSummary(): Array<{ lesson: string; count: number; notes: number }> {
  if (!existsSync(dir())) return [];
  return readdirSync(dir()).filter((n) => n.endsWith('.json')).map((n) => {
    const lesson = n.replace(/\.json$/, '');
    const list = readHighlights(lesson);
    return { lesson, count: list.length, notes: list.filter((h) => h.note).length };
  }).filter((x) => x.count > 0).sort((a, b) => a.lesson.localeCompare(b.lesson, undefined, { numeric: true }));
}
