#!/usr/bin/env node
// The read-only edition of the course as a static site (GitHub Pages): the real course UI, with every lesson, figure and
// quiz, and no helper server. Checks, the answer key and the embedded IDE are left out; they need the reader's machine.
//
//   node scripts/export-static.mjs [--base /ledger-course/] [--out dist-site]
//
// It starts the helper server on a spare port with a scratch state folder (as the PDF tool does), saves what the UI would
// fetch as JSON under <out>/data/, builds the UI with that base href, and marks index.html as the read-only edition
// (see course/ui/src/app/core/edition.ts and static-api.service.ts). Deep links work through 404.html.
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('base', '/ledger-course/').replace(/\/?$/, '/');
const OUT = path.resolve(ROOT, arg('out', 'dist-site'));

async function freePort() { return new Promise((res, rej) => { const s = createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); }); }
async function startServer() {
  const port = await freePort();
  const state = mkdtempSync(path.join(os.tmpdir(), 'ledger-static-'));
  const child = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(ROOT, 'course', 'server', 'src', 'main.ts')], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, LEDGER_PORT: String(port), LEDGER_NO_IDE: '1', LEDGER_NO_PRACTICE: '1', LEDGER_NO_OPEN: '1', LEDGER_STATE_DIR: state, LEDGER_PRACTICE_DIR: path.join(state, 'no-practice') },
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw new Error(`the helper server exited:\n${log.split('\n').slice(-15).join('\n')}`);
    try { if ((await fetch(`${base}/api/health`)).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
    if (i === 149) throw new Error('the helper server did not start within 30 s');
  }
  const stop = async () => {
    if (child.exitCode === null) { child.kill('SIGTERM'); await Promise.race([new Promise((r) => child.once('exit', r)), new Promise((r) => setTimeout(r, 5000))]); if (child.exitCode === null) child.kill('SIGKILL'); }
    rmSync(state, { recursive: true, force: true });
  };
  return { base, stop };
}

const server = await startServer();
try {
  const get = async (p) => { const r = await fetch(`${server.base}${p}`); if (!r.ok) throw new Error(`${p} → ${r.status}`); return r.json(); };
  const data = path.join(OUT, 'data');
  rmSync(OUT, { recursive: true, force: true });
  for (const d of ['lessons', 'quiz', 'hints']) mkdirSync(path.join(data, d), { recursive: true });
  const write = (file, value) => writeFileSync(path.join(data, file), JSON.stringify(value));

  const curriculum = await get('/api/curriculum');
  const ids = curriculum.phases.flatMap((p) => p.lessons).filter((l) => l.available).map((l) => l.id);
  curriculum.sample = false;
  write('curriculum.json', curriculum);
  write('progress.json', await get('/api/progress'));
  write('settings.json', await get('/api/settings'));

  for (const id of ids) {
    const l = await get(`/api/lessons/${id}?track=0`);
    // read-only: no task pane, no checks, no local repositories; the task text itself stays in the article
    Object.assign(l, { hasTask: false, checks: [], practicePresent: false, referencePresent: false, taskHtml: undefined });
    // "parked for later" links are absolute on the server; make them relative to <base href>
    l.html = l.html.replaceAll('href="/lesson/', 'href="lesson/');
    write(`lessons/${id}.json`, l);
    const graded = await (await fetch(`${server.base}/api/quiz/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"answers":{}}' })).json();
    write(`quiz/${id}.json`, (graded.results ?? []).map(({ id: qid, correctIndex, options }) => ({ id: qid, correctIndex, options })));
    const hints = [];
    for (let level = 1; level <= l.hintsCount; level++) hints.push(await get(`/api/lessons/${id}/hints/${level}`));
    write(`hints/${id}.json`, hints);
  }
  console.log(`✔ data: ${ids.length} lessons`);
} finally {
  await server.stop();
}

// the UI, built for the sub-path it is served from
const tmp = path.join(os.tmpdir(), `ledger-static-ui-${process.pid}`);
execFileSync('npx', ['ng', 'build', '--base-href', BASE, '--output-path', tmp], { cwd: path.join(ROOT, 'course', 'ui'), stdio: 'inherit' });
cpSync(path.join(tmp, 'browser'), OUT, { recursive: true });
rmSync(tmp, { recursive: true, force: true });

const indexFile = path.join(OUT, 'index.html');
let index = readFileSync(indexFile, 'utf8');
if (!index.includes('<head>')) throw new Error('index.html has no <head>');
index = index.replace('<head>', '<head>\n  <script>window.LEDGER_READ_ONLY = true;</script>');
writeFileSync(indexFile, index);
writeFileSync(path.join(OUT, '404.html'), index);   // GitHub Pages serves this for /lesson/17: the app then routes it
writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`✔ site: ${path.relative(ROOT, OUT)}/ (base ${BASE})`);
