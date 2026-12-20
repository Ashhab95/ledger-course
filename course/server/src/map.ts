/** Loads the standing map (course/content/_shared/map.json) and hands it, with the reading order, to the diagram kit. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { type MapData, registerMap } from '../../diagrams/src/index.js';
import { PATHS } from './config.js';
import { orderedLessons } from './curriculum.js';

let cache: { key: string; data: MapData | undefined } | undefined;

/** Call before rendering or validating diagrams: re-reads the file only when it (or the curriculum) changed. */
export function ensureMap(): MapData | undefined {
  let order: string[] = [];
  try { order = orderedLessons().map((l) => l.id); } catch { /* no curriculum yet */ }
  const st = existsSync(PATHS.map) ? statSync(PATHS.map) : undefined;
  const key = `${st?.mtimeMs ?? 0}:${st?.size ?? 0}:${order.join(',')}`;
  if (cache?.key === key) return cache.data;
  let data: MapData | undefined;
  try { data = st ? (JSON.parse(readFileSync(PATHS.map, 'utf8')) as MapData) : undefined; } catch { data = undefined; }
  registerMap(data, order);
  cache = { key, data };
  return data;
}
