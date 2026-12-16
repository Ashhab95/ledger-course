// Fixture-based tests for "check against the solution": two throw-away git repos stand in for reference/ and practice/.
// The real practice/ and .course-state/ are never touched (LEDGER_*_DIR point at a temp folder before the app is imported).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tmp = mkdtempSync(path.join(tmpdir(), 'ledger-compare-test-'));
const reference = path.join(tmp, 'reference');
const practice = path.join(tmp, 'practice');
const state = path.join(tmp, 'state');
process.env['LEDGER_REFERENCE_DIR'] = reference;
process.env['LEDGER_PRACTICE_DIR'] = practice;
process.env['LEDGER_STATE_DIR'] = state;
process.env['LEDGER_NO_IDE'] = '1';
process.env['LEDGER_IDE_HOME'] = path.join(tmp, 'ide'); // the settings endpoint writes the IDE font size: keep it away from the real install

const g = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, stdio: 'pipe' }).toString();
const put = (root: string, file: string, text: string) => { const p = path.join(root, file); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, text); };

const SOLUTION_POM = '<project>\n  <modelVersion>4.0.0</modelVersion>\n  <artifactId>ledger</artifactId>\n</project>\n';
let base = '';
let server: Server;
let compare: typeof import('./compare.js');

beforeAll(async () => {
  // reference: start = README + stale.txt + a test; solution adds pom.xml and App.java, edits README, deletes stale.txt
  mkdirSync(reference, { recursive: true });
  g(reference, 'init', '-q', '-b', 'main');
  put(reference, 'README.md', 'start\n');
  put(reference, 'stale.txt', 'remove me\n');
  put(reference, 'src/test/java/AppTest.java', 'class AppTest {}\n');
  put(reference, '.gitignore', 'target/\n');
  g(reference, 'add', '-A'); g(reference, 'commit', '-q', '-m', 'Lesson 01 start'); g(reference, 'tag', 'lesson-01-start');
  put(reference, 'pom.xml', SOLUTION_POM);
  put(reference, 'src/main/java/App.java', 'class App {\n    int port() { return 8080; }\n}\n');
  put(reference, 'README.md', 'solution\n');
  put(reference, 'src/test/java/AppTest.java', 'class AppTest { /* v2 */ }\n');
  put(reference, 'package-lock.json', '{}\n');
  g(reference, 'rm', '-q', 'stale.txt');
  g(reference, 'add', '-A'); g(reference, 'commit', '-q', '-m', 'Lesson 01 solution: parent POM'); g(reference, 'tag', 'lesson-01-solution');

  // practice: its own history, tagged lesson-01-start
  mkdirSync(practice, { recursive: true });
  g(practice, 'init', '-q', '-b', 'main');
  put(practice, 'README.md', 'start\n');
  put(practice, 'stale.txt', 'remove me\n');
  put(practice, '.gitignore', 'target/\n');
  g(practice, 'add', '-A'); g(practice, 'commit', '-q', '-m', 'start'); g(practice, 'tag', 'lesson-01-start');
  // the learner: same pom with different formatting, a different App, an extra notes file, a build output
  put(practice, 'pom.xml', '<project>\n\t<modelVersion>4.0.0</modelVersion>\n\n\t<artifactId>ledger</artifactId>\n</project>');
  put(practice, 'src/main/java/App.java', 'class App {\n    int port() { return 9090; }\n}\n');
  put(practice, 'notes.md', 'mine\n');
  put(practice, 'target/out.class', 'x');

  compare = await import('./compare.js');
  const { createApp } = await import('./app.js');
  server = await new Promise<Server>((resolve) => { const s = createApp().listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((r) => server?.close(r));
  rmSync(tmp, { recursive: true, force: true });
});

const repos = { reference, practice };
const verdicts = (r: { files: Array<{ path: string; verdict: string }> }) => Object.fromEntries(r.files.map((f) => [f.path, f.verdict]));

describe('compareLesson', () => {
  it('gives a verdict per file, ignoring formatting, check files and generated files', async () => {
    const r = await compare.compareLesson('01', repos, { listed: ['pom.xml (new)'] });
    expect(verdicts(r)).toEqual({
      'README.md': 'differs',
      'pom.xml': 'matches',
      'src/main/java/App.java': 'differs',
      'stale.txt': 'should-not-exist',
      'notes.md': 'extra',
    });
    expect(r.outcome).toBe('unknown');
    expect(JSON.stringify(r)).not.toContain('8080');
  });
  it('words the "differs" verdict by the check result', async () => {
    const pass = await compare.compareLesson('01', repos, { checks: { passed: 2, total: 2 } });
    expect(pass.outcome).toBe('alternative');
    expect(pass.labels['differs']).toMatch(/valid alternative/);
    expect(pass.summary).toMatch(/^Your work passes/);
    const fail = await compare.compareLesson('01', repos, { checks: { passed: 1, total: 2 } });
    expect(fail.outcome).toBe('not-yet');
    expect(fail.labels['differs']).toMatch(/a check fails/);
    expect(fail.summary).toMatch(/1 of 2 checks fail/);
  });
  it('reports a missing file', async () => {
    const other = path.join(tmp, 'empty-practice');
    mkdirSync(other);
    const r = await compare.compareLesson('01', { reference, practice: other });
    expect(verdicts(r)['pom.xml']).toBe('missing');
  });
  it('formats a text report for the CLI without solution code', async () => {
    const text = compare.formatCompare(await compare.compareLesson('01', repos, { checks: { passed: 2, total: 2 } }));
    expect(text).toMatch(/= pom\.xml\s+matches the solution/);
    expect(text).toMatch(/\+ notes\.md/);
    expect(text).not.toContain('8080');
  });
  it('fails clearly when the solution tag does not exist', async () => {
    await expect(compare.compareLesson('02', repos)).rejects.toThrow(/lesson-02-start does not exist/);
  });
});

describe('endpoints', () => {
  const json = async (method: string, url: string, body?: unknown) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: (await r.json()) as Record<string, unknown> & { files: Array<{ path: string; verdict: string }> } };
  };
  it('GET /compare returns verdicts and no solution code', async () => {
    const r = await json('GET', '/api/lessons/01/compare');
    expect(r.status).toBe(200);
    expect(verdicts(r.body)['pom.xml']).toBe('matches');
    expect(r.body['revealed']).toBe(false);
    expect(JSON.stringify(r.body)).not.toContain('8080');
  });
  it('POST /reveal needs a confirmation the first time, then returns both versions and a diff and records the reveal', async () => {
    expect((await json('POST', '/api/lessons/01/reveal', {})).status).toBe(400);
    const r = await json('POST', '/api/lessons/01/reveal', { confirm: true });
    expect(r.status).toBe(200);
    const files = r.body['reveal'] as Array<{ path: string; yours?: string; solution?: string; diff?: { additions: number; deletions: number; hunks: unknown[] } }>;
    const app = files.find((f) => f.path === 'src/main/java/App.java')!;
    expect(app.yours).toContain('9090');
    expect(app.solution).toContain('8080');
    expect(app.diff).toMatchObject({ additions: 1, deletions: 1 });
    expect(files.find((f) => f.path === 'pom.xml')!.diff).toBeDefined(); // formatting differs: the diff still shows it
    expect(r.body['keyNote']).toBe('Lesson 01 solution: parent POM');
    const progress = JSON.parse(readFileSync(path.join(state, 'progress.json'), 'utf8'));
    expect(progress.lessons['01'].revealedAt).toBeTruthy();
    // remembered: no confirmation needed the second time
    expect((await json('POST', '/api/lessons/01/reveal', {})).status).toBe(200);
    expect((await json('GET', '/api/lessons/01/compare')).body['revealed']).toBe(true);
  });
  it('POST /solution/apply-file writes one file, deletes a removed one, refuses check files and paths outside the repo', async () => {
    expect((await json('POST', '/api/lessons/01/solution/apply-file', { path: 'src/main/java/App.java' })).status).toBe(400);
    const r = await json('POST', '/api/lessons/01/solution/apply-file', { confirm: true, path: 'src/main/java/App.java' });
    expect(r.body).toMatchObject({ action: 'written' });
    expect(readFileSync(path.join(practice, 'src/main/java/App.java'), 'utf8')).toContain('8080');
    expect((await json('POST', '/api/lessons/01/solution/apply-file', { confirm: true, path: 'stale.txt' })).body).toMatchObject({ action: 'deleted' });
    expect(existsSync(path.join(practice, 'stale.txt'))).toBe(false);
    expect((await json('POST', '/api/lessons/01/solution/apply-file', { confirm: true, path: 'src/test/java/AppTest.java' })).status).toBe(400);
    expect((await json('POST', '/api/lessons/01/solution/apply-file', { confirm: true, path: '../outside.txt' })).status).toBe(400);
    const after = await json('GET', '/api/lessons/01/compare');
    expect(verdicts(after.body)).toMatchObject({ 'src/main/java/App.java': 'matches', 'stale.txt': 'matches' });
  });
  it('progress reports solved-unaided and revealed counts', async () => {
    const p = (await json('GET', '/api/progress')).body as unknown as { unaided: number; revealed: number };
    expect(p.revealed).toBe(1);
    expect(p.unaided).toBe(0);
  });
  it('settings are sanitised, persisted in the state folder and can be reset', async () => {
    const put1 = await json('PUT', '/api/settings', { theme: 'light', readingSize: 99, lineHeight: 1.71, readingFont: 'comic', bogus: 1 });
    const s = put1.body['settings'] as Record<string, unknown>;
    expect(s).toMatchObject({ theme: 'light', readingSize: 28, lineHeight: 1.7, readingFont: 'sans' });
    expect(s['bogus']).toBeUndefined();
    expect(JSON.parse(readFileSync(path.join(state, 'settings.json'), 'utf8')).theme).toBe('light');
    expect(((await json('GET', '/api/settings')).body['settings'] as Record<string, unknown>)['theme']).toBe('light');
    expect(((await json('POST', '/api/settings/reset')).body['settings'] as Record<string, unknown>)).toMatchObject({ theme: 'dark', readingSize: 18 });
  });
});

