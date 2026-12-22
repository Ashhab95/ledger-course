import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { type MapData, type MapSpec, expandMap, registerMap, renderDiagram, validateDiagram, validateMapData } from '../../diagrams/src/index.js';
import { PATHS } from './config.js';
import { orderedLessons } from './curriculum.js';

const base = { figure: '2.1', caption: 'Where this lesson sits.', look: 'Look at the crimson box.' };
let data: MapData;
const order = ['00', '01', '02', '03', '04', '09', '15', '17', '28', '37'];

describe('the standing map (course/content/_shared/map.json)', () => {
  beforeAll(() => { data = JSON.parse(readFileSync(PATHS.map, 'utf8')) as MapData; registerMap(data, order); });

  it('every view in map.json is a valid drawing, and the lesson views fit the lesson column', () => {
    const r = validateMapData(data, validateDiagram);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]); // no label that had to be auto-corrected
    for (const name of ['stack', 'click-path', 'workspace', 'services', 'architecture']) expect(data.views[name], name).toBeDefined();
    for (const name of ['stack', 'click-path', 'workspace', 'services']) expect(data.views[name]!.width, name).toBeLessThanOrEqual(520);
  });
  it('every lesson id on a part exists in the curriculum', () => {
    const ids = new Set(orderedLessons().map((l) => l.id));
    for (const [name, view] of Object.entries(data.views)) for (const n of view.nodes) for (const l of n.lessons ?? []) expect(ids.has(l), `${name}.${n.id} → lesson ${l}`).toBe(true);
  });
  it('highlight makes the part the one accent and adds the legend entry', () => {
    const spec = { ...base, type: 'map', view: 'stack', highlight: 'spring-boot' } as MapSpec;
    expect(validateDiagram(spec)).toMatchObject({ ok: true });
    const boxes = expandMap(spec);
    expect(boxes.nodes.filter((n) => n.accent).map((n) => n.id)).toEqual(['spring-boot']);
    expect(boxes.legend?.some((l) => l.box === 'accent' && l.label === 'this lesson')).toBe(true);
    const html = renderDiagram(spec);
    expect(html).toContain('dk-figure--map-stack');
    expect(html).toContain('Figure 2.1');
  });
  it('builtThrough draws later parts dashed and pale, with dashed arrows, in READING order', () => {
    const boxes = expandMap({ ...base, type: 'map', view: 'click-path', highlight: 'controller', builtThrough: '04' } as MapSpec);
    const by = Object.fromEntries(boxes.nodes.map((n) => [n.id, n]));
    expect(by['controller']).toMatchObject({ accent: true });
    expect(by['service']!.dashed).toBeUndefined(); // lesson 03: built
    expect(by['browser']!.dashed).toBeUndefined(); // no lessons: always there
    for (const id of ['angular', 'http', 'security', 'repository', 'database', 'notifications']) expect(by[id], id).toMatchObject({ dashed: true, state: 'muted' });
    expect(boxes.edges!.find((e) => e.from === 'repository' && e.to === 'database')!.style).toBe('dashed');
    expect(boxes.edges!.find((e) => e.from === 'controller' && e.to === 'service')!.style).not.toBe('dashed');
    expect(boxes.legend?.some((l) => l.box === 'dashed')).toBe(true);
    expect(validateDiagram({ ...base, type: 'map', view: 'click-path', highlight: 'controller', builtThrough: '04' })).toMatchObject({ ok: true });
    // order, not number: with 43 read before 09, a part built in 09 is not built yet at 43
    registerMap(data, ['08', '43', '09']);
    expect(expandMap({ ...base, type: 'map', view: 'click-path', builtThrough: '43' } as MapSpec).nodes.find((n) => n.id === 'repository')!.dashed).toBe(true);
    registerMap(data, order);
  });
  it('part ids that lessons already use are still there (additions never rename a part)', () => {
    const ids = (v: string) => data.views[v]!.nodes.map((n) => n.id);
    expect(ids('stack')).toEqual(expect.arrayContaining(['your-code', 'spring-boot', 'spring-framework', 'libraries', 'jvm', 'maven']));
    expect(ids('click-path')).toEqual(expect.arrayContaining(['browser', 'angular', 'http', 'security', 'controller', 'service', 'repository', 'database', 'notifications']));
    expect(ids('workspace')).toEqual(expect.arrayContaining(['web', 'notifications', 'api', 'api-client', 'spec', 'contract', 'core', 'app']));
  });
  it('an optional part is left out until its lesson, so an earlier figure does not change', () => {
    registerMap(data, orderedLessons().map((l) => l.id));
    const draw = (extra: Record<string, unknown>) => expandMap({ ...base, type: 'map', ...extra } as MapSpec);
    const ids = (b: { nodes: Array<{ id: string }> }) => b.nodes.map((n) => n.id);
    // lesson 00 draws the click path with no builtThrough: exactly the nine original parts
    expect(ids(draw({ view: 'click-path', highlight: 'service' }))).toEqual(['browser', 'angular', 'http', 'security', 'controller', 'service', 'repository', 'database', 'notifications']);
    expect(ids(draw({ view: 'click-path', builtThrough: '16' }))).not.toContain('dev-server');
    const at17 = draw({ view: 'click-path', highlight: 'http', builtThrough: '17' });
    expect(ids(at17)).toContain('dev-server');
    expect(ids(at17)).not.toContain('rates');
    expect(at17.nodes.find((n) => n.id === 'dev-server')).not.toHaveProperty('optional'); // a kit-internal flag, not part of the boxes spec
    expect(at17.edges!.some((e) => e.from === 'dev-server' && e.to === 'notifications')).toBe(false); // that arrow is lesson 39's
    expect(draw({ view: 'click-path', builtThrough: '39' }).edges!.some((e) => e.from === 'dev-server' && e.to === 'notifications')).toBe(true);
    expect(ids(draw({ view: 'click-path', builtThrough: '46' }))).toContain('rates');
    // the legend entry for a gated part comes and goes with it
    expect(draw({ view: 'click-path', builtThrough: '16' }).legend!.some((l) => l.label === 'development tooling')).toBe(false);
    expect(at17.legend!.some((l) => l.label === 'development tooling')).toBe(true);
    expect(at17.legend!.every((l) => !('part' in l))).toBe(true);
    // highlighting or `show` draws an optional part before it is built (dashed when builtThrough says so)
    expect(ids(draw({ view: 'stack', builtThrough: '02' }))).not.toContain('platform-parent');
    expect(draw({ view: 'stack', builtThrough: '02', show: ['platform-parent'] }).nodes.find((n) => n.id === 'platform-parent')).toMatchObject({ dashed: true, state: 'muted' });
    expect(draw({ view: 'stack', highlight: 'platform-parent', builtThrough: '45' }).nodes.find((n) => n.id === 'platform-parent')).toMatchObject({ accent: true });
    expect(validateDiagram({ ...base, type: 'map', view: 'stack', show: ['tomcat'] }).errors.join(' ')).toMatch(/show "tomcat" is not a part/);
    registerMap(data, order);
  });
  it('an arrow with "unless" gives way to the part that replaces it; a group keeps only the members that are drawn', () => {
    registerMap(data, orderedLessons().map((l) => l.id));
    const draw = (through: string) => expandMap({ ...base, type: 'map', view: 'workspace', builtThrough: through } as MapSpec);
    const has = (b: ReturnType<typeof draw>, from: string, to: string) => b.edges!.some((e) => e.from === from && e.to === to);
    const before = draw('32'), after = draw('33');
    expect(has(before, 'web', 'api-client')).toBe(true);
    expect(has(before, 'web', 'web-libs')).toBe(false);
    expect(has(after, 'web', 'api-client')).toBe(false); // the app now imports the libraries, which import the client
    expect(has(after, 'web', 'web-libs') && has(after, 'web-libs', 'api-client')).toBe(true);
    expect(after.edges!.every((e) => !('unless' in e) && !('lessons' in e))).toBe(true);
    expect(has(draw('40'), 'web', 'api')).toBe(false);
    expect(has(draw('41'), 'web', 'api')).toBe(true); // "built pages copied in"
    expect(draw('31').groups![0]!.nodes).not.toContain('nx');
    expect(draw('32').groups![0]!.nodes).toContain('nx');
    // the three Maven modules are one group inside the workspace group
    expect(before.groups!.find((g) => g.label === 'modules')!.nodes).toEqual(['contract', 'app', 'core']);
    for (const through of ['07', '31', '32', '33', '41', '48']) expect(validateDiagram({ ...base, type: 'map', view: 'workspace', builtThrough: through }), through).toMatchObject({ ok: true });
    for (const through of ['37', '38', '46', '48']) expect(validateDiagram({ ...base, type: 'map', view: 'services', builtThrough: through }), through).toMatchObject({ ok: true });
    registerMap(data, order);
  });
  it('nested groups do not share a border, and a group label that does not fit is reported', () => {
    const nodes = [{ id: 'a', label: 'a', x: 0, y: 30, w: 80, h: 30 }, { id: 'b', label: 'b', x: 120, y: 30, w: 80, h: 30 }];
    const nested = { ...base, type: 'boxes', nodes, groups: [{ label: 'all', nodes: ['a', 'b'] }, { label: 'in', nodes: ['b'], align: 'right' }] };
    expect(validateDiagram(nested)).toMatchObject({ ok: true });
    const rects = [...renderDiagram(nested as never).matchAll(/<g class="dk-group"><rect x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)"/g)].map((m) => m.slice(1, 5).map(Number));
    expect(rects).toHaveLength(2);
    const [outer, inner] = rects as [number[], number[]];
    expect(outer[0]! + outer[2]!).toBeGreaterThan(inner[0]! + inner[2]!); // right borders apart
    expect(outer[1]! + outer[3]!).toBeGreaterThan(inner[1]! + inner[3]!); // bottom borders apart
    const long = validateDiagram({ ...base, type: 'boxes', nodes, groups: [{ label: 'the three Maven modules of apps/ledger-api', nodes: ['b'] }] });
    expect((long.warnings ?? []).join(' ')).toMatch(/group label .* is wider than its group/);
    expect(validateDiagram({ ...base, type: 'boxes', nodes, groups: [{ label: 'x', nodes: ['a'], align: 'middle' }] }).errors.join(' ')).toMatch(/align must be left\|right/);
  });
  it('dim pushes parts back without touching the accent', () => {
    const boxes = expandMap({ ...base, type: 'map', view: 'stack', highlight: 'maven', dim: ['jvm', 'libraries'] } as MapSpec);
    expect(boxes.nodes.filter((n) => n.state === 'muted').map((n) => n.id).sort()).toEqual(['jvm', 'libraries']);
  });
  it('rejects unknown views and parts, two highlights, and drawing content in the lesson', () => {
    const errs = (extra: Record<string, unknown>) => validateDiagram({ ...base, type: 'map', ...extra }).errors.join('\n');
    expect(errs({ view: 'nope' })).toMatch(/unknown view "nope" \(map\.json has stack\|click-path\|workspace\|services\|architecture\)/);
    expect(errs({})).toMatch(/"view" is required/);
    expect(errs({ view: 'stack', highlight: 'tomcat' })).toMatch(/highlight "tomcat" is not a part of the "stack" view/);
    expect(errs({ view: 'stack', highlight: ['maven', 'jvm'] })).toMatch(/highlight ONE part/);
    expect(errs({ view: 'stack', highlight: 'maven', dim: ['maven'] })).toMatch(/both highlighted and dimmed/);
    expect(errs({ view: 'stack', builtThrough: '77' })).toMatch(/builtThrough "77" is not a lesson/);
    expect(errs({ view: 'stack', nodes: [] })).toMatch(/belongs in map\.json/);
    expect(validateDiagram({ type: 'map', view: 'stack', figure: '2.1' }).errors.join(' ')).toMatch(/caption is required/);
    registerMap(undefined);
    expect(errs({ view: 'stack' })).toMatch(/needs the shared map/);
    registerMap(data, order);
  });
});
