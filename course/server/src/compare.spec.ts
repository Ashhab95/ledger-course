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
    // Continue = the first lesson in reading order that is not done. A reading-only lesson before 01 (lesson 00, "the map")
    // is done once it is marked as read; it has no answer key, so every solution route refuses it.
    const { orderedLessons, lessonHasTask } = await import('./curriculum.js');
    const order = orderedLessons().map((l) => l.id);
    const reading = order.filter((id) => !lessonHasTask(id));
    expect(p.currentLesson).toBe(order.find((id) => id !== '01'));
    for (const id of reading) {
      expect((await fetch(`${base}/api/lessons/${id}/compare`)).status).toBe(409);
      expect((await fetch(`${base}/api/lessons/${id}/start`, { method: 'POST' })).status).toBe(409);
      expect((await fetch(`${base}/api/lessons/${id}/read`, { method: 'POST' })).status).toBe(200);
    }
    expect((await fetch(`${base}/api/lessons/01/read`, { method: 'POST' })).status).toBe(409); // a lesson with a task is not "read"
    const after = (await (await fetch(`${base}/api/progress`)).json()) as { passed: number; currentLesson: string };
    expect(after.passed).toBe(reading.length);
    expect(after.currentLesson).toBe(order.find((id) => id !== '01' && lessonHasTask(id)));
    expect(p.phases[0].lessons.find((l) => l.id === '01')).toMatchObject({ status: 'started', applied: true });
    const lesson = (await (await fetch(`${base}/api/lessons/01?track=0`)).json()) as { applied: boolean; revealed: boolean };
    expect(lesson).toMatchObject({ applied: true, revealed: true });
  });
});

describe('one definition of the practice and reference folders', () => {
  it('scripts/check.mjs, the server and the CLIs resolve "practice" and "reference" from the same environment variables', async () => {
    const check = await import('../../../scripts/check.mjs');
    const repos = await import('../../../scripts/lib/repos.mjs');
    const { PATHS } = await import('./config.js');
    expect(check.resolveRepo('practice')).toBe(practice);
    expect(check.resolveRepo('reference')).toBe(reference);
    expect(check.resolveRepo()).toBe(practice); // the default: the learner repo, because it exists
    expect(check.defaultRepo()).toBe('practice');
    expect(PATHS.practice).toBe(repos.practiceDir());
    expect(PATHS.reference).toBe(repos.referenceDir());
    expect(repos.practiceDir()).toBe(practice);
  });
});