describe('comment-only differences, deleted files, moved-on note', () => {
  it('stripComments removes comments but keeps string literals', () => {
    expect(compare.stripComments('/** doc */\nclass A { String u = "http://x//y"; // tail\n int n; /* mid */ }', 'A.java')).toBe('\nclass A { String u = "http://x//y"; \n int n;  }');
    expect(compare.stripComments('<a><!-- note --><b>x</b></a>', 'pom.xml')).toBe('<a><b>x</b></a>');
    expect(compare.stripComments('port: 8080 # the port\nname: "a # b"\n# whole line\n', 'application.yaml')).toBe('port: 8080 \nname: "a # b"\n\n');
    expect(compare.stripComments('a -- b', 'notes.txt')).toBe('a -- b');
  });
  it('a file that differs from the solution only in comments matches, and says so', async () => {
    const ref2 = path.join(tmp, 'ref2'), prac2 = path.join(tmp, 'prac2');
    mkdirSync(ref2); g(ref2, 'init', '-q', '-b', 'main');
    put(ref2, 'gone.txt', 'x\n'); put(ref2, 'keep.txt', 'k\n');
    g(ref2, 'add', '-A'); g(ref2, 'commit', '-q', '-m', 's'); g(ref2, 'tag', 'lesson-01-start');
    put(ref2, 'src/main/java/Account.java', '/**\n * A bank account.\n */\npublic class Account {\n    private long id;   // primary key\n}\n');
    put(ref2, 'src/main/java/Other.java', 'class Other { int a = 1; }\n');
    g(ref2, 'rm', '-q', 'gone.txt');
    g(ref2, 'add', '-A'); g(ref2, 'commit', '-q', '-m', 'sol'); g(ref2, 'tag', 'lesson-01-solution');
    mkdirSync(prac2);
    put(prac2, 'src/main/java/Account.java', 'public class Account {\n  private long id;\n}\n');
    put(prac2, 'src/main/java/Other.java', 'class Other { int a = 2; } // changed\n');
    const r = await compare.compareLesson('01', { reference: ref2, practice: prac2 }, { movedOnTo: '42' });
    const by = Object.fromEntries(r.files.map((f) => [f.path, f]));
    expect(by['src/main/java/Account.java']).toMatchObject({ verdict: 'matches', detail: 'matches the solution apart from comments' });
    expect(by['src/main/java/Other.java']).toMatchObject({ verdict: 'differs' });
    expect(by['gone.txt']).toMatchObject({ verdict: 'matches', detail: 'deleted, as in the solution' });
    expect(r.note).toMatch(/moved on to lesson 42/);
    const text = compare.formatCompare(r);
    expect(text).toMatch(/Account\.java\s+matches the solution apart from comments/);
    expect(text).toMatch(/gone\.txt\s+deleted, as in the solution/);
    expect(text).toMatch(/Note: practice\/ has moved on/);
  });
});

