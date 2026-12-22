import type { DiagramSpec, LegendItem, SubSpec, ValidationResult } from './types.js';
import { newCtx } from './svg.js';
import { COMPACT_WIDTH, DEFAULT_WIDTH, layoutAny } from './layout/index.js';
import { type MapSpec, expandMap, isMapSpec, validateMapSpec } from './map.js';

const TYPES = new Set(['boxes', 'stack', 'timeline', 'panels', 'tree', 'compare', 'sequence']);
const LOOPS = new Set(['top', 'right', 'bottom', 'left']);
const isStep = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length >= 1 && v.length <= 2);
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
  if (!isStr(type) || !TYPES.has(type)) { errors.push(`${where}: type must be one of boxes|stack|timeline|panels|tree|compare|sequence${where === 'spec' ? '|map' : ''}`); return; }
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
          if (!isStep(e['step'])) errors.push(`${w}: step must be a number (or a 1–2 character string)`);
          if (e['curve'] !== undefined && !isNum(e['curve'])) errors.push(`${w}: curve must be a number (peak offset in px; negative bends the other way)`);
          if (e['loop'] !== undefined && !LOOPS.has(String(e['loop']))) errors.push(`${w}: loop must be top|right|bottom|left`);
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
          if (g['align'] !== undefined && g['align'] !== 'left' && g['align'] !== 'right') errors.push(`${w}: align must be left|right`);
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
          if (!isStep(a['step'])) errors.push(`${w}: step must be a number (or a 1–2 character string)`);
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
        // snapshot panels: each panel may highlight its own change, so the one-accent rule applies PER PANEL
        const own: Tally = { accents: 0, roles: tally.roles, styledLines: false };
        checkSub(p['spec'], `${w}.spec`, errors, own, false);
        if (own.accents > 1) errors.push(`${w}: at most ONE accent element per panel (found ${own.accents})`);
        if (own.styledLines) tally.styledLines = true;
      });
      const links = spec['links'];
      if (links !== undefined) {
        if (!Array.isArray(links)) errors.push(`${where}: links must be an array`);
        else links.forEach((l, i) => {
          const w = `${where}.links[${i}]`;
          if (!isObj(l)) { errors.push(`${w}: must be an object`); return; }
          for (const k of ['from', 'to']) {
            const ref = l[k];
            if (!isObj(ref) || !isNum(ref['panel']) || !isStr(ref['node'])) { errors.push(`${w}: ${k} must be { "panel": <0-based index>, "node": "<id>" }`); continue; }
            const panel = panels[ref['panel'] as number];
            if (!isObj(panel)) { errors.push(`${w}: ${k}.panel ${ref['panel']} is out of range (0…${panels.length - 1})`); continue; }
            const ids = anchorIds(panel['spec']);
            if (ids && !ids.has(ref['node'] as string)) errors.push(`${w}: ${k}.node "${ref['node']}" is not an element of panel ${ref['panel']} (boxes: node id · stack: layer id/label · sequence: actor id)`);
            if (!ids) errors.push(`${w}: panel ${ref['panel']} is a ${isObj(panel['spec']) ? panel['spec']['type'] : '?'} — links need a boxes, stack or sequence panel`);
          }
          if (l['style'] !== undefined && !EDGE_STYLES.has(String(l['style']))) errors.push(`${w}: style must be primary|muted|accent|dashed`);
          if (l['dir'] !== undefined && !DIRS.has(String(l['dir']))) errors.push(`${w}: dir must be fwd|both|none`);
          if (!isStep(l['step'])) errors.push(`${w}: step must be a number (or a 1–2 character string)`);
          if (l['curve'] !== undefined && !isNum(l['curve'])) errors.push(`${w}: curve must be a number`);
          if (l['style'] === 'accent') tally.accents++;
          if (l['style'] === 'dashed' || l['style'] === 'muted') tally.styledLines = true;
        });
      }
      break;
    }
    case 'sequence': {
      const actors = spec['actors'];
      if (!Array.isArray(actors) || actors.length < 2) { errors.push(`${where}: sequence needs at least 2 actors`); break; }
      if (actors.length > 6) errors.push(`${where}: at most 6 actors (the lifelines would be too close to label)`);
      const ids = new Set<string>();
      actors.forEach((a, i) => {
        const w = `${where}.actors[${i}]`;
        if (!isObj(a) || !isStr(a['id']) || !isStr(a['label'])) { errors.push(`${w}: id and label required`); return; }
        if (ids.has(a['id'])) errors.push(`${w}: duplicate id "${a['id']}"`);
        ids.add(a['id']);
        checkRole(a['role'], w, errors, tally);
        if (a['accent'] === true) tally.accents++;
      });
      const messages = spec['messages'];
      if (!Array.isArray(messages) || messages.length === 0) { errors.push(`${where}: sequence needs a non-empty messages[]`); break; }
      messages.forEach((m, i) => {
        const w = `${where}.messages[${i}]`;
        if (!isObj(m)) { errors.push(`${w}: must be an object`); return; }
        for (const k of ['from', 'to']) {
          if (!isStr(m[k])) errors.push(`${w}: ${k} required`);
          else if (!ids.has(m[k] as string)) errors.push(`${w}: ${k} "${m[k]}" is not an actor id`);
        }
        if (m['style'] !== undefined && !EDGE_STYLES.has(String(m['style']))) errors.push(`${w}: style must be primary|muted|accent|dashed`);
        if (m['dir'] !== undefined && !DIRS.has(String(m['dir']))) errors.push(`${w}: dir must be fwd|both|none`);
        if (!isStep(m['step'])) errors.push(`${w}: step must be a number (or a 1–2 character string)`);
        if (m['style'] === 'accent') tally.accents++;
        if (m['style'] === 'dashed' || m['style'] === 'muted') tally.styledLines = true;
      });
      const acts = spec['activations'];
      if (acts !== undefined) {
        if (!Array.isArray(acts)) errors.push(`${where}: activations must be an array`);
        else acts.forEach((a, i) => {
          const w = `${where}.activations[${i}]`;
          if (!isObj(a) || !isStr(a['actor']) || !ids.has(a['actor']) || !isNum(a['from']) || !isNum(a['to'])) { errors.push(`${w}: needs actor (an actor id), from and to (0-based message indexes)`); return; }
          if (a['from'] < 0 || a['to'] >= messages.length || a['to'] < a['from']) errors.push(`${w}: from/to must satisfy 0 ≤ from ≤ to ≤ ${messages.length - 1}`);
        });
      }
      const notes = spec['notes'];
      if (notes !== undefined) {
        if (!Array.isArray(notes)) errors.push(`${where}: notes must be an array`);
        else notes.forEach((nt, i) => {
          const w = `${where}.notes[${i}]`;
          if (!isObj(nt) || !isStr(nt['text'])) { errors.push(`${w}: needs over and text`); return; }
          const over = Array.isArray(nt['over']) ? nt['over'] : [nt['over']];
          if (over.length < 1 || over.length > 2 || over.some((o: unknown) => !isStr(o) || !ids.has(o))) errors.push(`${w}: over must be an actor id or a pair of actor ids`);
          if (nt['after'] !== undefined && (!isNum(nt['after']) || nt['after'] < -1 || nt['after'] >= messages.length)) errors.push(`${w}: after must be a message index (−1…${messages.length - 1})`);
        });
      }
      break;
    }
    case 'compare': {
      for (const side of ['left', 'right']) {
        const p = spec[side];
        if (!isObj(p)) { errors.push(`${where}: ${side} required`); continue; }
        if (!isStr(p['title'])) errors.push(`${where}.${side}: title required`);
        const own: Tally = { accents: 0, roles: tally.roles, styledLines: false };
        checkSub(p['spec'], `${where}.${side}.spec`, errors, own, false);
        if (own.accents > 1) errors.push(`${where}.${side}: at most ONE accent element per side (found ${own.accents})`);
        if (own.styledLines) tally.styledLines = true;
      }
      if (spec['verdict'] !== undefined && typeof spec['verdict'] !== 'string') errors.push(`${where}: verdict must be a string`);
      break;
    }
  }
}

