/**
 * The standing map: one shared description of Ledger (course/content/_shared/map.json) that every lesson can show with
 * its own piece highlighted, instead of re-drawing it.
 *
 *   {"type":"map","view":"stack","highlight":"spring-boot","dim":["jvm"],"builtThrough":"02","figure":"2.1","caption":"…","look":"Look at …"}
 *
 * A view is a `boxes` drawing without figure/caption/look. `expandMap` turns a map spec into an ordinary boxes spec:
 * the highlighted part becomes the figure's ONE accent, dimmed parts are drawn pale, and parts first built by a lesson
 * after `builtThrough` are drawn dashed and pale ("not built yet"), with the matching legend entries added.
 *
 * Gating (so a part added for a late lesson never changes an early lesson's figure):
 *   node  `optional: true`   left OUT of the figure until it is built (per `builtThrough`); also out when the figure gives
 *                            no `builtThrough`. Highlighting it, or naming it in the figure's `show`, always draws it.
 *   edge  `lessons: [...]`   left out until the first of those lessons (reading order); needs `builtThrough` like a node.
 *   edge  `unless: "<id>"`   drawn only while that part is NOT in the figure (a direct arrow that a later part replaces).
 *   legend `part: "<id>"`    listed only when that part is in the figure.
 * An arrow to or from a part that is left out is left out with it; a group keeps only the members that are drawn.
 */
import type { BoxEdge, BoxGroup, BoxNode, BoxesSpec, DiagramBase, LegendItem, Note } from './types.js';

export interface MapView {
  /** One line saying what this view shows (for writers; not rendered). */
  title?: string;
  /** Defaults used by the dashboard, which shows a view without a lesson around it. */
  caption?: string;
  look?: string;
  width?: number;
  height?: number;
  legend?: MapLegendItem[];
  groups?: BoxGroup[];
  /** `lessons` on a node = the lessons that build that part; the first one in reading order decides "built so far". */
  nodes: MapNode[];
  edges?: MapEdge[];
  notes?: Note[];
}
/** A part of a view. `optional` parts are left out of a figure until they are built (see the gating rules above). */
export type MapNode = BoxNode & { optional?: boolean };
/** An arrow of a view: `lessons` gates it like an optional part; `unless` drops it once the named part is drawn. */
export type MapEdge = BoxEdge & { lessons?: string[]; unless?: string };
type MapLegendItem = LegendItem & { part?: string };
export interface MapData { version: number; views: Record<string, MapView> }

export interface MapSpec extends DiagramBase {
  type: 'map';
  /** Name of a view in map.json: "stack", "click-path", "workspace" (lesson width) or "architecture" (dashboard width). */
  view: string;
  /** The part this lesson teaches: a node id of the view. One part; it becomes the figure's accent. */
  highlight?: string | string[];
  /** Node ids to push into the background. */
  dim?: string[];
  /** Lesson id: parts first built by a later lesson (reading order) are drawn dashed and pale. */
  builtThrough?: string;
  /** Optional parts to draw even though they are not built yet (they are then drawn dashed, "not built yet"). */
  show?: string[];
}

export interface MapContext { data?: MapData; lessonOrder?: string[] }

let registered: MapContext = {};
/** Give the kit the shared map and the course's reading order (the server and the tools call this once at start-up). */
export function registerMap(data: MapData | undefined, lessonOrder?: string[]): void { registered = { data, lessonOrder }; }
export function registeredMap(): MapContext { return registered; }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const list = (v: unknown): string[] => (v === undefined ? [] : Array.isArray(v) ? v.map(String) : [String(v)]);

export function isMapSpec(spec: unknown): spec is MapSpec { return isObj(spec) && spec['type'] === 'map'; }

