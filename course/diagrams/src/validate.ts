import type { DiagramSpec, LegendItem, SubSpec, ValidationResult } from './types.js';
import { newCtx } from './svg.js';
import { DEFAULT_WIDTH, layoutAny } from './layout/index.js';

const TYPES = new Set(['boxes', 'stack', 'timeline', 'panels', 'tree', 'compare']);
const ROLES = new Set(['frontend', 'backend', 'build', 'infra', 'failure', 'neutral', 'tooling', 'db', 'database', 'files', 'nx', 'maven', 'error', 'errors']);
const EDGE_STYLES = new Set(['primary', 'muted', 'accent', 'dashed']);
const DIRS = new Set(['fwd', 'both', 'none']);

interface Tally {
  accents: number;
  roles: Set<string>;
  styledLines: boolean;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function isNum(v: unknown): v is number { return typeof v === 'number' && Number.isFinite(v); }
function isStr(v: unknown): v is string { return typeof v === 'string' && v.trim().length > 0; }

function checkRole(role: unknown, where: string, errors: string[], tally: Tally) {
  if (role === undefined) return;
  if (!isStr(role) || !ROLES.has(role)) errors.push(`${where}: unknown role "${String(role)}" (use frontend|backend|build|infra|failure|neutral)`);
  else if (role !== 'neutral') tally.roles.add(role);
}

function checkSub(spec: unknown, where: string, errors: string[], tally: Tally, allowCompound: boolean): void {
  if (!isObj(spec)) { errors.push(`${where}: spec must be an object`); return; }
  const type = spec['type'];
  if (!isStr(type) || !TYPES.has(type)) { errors.push(`${where}: type must be one of boxes|stack|timeline|panels|tree|compare`); return; }
  if (!allowCompound && (type === 'panels' || type === 'compare')) {
    errors.push(`${where}: nested ${type} is not allowed inside panels/compare`);
    return;
  }
  if (spec['width'] !== undefined && (!isNum(spec['width']) || spec['width'] < 200 || spec['width'] > 1600)) errors.push(`${where}: width must be a number between 200 and 1600`);

  switch (type) {
    case 'boxes': {
      const nodes = spec['nodes'];
      if (!Array.isArray(nodes) || nodes.length === 0) { errors.push(`${where}: boxes needs a non-empty nodes[]`); break; }
      const ids = new Set<string>();
      nodes.forEach((n, i) => {
        const w = `${where}.nodes[${i}]`;
        if (!isObj(n)) { errors.push(`${w}: must be an object`); return; }
        if (!isStr(n['id'])) errors.push(`${w}: id required`);
        else if (ids.has(n['id'])) errors.push(`${w}: duplicate id "${n['id']}"`);
        else ids.add(n['id']);
        if (!isStr(n['label'])) errors.push(`${w}: label required`);
        for (const k of ['x', 'y', 'w', 'h']) if (!isNum(n[k])) errors.push(`${w}: ${k} must be a number`);
        if (isNum(n['w']) && n['w'] < 24) errors.push(`${w}: w too small`);
        if (isNum(n['h']) && n['h'] < 18) errors.push(`${w}: h too small`);
        checkRole(n['role'], w, errors, tally);
        if (n['accent'] === true) tally.accents++;
        if (n['dashed'] === true) tally.styledLines = true;
        if (n['state'] !== undefined && !['built', 'current', 'active', 'muted'].includes(String(n['state']))) errors.push(`${w}: state must be built|current|active|muted`);
        if (n['state'] === 'current') tally.accents++;
      });
      const edges = spec['edges'];
      if (edges !== undefined) {
        if (!Array.isArray(edges)) errors.push(`${where}: edges must be an array`);
        else edges.forEach((e, i) => {
          const w = `${where}.edges[${i}]`;
          if (!isObj(e)) { errors.push(`${w}: must be an object`); return; }
          for (const k of ['from', 'to']) {
            if (!isStr(e[k])) errors.push(`${w}: ${k} required`);
            else if (!ids.has(e[k] as string)) errors.push(`${w}: ${k} "${e[k]}" is not a node id`);
          }
          if (e['style'] !== undefined && !EDGE_STYLES.has(String(e['style']))) errors.push(`${w}: style must be primary|muted|accent|dashed`);
          if (e['dir'] !== undefined && !DIRS.has(String(e['dir']))) errors.push(`${w}: dir must be fwd|both|none`);
          if (e['style'] === 'accent') tally.accents++;
          if (e['style'] === 'dashed' || e['style'] === 'muted') tally.styledLines = true;
          if (e['via'] !== undefined && (!Array.isArray(e['via']) || e['via'].some((p: unknown) => !isObj(p) || !isNum(p['x']) || !isNum(p['y'])))) errors.push(`${w}: via must be [{x,y}]`);
        });
      }
      const groups = spec['groups'];
      if (groups !== undefined) {
        if (!Array.isArray(groups)) errors.push(`${where}: groups must be an array`);
        else groups.forEach((g, i) => {
          const w = `${where}.groups[${i}]`;
          if (!isObj(g)) { errors.push(`${w}: must be an object`); return; }
          if (!isStr(g['label'])) errors.push(`${w}: label required`);
          if (!Array.isArray(g['nodes']) || g['nodes'].length === 0) errors.push(`${w}: nodes[] required`);
          else for (const id of g['nodes']) if (!ids.has(String(id))) errors.push(`${w}: "${id}" is not a node id`);
          checkRole(g['role'], w, errors, tally);
        });
      }
      const notes = spec['notes'];
      if (notes !== undefined) {
        if (!Array.isArray(notes)) errors.push(`${where}: notes must be an array`);
        else notes.forEach((n, i) => {
          const w = `${where}.notes[${i}]`;
          if (!isObj(n) || !isNum(n['x']) || !isNum(n['y']) || !isStr(n['text'])) errors.push(`${w}: needs x, y, text`);
        });
      }
      break;
    }
    case 'stack': {
      const layers = spec['layers'];
      if (!Array.isArray(layers) || layers.length < 2) { errors.push(`${where}: stack needs at least 2 layers`); break; }
      const names = new Set<string>();
      layers.forEach((l, i) => {
        const w = `${where}.layers[${i}]`;
        if (!isObj(l) || !isStr(l['label'])) { errors.push(`${w}: label required`); return; }
        names.add(String(l['id'] ?? l['label']));
        names.add(l['label']);
        checkRole(l['role'], w, errors, tally);
        if (l['accent'] === true) tally.accents++;
      });
      const refOk = (r: unknown) => (isNum(r) ? r >= 0 && r < layers.length : isStr(r) && names.has(r));
      const arrows = spec['arrows'];
      if (arrows !== undefined) {
        if (!Array.isArray(arrows)) errors.push(`${where}: arrows must be an array`);
        else arrows.forEach((a, i) => {
          const w = `${where}.arrows[${i}]`;
          if (!isObj(a)) { errors.push(`${w}: must be an object`); return; }
          if (!refOk(a['from'])) errors.push(`${w}: from must name a layer (label/id or index)`);
          if (!refOk(a['to'])) errors.push(`${w}: to must name a layer (label/id or index)`);
          if (a['style'] !== undefined && !EDGE_STYLES.has(String(a['style']))) errors.push(`${w}: style must be primary|muted|accent|dashed`);
          if (a['style'] === 'accent') tally.accents++;
          if (a['style'] === 'dashed' || a['style'] === 'muted') tally.styledLines = true;
        });
      }
      const side = spec['side'];
      if (side !== undefined) {
        if (!Array.isArray(side)) errors.push(`${where}: side must be an array`);
        else side.forEach((s, i) => {
          const w = `${where}.side[${i}]`;
          if (!isObj(s) || !refOk(s['layer']) || !isStr(s['text'])) errors.push(`${w}: needs layer (label/id or index) and text`);
        });
      }
      break;
    }
    case 'timeline': {
      const rows = spec['rows'];
      if (!Array.isArray(rows) || rows.length === 0) { errors.push(`${where}: timeline needs rows[]`); break; }
      rows.forEach((r, i) => {
        const w = `${where}.rows[${i}]`;
        if (!isObj(r) || !isStr(r['label'])) { errors.push(`${w}: label required`); return; }
        if (!Array.isArray(r['segments'])) { errors.push(`${w}: segments[] required`); return; }
        r['segments'].forEach((s: unknown, j: number) => {
          const ws = `${w}.segments[${j}]`;
          if (!isObj(s) || !isNum(s['from']) || !isNum(s['to'])) { errors.push(`${ws}: from/to must be numbers`); return; }
          if (s['to'] <= s['from']) errors.push(`${ws}: to must be greater than from`);
          checkRole(s['role'], ws, errors, tally);
          if (s['accent'] === true) tally.accents++;
        });
      });
      const markers = spec['markers'];
      if (markers !== undefined) {
        if (!Array.isArray(markers)) errors.push(`${where}: markers must be an array`);
        else markers.forEach((m, i) => {
          const w = `${where}.markers[${i}]`;
          if (!isObj(m) || !isNum(m['t']) || !isStr(m['label'])) errors.push(`${w}: needs t and label`);
          else if (m['accent'] === true) tally.accents++;
        });
      }
      const ticks = spec['ticks'];
      if (ticks !== undefined && (!Array.isArray(ticks) || ticks.some((t: unknown) => !(isNum(t) || (isObj(t) && isNum(t['t'])))))) errors.push(`${where}: ticks must be numbers or {t,label}`);
      break;
    }
    case 'tree': {
      const root = spec['root'];
      if (!isObj(root)) { errors.push(`${where}: tree needs root`); break; }
      const walk = (n: Record<string, unknown>, w: string, depth: number) => {
        if (!isStr(n['label'])) errors.push(`${w}: label required`);
        checkRole(n['role'], w, errors, tally);
        if (n['accent'] === true) tally.accents++;
        if (n['dashed'] === true) tally.styledLines = true;
        if (depth > 8) { errors.push(`${w}: tree too deep`); return; }
        if (n['children'] !== undefined) {
          if (!Array.isArray(n['children'])) errors.push(`${w}: children must be an array`);
          else n['children'].forEach((c: unknown, i: number) => (isObj(c) ? walk(c, `${w}.children[${i}]`, depth + 1) : errors.push(`${w}.children[${i}]: must be an object`)));
        }
      };
      walk(root, `${where}.root`, 0);
      if (spec['direction'] !== undefined && !['down', 'right'].includes(String(spec['direction']))) errors.push(`${where}: direction must be down|right`);
      break;
    }
    case 'panels': {
      const panels = spec['panels'];
      if (!Array.isArray(panels) || panels.length < 2) { errors.push(`${where}: panels needs at least 2 panels`); break; }
      if (panels.length > 6) errors.push(`${where}: at most 6 panels`);
      panels.forEach((p, i) => {
        const w = `${where}.panels[${i}]`;
        if (!isObj(p)) { errors.push(`${w}: must be an object`); return; }
        if (!isStr(p['title'])) errors.push(`${w}: title required`);
        checkSub(p['spec'], `${w}.spec`, errors, tally, false);
      });
      break;
    }
    case 'compare': {
      for (const side of ['left', 'right']) {
        const p = spec[side];
        if (!isObj(p)) { errors.push(`${where}: ${side} required`); continue; }
        if (!isStr(p['title'])) errors.push(`${where}.${side}: title required`);
        checkSub(p['spec'], `${where}.${side}.spec`, errors, tally, false);
      }
      if (spec['verdict'] !== undefined && typeof spec['verdict'] !== 'string') errors.push(`${where}: verdict must be a string`);
      break;
    }
  }
}

/** Validate a top-level diagram spec (figure/caption/look required, legend when colour or line style carries meaning, ≤1 accent). */
export function validateDiagram(spec: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObj(spec)) return { ok: false, errors: ['spec must be a JSON object'] };
  if (!isStr(spec['figure']) || !/^\d+\.\d+[a-z]?$/.test(spec['figure'])) errors.push('figure is required and must look like "3.2"');
  if (!isStr(spec['caption'])) errors.push('caption is required (the punchline sentence)');
  if (!isStr(spec['look'])) errors.push('look is required (one short paragraph starting with "Look at")');
  else if (!/^look at\b/i.test(spec['look'].trim())) errors.push('look must start with "Look at"');