describe('which files are comparable', () => {
  const ref3 = path.join(tmp, 'ref3'), prac3 = path.join(tmp, 'prac3');
  beforeAll(() => {
    // base (previous solution) → start (course delivers AppTest + a stub DriftTest) → solution (learner-written spec, test
    // resource and the finished DriftTest; AppTest untouched)
    mkdirSync(ref3); g(ref3, 'init', '-q', '-b', 'main');
    put(ref3, 'README.md', 'r\n'); put(ref3, 'src/test/java/OldTest.java', 'class OldTest {}\n');
    g(ref3, 'add', '-A'); g(ref3, 'commit', '-q', '-m', 'prev'); g(ref3, 'tag', 'lesson-00-solution');
    put(ref3, 'src/test/java/AppTest.java', 'class AppTest {}\n'); put(ref3, 'src/test/java/DriftTest.java', 'class DriftTest { /* finish me */ }\n');
    g(ref3, 'add', '-A'); g(ref3, 'commit', '-q', '-m', 'start'); g(ref3, 'tag', 'lesson-01-start');
    put(ref3, 'src/app/account.spec.ts', 'it("works", () => {});\n');
    put(ref3, 'src/test/resources/application.yaml', 'lock: 1\n');
    put(ref3, 'src/test/java/DriftTest.java', 'class DriftTest { void t() {} }\n');
    put(ref3, 'src/test/java/OldTest.java', 'class OldTest { int v = 2; }\n');
    g(ref3, 'add', '-A'); g(ref3, 'commit', '-q', '-m', 'solution'); g(ref3, 'tag', 'lesson-01-solution');
    mkdirSync(prac3);
    put(prac3, 'src/app/account.spec.ts', 'it("works", () => {});\n');
    put(prac3, 'src/test/java/DriftTest.java', 'class DriftTest { /* finish me */ }\n');
  });
  it('compares tests the learner writes; leaves out tests the course delivered with the start delta unless the lesson lists them', async () => {
    const r = await compare.compareLesson('01', { reference: ref3, practice: prac3 }, { startBase: 'lesson-00-solution', listed: ['src/test/java/DriftTest.java'] });
    const v = Object.fromEntries(r.files.map((f) => [f.path, f.verdict]));
    expect(v).toEqual({
      'src/app/account.spec.ts': 'matches',                // written by the learner (not in the start delta)
      'src/test/resources/application.yaml': 'missing',    // idem
      'src/test/java/DriftTest.java': 'differs',           // delivered as a stub, but listed in the lesson's files
      'src/test/java/OldTest.java': 'missing',             // an older test the solution changes: not delivered by THIS start
    });
    expect(v['src/test/java/AppTest.java']).toBeUndefined(); // delivered by the start delta, not listed
  });
  it('lets one learner-written test be applied, and still refuses a course-owned one', async () => {
    const opts = { startBase: 'lesson-00-solution', listed: ['src/test/java/DriftTest.java'] };
    await expect(compare.applySolutionFile('01', { reference: ref3, practice: prac3 }, 'src/test/java/DriftTest.java', opts)).resolves.toMatchObject({ action: 'written' });
    await expect(compare.applySolutionFile('01', { reference: ref3, practice: prac3 }, 'src/test/java/AppTest.java', opts)).rejects.toThrow(/course-owned check file/);
  });
  it('says so when nothing is comparable instead of "every file matches"', async () => {
    const ref4 = path.join(tmp, 'ref4'), prac4 = path.join(tmp, 'prac4');
    mkdirSync(ref4); g(ref4, 'init', '-q', '-b', 'main');
    put(ref4, 'src/test/java/T.java', 'class T {}\n'); g(ref4, 'add', '-A'); g(ref4, 'commit', '-q', '-m', 's'); g(ref4, 'tag', 'lesson-01-start');
    g(ref4, 'commit', '-q', '--allow-empty', '-m', 'sol'); g(ref4, 'tag', 'lesson-01-solution');
    mkdirSync(prac4);
    const none = await compare.compareLesson('01', { reference: ref4, practice: prac4 });
    expect(none.files).toEqual([]);
    expect(none.summary).toMatch(/judged by its checks only/);
    expect(none.summary).not.toMatch(/every file matches/);
    const pass = await compare.compareLesson('01', { reference: ref4, practice: prac4 }, { checks: { passed: 3, total: 3 } });
    expect(pass.summary).toMatch(/^Your work passes: all 3 checks pass\. This lesson is judged by its checks only/);
    expect(compare.formatCompare(pass)).toMatch(/no file of this lesson can be compared/);
  });
  it('a fresh check run is reported as fresh', async () => {
    const r = await compare.compareLesson('01', { reference: ref3, practice: prac3 }, { checks: { passed: 2, total: 2 } });
    expect(compare.formatCompare(r, '2026-12-16T10:00:00.000Z', true)).toMatch(/Checks: 2\/2 passed — run just now\./);
    expect(compare.formatCompare(r, '2026-12-16T10:00:00.000Z', true)).not.toMatch(/LAST RECORDED/);
    expect(compare.formatCompare(r, '2026-12-16T10:00:00.000Z')).toMatch(/LAST RECORDED run \(2026-12-16 10:00 UTC\)/);
  });
});