/** Problems with a map spec itself (unknown view or part, more than one highlight, unknown lesson). */
export function validateMapSpec(spec: Record<string, unknown>, ctx: MapContext = registered): string[] {
  const errors: string[] = [];
  const data = ctx.data;
  if (!data || !isObj(data.views)) return ['type "map" needs the shared map (course/content/_shared/map.json), which is missing or unreadable'];
  const views = Object.keys(data.views);
  if (!isStr(spec['view'])) return [`map: "view" is required (one of ${views.join('|')})`];
  const view = data.views[spec['view']];
  if (!view) return [`map: unknown view "${spec['view']}" (map.json has ${views.join('|')})`];
  const ids = new Set(view.nodes.map((n) => n.id));
  const known = (id: string, field: string) => { if (!ids.has(id)) errors.push(`map: ${field} "${id}" is not a part of the "${spec['view']}" view (parts: ${[...ids].join(', ')})`); };
  if (spec['highlight'] !== undefined && !isStr(spec['highlight']) && !(Array.isArray(spec['highlight']) && spec['highlight'].every(isStr))) errors.push('map: highlight must be a part id (or a list with one part id)');
  const hi = list(spec['highlight']);
  hi.forEach((id) => known(id, 'highlight'));
  if (hi.length > 1) errors.push(`map: highlight ONE part, the piece this lesson teaches (found ${hi.length}: ${hi.join(', ')}); use "dim" to push the rest back`);
  if (spec['dim'] !== undefined && !(Array.isArray(spec['dim']) && spec['dim'].every(isStr))) errors.push('map: dim must be a list of part ids');
  else list(spec['dim']).forEach((id) => { known(id, 'dim'); if (hi.includes(id)) errors.push(`map: "${id}" is both highlighted and dimmed`); });
  if (spec['show'] !== undefined && !(Array.isArray(spec['show']) && spec['show'].every(isStr))) errors.push('map: show must be a list of part ids');
  else list(spec['show']).forEach((id) => known(id, 'show'));
  if (spec['builtThrough'] !== undefined) {
    if (!isStr(spec['builtThrough'])) errors.push('map: builtThrough must be a lesson id string such as "02"');
    else if (ctx.lessonOrder && !ctx.lessonOrder.includes(spec['builtThrough'])) errors.push(`map: builtThrough "${spec['builtThrough']}" is not a lesson in curriculum.json`);
  }
  for (const k of ['nodes', 'edges', 'groups', 'notes']) if (spec[k] !== undefined) errors.push(`map: "${k}" belongs in map.json, not in the lesson (a map figure only chooses view, highlight, dim and builtThrough)`);
  return errors;
}

/** Position of a lesson in reading order; without the course's order, ids compare as numbers. */
function position(id: string, order?: string[]): number {
  if (order) { const i = order.indexOf(id); return i === -1 ? Number.MAX_SAFE_INTEGER : i; }
  return Number(id);
}

/** True when the part is first built by a lesson after `through`. A part with no lessons always exists (the JVM, a browser). */
export function notBuiltYet(node: BoxNode, through: string | undefined, order?: string[]): boolean {
  if (!through || !node.lessons?.length) return false;
  return Math.min(...node.lessons.map((l) => position(l, order))) > position(through, order);
}

/** True when the first of `lessons` (reading order) comes after `through`; with no `through`, a gated thing is not there. */
function gatedOut(lessons: string[] | undefined, through: string | undefined, order?: string[]): boolean {
  if (!lessons?.length) return false;
  if (!through) return true;
  return Math.min(...lessons.map((l) => position(l, order))) > position(through, order);
}

/** The ids of the parts a figure draws: every ordinary part, and the optional ones that are built, highlighted or asked for. */
export function drawnParts(view: MapView, spec: Pick<MapSpec, 'highlight' | 'builtThrough' | 'show'>, order?: string[]): Set<string> {
  const forced = new Set([...list(spec.highlight), ...list(spec.show)]);
  return new Set(view.nodes.filter((n) => !n.optional || forced.has(n.id) || !gatedOut(n.lessons, spec.builtThrough, order)).map((n) => n.id));
}