  const tally: Tally = { accents: 0, roles: new Set(), styledLines: false };
  checkSub(spec, 'spec', errors, tally, true);

  const legend = spec['legend'] as LegendItem[] | undefined;
  if (legend !== undefined) {
    if (!Array.isArray(legend)) errors.push('legend must be an array');
    else legend.forEach((it, i) => {
      if (!isObj(it) || !isStr(it['label'])) errors.push(`legend[${i}]: label required`);
      else if (!it['role'] && !it['line'] && !it['state'] && !it['box']) errors.push(`legend[${i}]: needs role, line, state or box`);
      else if (it['role']) checkRole(it['role'], `legend[${i}]`, errors, { ...tally, roles: new Set() });
    });
  }
  const needsLegend = tally.roles.size >= 2 || tally.styledLines;
  if (needsLegend && (!Array.isArray(legend) || legend.length === 0)) {
    errors.push(`legend is required because colour or line style carries meaning here (${[...tally.roles].join(', ') || 'line styles'})`);
  }
  if (tally.accents > 1) errors.push(`at most ONE accent element per figure (found ${tally.accents})`);
  const warnings: string[] = [];
  if (errors.length === 0) {
    // structural checks passed: lay the figure out once; auto-corrected layout problems come back as warnings
    try {
      const ctx = newCtx('validate');
      layoutAny(spec as unknown as DiagramSpec, ctx, (spec['width'] as number | undefined) ?? DEFAULT_WIDTH);
      warnings.push(...ctx.issues);
    } catch (e) {
      errors.push(`layout failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function assertSpec(spec: unknown): asserts spec is DiagramSpec {
  const v = validateDiagram(spec);
  if (!v.ok) throw new DiagramError(v.errors);
}

export class DiagramError extends Error {
  constructor(public readonly errors: string[]) {
    super(`Invalid diagram spec:\n- ${errors.join('\n- ')}`);
    this.name = 'DiagramError';
  }
}

export type { SubSpec };