describe('a failing check always prints one clear line', () => {
  it('turns ENOENT dumps and shell "No such file" lines into a plain sentence', async () => {
    const { cleanOutput } = await import('../../../scripts/check.mjs');
    const dump = ['<ref *1> Error: spawnSync ./mvnw ENOENT', '    at Object.spawnSync (node:internal/child_process:1120:20)', '    at file:///x/checks/pom-structure.mjs:9:3 {', '  errno: -2,', "  code: 'ENOENT',", "  syscall: 'spawnSync ./mvnw',", "  path: './mvnw',", "  spawnargs: [ '-q' ],", '  error: [Circular *1],', '  status: null', '}', '', 'Node.js v24.22.2'].join('\n');
    expect(cleanOutput(dump)).toBe('./mvnw was not found: it does not exist yet (or is not executable) in the folder this check runs in');
    expect(cleanOutput('bash: line 1: ./mvnw: No such file or directory')).toBe('./mvnw was not found: it does not exist yet (or is not executable) in the folder this check runs in');
  });
  it('explains which silent shell condition failed', async () => {
    const { explainSilentFailure } = await import('../../../scripts/check.mjs');
    const dir = path.join(tmp, 'silent'); mkdirSync(dir);
    const cmd = "test -x mvnw && test -f mvnw.cmd && grep -q 'apache-maven-3.9.15' .mvn/wrapper/maven-wrapper.properties && ./mvnw -v 2>/dev/null | grep -q 'Apache Maven 3.9.15'";
    expect(explainSilentFailure(cmd, dir, 1)).toMatch(/^mvnw does not exist yet in /);
    put(dir, 'mvnw', '#!/bin/sh\n');
    expect(explainSilentFailure(cmd, dir, 1)).toMatch(/^mvnw in .* is not executable$/);
    execFileSync('chmod', ['+x', path.join(dir, 'mvnw')]);
    expect(explainSilentFailure(cmd, dir, 1)).toMatch(/^mvnw\.cmd does not exist yet/);
    put(dir, 'mvnw.cmd', ''); put(dir, '.mvn/wrapper/maven-wrapper.properties', 'distributionUrl=apache-maven-3.9.9\n');
    expect(explainSilentFailure(cmd, dir, 1)).toMatch(/maven-wrapper\.properties in .* does not contain "apache-maven-3\.9\.15"/);
    put(dir, '.mvn/wrapper/maven-wrapper.properties', 'distributionUrl=apache-maven-3.9.15\n');
    expect(explainSilentFailure(cmd, dir, 1)).toMatch(/^this condition is not met yet \(it printed nothing\): {2}\.\/mvnw -v/);
    expect(explainSilentFailure('test -f pom.xml && test -f ledger-app/pom.xml', dir, 1)).toMatch(/^pom\.xml does not exist yet/);
  });
});

describe('compare scope and npm manifests', () => {
  it('lists "extra" files only while practice/ is at this lesson, and never a file the solution tree has', async () => {
    const here = await compare.compareLesson('01', repos, {});
    expect(here.files.filter((f) => f.verdict === 'extra').map((f) => f.path)).toEqual(['notes.md']);
    put(practice, 'package-lock.json', '{ "mine": true }\n'); // exists in the solution tree (generated): never "extra"
    const again = await compare.compareLesson('01', repos, {});
    expect(again.files.some((f) => f.path === 'package-lock.json')).toBe(false);
    const later = await compare.compareLesson('01', repos, { movedOnTo: '41' });
    expect(later.files.filter((f) => f.verdict === 'extra')).toEqual([]);
    expect(later.note).toMatch(/Only lesson 01's own files are compared/);
    expect(later.files.length).toBeGreaterThan(0);
  });
  it('flags steps that change package.json or package-lock.json', async () => {
    const { touchesNpmManifest } = await import('./repo.js');
    expect(touchesNpmManifest(['apps/x/src/a.ts', 'package.json'])).toBe(true);
    expect(touchesNpmManifest(['package-lock.json'])).toBe(true);
    expect(touchesNpmManifest(['libs/ui/package.json'])).toBe(true);
    expect(touchesNpmManifest(['apps/x/project.json', 'node_modules/a/package.json', 'tsconfig.base.json'])).toBe(false);
  });
});
