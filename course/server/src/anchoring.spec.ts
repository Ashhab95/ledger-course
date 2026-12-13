// Unit tests for highlight anchoring (the pure module the UI uses) and for the highlights endpoints.
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Highlight, exportMarkdown, locate, makeAnchor, reanchor, resolveAll } from '../../ui/src/app/highlights/anchoring.js';

const tmp = mkdtempSync(path.join(tmpdir(), 'ledger-hl-test-'));
process.env['LEDGER_STATE_DIR'] = path.join(tmp, 'state');
process.env['LEDGER_NO_IDE'] = '1';
process.env['LEDGER_IDE_HOME'] = path.join(tmp, 'ide');

const blocks = [
  'A request is a value that has not arrived yet.',
  'Calling list() builds a description of a request. Nothing is sent until someone subscribes.',
  'The browser refuses, and it is right to. The proxy answers when Spring cannot.',
];
const mk = (block: number, quote: string, extra: Partial<Highlight> = {}): Highlight => {
  const start = blocks[block].indexOf(quote);
  return { id: `h-${block}-${start}`, color: 'yellow', createdAt: '2026-12-12T00:00:00.000Z', ...makeAnchor(blocks, block, start, start + quote.length), ...extra };
};

describe('anchoring', () => {
  it('stores quote, context and position, and finds it exactly in unchanged text', () => {
    const h = mk(1, 'Nothing is sent');
    expect(h).toMatchObject({ quote: 'Nothing is sent', block: 1, suffix: ' until someone subscribes.' });
    expect(h.prefix.endsWith('of a request. ')).toBe(true);
    expect(locate(blocks, h)).toEqual({ block: 1, start: h.start, end: h.start + 15, exact: true });
  });
  it('re-anchors after the paragraph is edited before the quote', () => {
    const h = mk(1, 'Nothing is sent');
    const edited = [...blocks]; edited[1] = 'Calling AccountsApi.list() only builds a description. Nothing is sent until someone subscribes.';
    const at = locate(edited, h)!;
    expect(at.exact).toBe(false);
    expect(edited[at.block].slice(at.start, at.end)).toBe('Nothing is sent');
    const fresh = reanchor(edited, h, at);
    expect(locate(edited, fresh)).toMatchObject({ exact: true });
    expect(fresh.id).toBe(h.id);
  });
  it('follows a paragraph that moved to another position', () => {
    const h = mk(2, 'the proxy answers'.replace('the', 'The'));
    const moved = ['A new opening paragraph.', blocks[2], blocks[0], blocks[1]];
    expect(locate(moved, h)).toMatchObject({ block: 1, exact: false });
  });
  it('uses the context to choose between repeated quotes, then the nearest block', () => {
    const rep = ['a request here', 'a request there', 'that request again'];
    const second: Highlight = { id: 'x1234', color: 'green', createdAt: '', ...makeAnchor(rep, 1, 2, 9) };
    expect(second.quote).toBe('request');
    const shuffled = ['a request here', 'intro', 'a request there'];
    expect(locate(shuffled, second)).toMatchObject({ block: 2, start: 2 });
    const noContext: Highlight = { ...second, prefix: '', suffix: '', block: 2 };
    expect(locate(rep, noContext)!.block).toBe(2);
  });
  it('reports an orphan when the quote is gone, and never drops it', () => {
    const h = mk(0, 'has not arrived yet');
    const rewritten = ['A request is a promise of a value.', blocks[1], blocks[2]];
    expect(locate(rewritten, h)).toBeUndefined();
    const all = resolveAll(rewritten, [h, mk(1, 'Nothing is sent')]);
    expect(all.map((r) => !!r.at)).toEqual([false, true]);
    const md = exportMarkdown('Lesson 17', all);
    expect(md).toContain('- ==Nothing is sent== *(yellow)*');
    expect(md).toContain('## Not found in the current text');
    expect(md).toContain('==has not arrived yet==');
  });
  it('exports notes under their highlight, in reading order', () => {
    const md = exportMarkdown('L', resolveAll(blocks, [mk(2, 'The proxy answers', { note: 'dev server\nonly' }), mk(0, 'A request')]));
    expect(md.indexOf('A request')).toBeLessThan(md.indexOf('The proxy answers'));
    expect(md).toContain('  - Note: dev server only');
  });
});

describe('highlights endpoints', () => {
  let server: Server; let base = '';
  beforeAll(async () => {
    const { createApp } = await import('./app.js');
    server = await new Promise<Server>((resolve) => { const s = createApp().listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => { await new Promise((r) => server?.close(r)); rmSync(tmp, { recursive: true, force: true }); });
  const call = async (method: string, url: string, body?: unknown) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: (await r.json()) as { highlights?: Array<Record<string, unknown>>; lessons?: Array<{ lesson: string; count: number; notes: number }> } };
  };
  it('starts empty, stores a sanitised list per lesson under the state folder, and lists lessons with highlights', async () => {
    expect((await call('GET', '/api/lessons/17/highlights')).body.highlights).toEqual([]);
    const good = { ...mk(1, 'Nothing is sent'), id: 'abcd1234', note: '  remember this  ' };
    const put = await call('PUT', '/api/lessons/17/highlights', { highlights: [good, { id: 'bad id!', color: 'yellow', quote: 'x' }, { ...good, id: 'efgh5678', color: 'purple' }, { ...good }, { ...good, id: 'ijkl9012', quote: '', color: 'pink' }, 'junk', { ...good, id: 'mnop3456', color: 'pink', extra: '<script>' }] });
    expect(put.status).toBe(200);
    expect(put.body.highlights!.map((h) => h['id'])).toEqual(['abcd1234', 'mnop3456']);
    expect(put.body.highlights![0]['note']).toBe('remember this');
    expect(put.body.highlights![1]['extra']).toBeUndefined();
    const file = path.join(tmp, 'state', 'highlights', '17.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toHaveLength(2);
    expect((await call('GET', '/api/lessons/17/highlights')).body.highlights).toHaveLength(2);
    expect((await call('GET', '/api/highlights')).body.lessons).toEqual([{ lesson: '17', count: 2, notes: 2 }]);
    expect((await call('GET', '/api/lessons/18/highlights')).body.highlights).toEqual([]);
  });
  it('rejects a malformed body and an unknown lesson', async () => {
    expect((await call('PUT', '/api/lessons/17/highlights', { nope: true })).status).toBe(400);
    expect((await call('GET', '/api/lessons/zz/highlights')).status).toBe(404);
  });
  it('clears a lesson only with confirmation', async () => {
    expect((await call('DELETE', '/api/lessons/17/highlights')).status).toBe(400);
    expect((await call('DELETE', '/api/lessons/17/highlights?confirm=true')).body.highlights).toEqual([]);
    expect(existsSync(path.join(tmp, 'state', 'highlights', '17.json'))).toBe(false);
    expect((await call('GET', '/api/highlights')).body.lessons).toEqual([]);
  });
  it('settings accept the highlight preferences', async () => {
    const r = await fetch(base + '/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ highlightColor: 'blue', highlightsVisible: false }) });
    expect(((await r.json()) as { settings: Record<string, unknown> }).settings).toMatchObject({ highlightColor: 'blue', highlightsVisible: false });
    const bad = await fetch(base + '/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ highlightColor: 'orange' }) });
    expect(((await bad.json()) as { settings: Record<string, unknown> }).settings['highlightColor']).toBe('blue');
  });
});