describe('quiz option order', () => {
  it('shuffles per question, keeps every option exactly once, and maps display position to the original index', async () => {
    const { shuffleOptions, originalIndex, permutation } = await import('../../ui/src/app/lesson/shuffle.js');
    const qs = Array.from({ length: 5 }, (_, i) => ({ id: `q${i}`, options: [0, 1, 2, 3] }));
    let seed = 42; const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const order = shuffleOptions(qs, rng);
    for (const q of qs) expect([...order[q.id]].sort()).toEqual([0, 1, 2, 3]);
    expect(qs.some((q) => order[q.id][0] !== 0)).toBe(true);
    expect(originalIndex(order, 'q0', 2)).toBe(order['q0'][2]);
    expect(originalIndex(order, 'unknown', 3)).toBe(3);
    expect(permutation(4, () => 0.999)).toEqual([0, 1, 2, 3]);
    expect(permutation(1)).toEqual([0]);
  });
  it('over many draws the correct (first-listed) option lands in every position, and a retry gives a new order', async () => {
    const { shuffleOptions } = await import('../../ui/src/app/lesson/shuffle.js');
    const qs = Array.from({ length: 5 }, (_, i) => ({ id: `q${i}`, options: [0, 1, 2, 3] }));
    const positions = [0, 0, 0, 0]; const seen = new Set<string>();
    for (let n = 0; n < 400; n++) { const o = shuffleOptions(qs); seen.add(JSON.stringify(o)); for (const q of qs) positions[o[q.id].indexOf(0)]++; }
    for (const p of positions) { expect(p).toBeGreaterThan(350); expect(p).toBeLessThan(650); } // 2000 draws, 500 expected each
    expect(seen.size).toBeGreaterThan(300);
  });
  it('never leaves the first option first in every question of a multi-question quiz', async () => {
    const { shuffleOptions } = await import('../../ui/src/app/lesson/shuffle.js');
    const qs = [{ id: 'a', options: [0, 1] }, { id: 'b', options: [0, 1] }];
    let calls = 0; const rng = () => (calls++ < 2 ? 0.999 : 0); // first draw = identity for both, then swaps
    const o = shuffleOptions(qs, rng);
    expect(o['a'][0] !== 0 || o['b'][0] !== 0).toBe(true);
  });
});

describe('"solution applied" is its own state', () => {
  it('applying the whole solution marks the lesson applied (not passed) and moves Continue to the next lesson', async () => {
    const post = await fetch(`${base}/api/lessons/01/solution/apply`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm: true }) });
    expect(post.status).toBe(200);
    const p = (await (await fetch(`${base}/api/progress`)).json()) as { passed: number; applied: number; started: number; unaided: number; currentLesson: string; phases: Array<{ lessons: Array<{ id: string; status: string; applied: boolean }> }> };
    expect(p).toMatchObject({ passed: 0, applied: 1, started: 0, unaided: 0 });
    expect(p.currentLesson).toBe('02');
    expect(p.phases[0].lessons.find((l) => l.id === '01')).toMatchObject({ status: 'started', applied: true });
    const lesson = (await (await fetch(`${base}/api/lessons/01?track=0`)).json()) as { applied: boolean; revealed: boolean };
    expect(lesson).toMatchObject({ applied: true, revealed: true });
  });
});