/** Ids a `panels.links` endpoint may name inside a sub-spec (undefined = that type has no addressable elements). */
function anchorIds(sub: unknown): Set<string> | undefined {
  if (!isObj(sub)) return undefined;
  const out = new Set<string>();
  if (sub['type'] === 'boxes' && Array.isArray(sub['nodes'])) { for (const n of sub['nodes']) if (isObj(n) && isStr(n['id'])) out.add(n['id']); return out; }
  if (sub['type'] === 'stack' && Array.isArray(sub['layers'])) { sub['layers'].forEach((l: unknown, i: number) => { if (isObj(l)) { out.add(String(i)); if (isStr(l['label'])) out.add(l['label']); if (isStr(l['id'])) out.add(l['id']); } }); return out; }
  if (sub['type'] === 'sequence' && Array.isArray(sub['actors'])) { for (const a of sub['actors']) if (isObj(a) && isStr(a['id'])) out.add(a['id']); return out; }
  return undefined;
}

/** Validate a top-level diagram spec (figure/caption/look required, legend when colour or line style carries meaning, ≤1 accent). */
export function validateDiagram(spec: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObj(spec)) return { ok: false, errors: ['spec must be a JSON object'] };
  // the standing map: checked as a choice of view/highlight, then as the boxes figure it stands for
  if (isMapSpec(spec)) {
    const mapErrors = validateMapSpec(spec);
    if (mapErrors.length) return { ok: false, errors: mapErrors, warnings: [] };
    return validateDiagram(expandMap(spec as unknown as MapSpec));
  }
  if (!isStr(spec['figure']) || !/^\d+\.\d+[a-z]?$/.test(spec['figure'])) errors.push('figure is required and must look like "3.2"');
  if (!isStr(spec['caption'])) errors.push('caption is required (the punchline sentence)');
  if (!isStr(spec['look'])) errors.push('look is required (one short paragraph starting with "Look at")');
  else if (!/^look at\b/i.test(spec['look'].trim())) errors.push('look must start with "Look at"');

  if (spec['size'] !== undefined && spec['size'] !== 'compact' && spec['size'] !== 'normal') errors.push('size must be "compact" or "normal"');

  const tally: Tally = { accents: 0, roles: new Set(), styledLines: false };
  const unusedLegend: string[] = [];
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
  // a legend entry for a role that nothing in the figure uses misleads the reader
  if (Array.isArray(legend)) {
    const norm = (r: string) => (['tooling', 'nx', 'maven'].includes(r) ? 'build' : ['db', 'database', 'files'].includes(r) ? 'infra' : ['error', 'errors'].includes(r) ? 'failure' : r);
    const used = new Set([...tally.roles].map(norm));
    for (const it of legend) if (isObj(it) && isStr(it['role']) && it['role'] !== 'neutral' && !used.has(norm(it['role']))) unusedLegend.push(`legend lists the role "${it['role']}" ("${String(it['label'])}") but no element of the figure uses it`);
  }
  if (tally.accents > 1) errors.push(`at most ONE accent element per figure (found ${tally.accents}; in panels/compare the limit is one per panel plus one accent link)`);
  const warnings: string[] = [...unusedLegend];
  if (errors.length === 0) {
    // structural checks passed: lay the figure out once; auto-corrected layout problems come back as warnings
    try {
      const ctx = newCtx('validate');
      layoutAny(spec as unknown as DiagramSpec, ctx, (spec['width'] as number | undefined) ?? (spec['size'] === 'compact' ? COMPACT_WIDTH : DEFAULT_WIDTH));
      warnings.push(...ctx.issues);
    } catch (e) {
      errors.push(`layout failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function assertSpec(spec: unknown): asserts spec is DiagramSpec | MapSpec {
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