/** A map spec as the ordinary boxes spec it stands for. Call validateMapSpec first. */
export function expandMap(spec: MapSpec, ctx: MapContext = registered): BoxesSpec {
  const view = ctx.data!.views[spec.view]!;
  const hi = new Set(list(spec.highlight));
  const dim = new Set(list(spec.dim));
  const drawn = drawnParts(view, spec, ctx.lessonOrder);
  const missing = new Set<string>();
  const nodes = view.nodes.filter((n) => drawn.has(n.id)).map((n): BoxNode => {
    const node: MapNode = { ...n };
    delete node.state; delete node.accent; delete node.optional;
    if (hi.has(n.id)) { node.accent = true; return node; }
    if (notBuiltYet(n, spec.builtThrough, ctx.lessonOrder)) { missing.add(n.id); node.dashed = true; node.state = 'muted'; return node; }
    if (dim.has(n.id)) node.state = 'muted';
    return node;
  });
  const edges = (view.edges ?? [])
    .filter((e) => drawn.has(e.from) && drawn.has(e.to) && !(e.unless && drawn.has(e.unless)) && !gatedOut(e.lessons, spec.builtThrough, ctx.lessonOrder))
    .map((e): BoxEdge => {
      const edge: MapEdge = { ...e };
      delete edge.lessons; delete edge.unless;
      // an arrow to or from a part that does not exist yet is a plan, not a fact: dashed
      if (missing.has(e.from) || missing.has(e.to)) edge.style = 'dashed';
      return edge;
    });
  const groups = (view.groups ?? []).map((g) => ({ ...g, nodes: g.nodes.filter((id) => drawn.has(id)) })).filter((g) => g.nodes.length);
  const legend: LegendItem[] = (view.legend ?? []).filter((l) => !l.part || drawn.has(l.part)).map(({ part: _part, ...l }) => l as LegendItem);
  if (hi.size && !legend.some((l) => l.box === 'accent')) legend.push({ box: 'accent', label: 'this lesson' });
  if ((missing.size || nodes.some((n) => n.dashed)) && !legend.some((l) => l.box === 'dashed')) legend.push({ box: 'dashed', label: 'not built yet' });
  return {
    type: 'boxes', figure: spec.figure, caption: spec.caption, look: spec.look,
    width: spec.width ?? view.width, ...(view.height ? { height: view.height } : {}), ...(spec.size ? { size: spec.size } : {}),
    legend: spec.legend ?? legend, nodes, edges, groups, notes: view.notes,
  };
}

/** Problems in map.json itself, per view (the lesson-00 writer and the answer-key builder edit that file). */
export function validateMapData(data: unknown, validate: (spec: unknown) => { ok: boolean; errors: string[]; warnings?: string[] }): { errors: string[]; warnings: string[] } {
  const errors: string[] = []; const warnings: string[] = [];
  if (!isObj(data) || !isObj(data['views'])) return { errors: ['map.json must be { "version": 1, "views": { name: { nodes: […], … } } }'], warnings };
  for (const [name, view] of Object.entries(data['views'])) {
    if (!isObj(view) || !Array.isArray(view['nodes'])) { errors.push(`view "${name}": nodes[] is required`); continue; }
    const v = validate({ type: 'boxes', figure: '0.1', caption: 'map', look: 'Look at the map.', ...view, legend: [...((view['legend'] as LegendItem[] | undefined) ?? []), { box: 'dashed', label: 'not built yet' }] });
    for (const e of v.errors) errors.push(`view "${name}": ${e}`);
    for (const w of v.warnings ?? []) warnings.push(`view "${name}": ${w}`);
    const ids = new Set((view['nodes'] as Array<Record<string, unknown>>).map((n) => String(n['id'])));
    for (const n of view['nodes'] as Array<Record<string, unknown>>) if (n['optional'] === true && !(Array.isArray(n['lessons']) && n['lessons'].length)) errors.push(`view "${name}": part "${String(n['id'])}": an optional part needs "lessons" (the lesson that builds it decides when it appears)`);
    for (const e of (Array.isArray(view['edges']) ? view['edges'] : []) as Array<Record<string, unknown>>) {
      const w = `view "${name}": edge ${String(e['from'])} → ${String(e['to'])}`;
      if (e['lessons'] !== undefined && !(Array.isArray(e['lessons']) && e['lessons'].every((l) => typeof l === 'string'))) errors.push(`${w}: lessons must be a list of quoted lesson ids`);
      if (e['unless'] !== undefined && !ids.has(String(e['unless']))) errors.push(`${w}: unless "${String(e['unless'])}" is not a part of this view`);
    }
    for (const l of (Array.isArray(view['legend']) ? view['legend'] : []) as Array<Record<string, unknown>>) if (l['part'] !== undefined && !ids.has(String(l['part']))) errors.push(`view "${name}": legend "${String(l['label'])}": part "${String(l['part'])}" is not a part of this view`);
    for (const n of view['nodes'] as Array<Record<string, unknown>>) if (n['lessons'] !== undefined && !(Array.isArray(n['lessons']) && n['lessons'].every((l) => typeof l === 'string'))) errors.push(`view "${name}": part "${String(n['id'])}": lessons must be a list of quoted lesson ids`);
  }
  return { errors, warnings };
}
