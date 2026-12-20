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
    for (const name of ['stack', 'click-path', 'workspace', 'architecture']) expect(data.views[name], name).toBeDefined();
    for (const name of ['stack', 'click-path', 'workspace']) expect(data.views[name]!.width, name).toBeLessThanOrEqual(520);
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
  it('dim pushes parts back without touching the accent', () => {
    const boxes = expandMap({ ...base, type: 'map', view: 'stack', highlight: 'maven', dim: ['jvm', 'libraries'] } as MapSpec);
    expect(boxes.nodes.filter((n) => n.state === 'muted').map((n) => n.id).sort()).toEqual(['jvm', 'libraries']);
  });
  it('rejects unknown views and parts, two highlights, and drawing content in the lesson', () => {
    const errs = (extra: Record<string, unknown>) => validateDiagram({ ...base, type: 'map', ...extra }).errors.join('\n');
    expect(errs({ view: 'nope' })).toMatch(/unknown view "nope" \(map\.json has stack\|click-path\|workspace\|architecture\)/);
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
