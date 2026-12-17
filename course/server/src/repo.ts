/**
 * Git operations against reference/ (answer key) and practice/ (learner repo) — see ARCHITECTURE.md §2.1/§2.2.
 * Everything shells out to the git CLI; nothing here rewrites learner commits.
 */
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PATHS, childEnv } from './config.js';

export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

export interface ExecResult { stdout: string; stderr: string; code: number }

export class RepoError extends Error {
  constructor(public readonly kind: 'reference-missing' | 'practice-missing' | 'tag-missing' | 'git-failed' | 'busy' | 'bad-request', message: string, public readonly detail?: string) {
    super(message);
    this.name = 'RepoError';
  }
}

export function run(cmd: string, args: string[], cwd: string, opts: { input?: string; maxBuffer?: number } = {}): Promise<ExecResult> {
  return new Promise((resolve) => {
    const child = execFile(cmd, args, { cwd, env: childEnv(), maxBuffer: opts.maxBuffer ?? 64 * 1024 * 1024, encoding: 'utf8' }, (err, stdout, stderr) => {
      const code = err && typeof (err as NodeJS.ErrnoException & { code?: number | string }).code === 'number' ? ((err as { code: number }).code) : err ? 1 : 0;
      resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? ''), code });
    });
    if (opts.input !== undefined && child.stdin) {
      child.stdin.end(opts.input);
    }
  });
}

export async function git(args: string[], cwd: string, opts: { input?: string; allowFail?: boolean } = {}): Promise<ExecResult> {
  const r = await run('git', args, cwd, { input: opts.input });
  if (r.code !== 0 && !opts.allowFail) {
    throw new RepoError('git-failed', `git ${args.slice(0, 3).join(' ')} failed in ${path.basename(cwd)}`, (r.stderr || r.stdout).trim().slice(-2000));
  }
  return r;
}

export function referencePresent(): boolean {
  return existsSync(path.join(PATHS.reference, '.git'));
}

export function practicePresent(): boolean {
  return existsSync(path.join(PATHS.practice, '.git'));
}

export async function tagExists(repoDir: string, tag: string): Promise<boolean> {
  const r = await git(['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`], repoDir, { allowFail: true });
  return r.code === 0;
}

export async function listTags(repoDir: string): Promise<string[]> {
  const r = await git(['tag', '--list', 'lesson-*'], repoDir, { allowFail: true });
  return r.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
}

export const tagStart = (nn: string) => `lesson-${nn}-start`;
export const tagSolution = (nn: string) => `lesson-${nn}-solution`;

function requireReference() {
  if (!referencePresent()) throw new RepoError('reference-missing', 'The reference repository (answer key) is not present yet. It is being built — lesson operations will work once reference/ exists.');
}
function requirePractice() {
  if (!practicePresent()) throw new RepoError('practice-missing', 'Your practice repository has not been created yet. Use "Prepare practice repo" on the dashboard (or restart with npm start).');
}

async function requireTag(repoDir: string, tag: string) {
  if (!(await tagExists(repoDir, tag))) throw new RepoError('tag-missing', `Tag ${tag} does not exist in ${path.basename(repoDir)}/ yet.`);
}

/** `git diff --name-status A B` → [{status, path, oldPath?}] (renames reported as D + A). */
export async function changedFiles(repoDir: string, a: string, b: string): Promise<Array<{ status: 'A' | 'M' | 'D'; path: string }>> {
  const r = await git(['diff', '--name-status', '--no-renames', a, b], repoDir);
  const out: Array<{ status: 'A' | 'M' | 'D'; path: string }> = [];
  for (const line of r.stdout.split('\n')) {
    const m = /^([AMDT])\t(.+)$/.exec(line.trim());
    if (!m) continue;
    const st = m[1] === 'T' ? 'M' : (m[1] as 'A' | 'M' | 'D');
    out.push({ status: st, path: m[2] });
  }
  return out;
}

async function showFile(repoDir: string, ref: string, file: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const child = spawn('git', ['show', `${ref}:${file}`], { cwd: repoDir, env: childEnv() });
    child.stdout.on('data', (d: Buffer) => chunks.push(d));
    let err = '';
    child.stderr.on('data', (d: Buffer) => { err += d.toString(); });
    child.on('close', (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new RepoError('git-failed', `git show ${ref}:${file} failed`, err))));
  });
}

async function fileMode(repoDir: string, ref: string, file: string): Promise<string | undefined> {
  const r = await git(['ls-tree', ref, '--', file], repoDir, { allowFail: true });
  const m = /^(\d{6})\s/.exec(r.stdout);
  return m?.[1];
}

async function copyFromRef(ref: string, file: string): Promise<void> {
  const data = await showFile(PATHS.reference, ref, file);
  const dest = path.join(PATHS.practice, file);
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, data);
  const mode = await fileMode(PATHS.reference, ref, file);
  if (mode === '100755') {
    const { chmodSync } = await import('node:fs');
    chmodSync(dest, 0o755);
  }
}

/** Check files are course-owned (CLAUDE.md "Check-file policy"): tests, specs and lesson check scripts. */
export function isCheckFile(file: string): boolean {
  const f = file.replace(/\\/g, '/');
  return /(^|\/)src\/test\//.test(f) || /\.spec\.(ts|mts|js|mjs)$/.test(f) || /(^|\/)checks\//.test(f) || /(^|\/)e2e\/.*\.(spec|test)\.(ts|js)$/.test(f);
}

let busy = false;
async function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  if (busy) throw new RepoError('busy', 'Another repository operation is still running. Try again in a moment.');
  busy = true;
  try {
    return await fn();
  } finally {
    busy = false;
  }
}

export interface StartResult {
  lesson: string;
  /** Ref the delta was computed from (previous lesson's solution in curriculum order, or the empty tree). */
  base: string;
  added: string[];
  patched: string[];
  overwritten: string[];
  /** Course-owned check files written over whatever was there (no .orig). */
  checkFiles: string[];
  deleted: string[];
  alreadyStarted: boolean;
  commit?: string;
  /** package.json / package-lock.json changed: `npm install` must run in practice/ before the workspace matches. */
  needsInstall?: boolean;
}

/**
 * Start lesson NN in practice/: apply the `<baseRef> → lesson-NN-start` delta from reference, where baseRef is the
 * previous lesson's solution in curriculum (phase) order — computed by the caller, never from the lesson number.
 * `git diff` compares trees, so the two refs may live on different branches of reference/.
 * Check files (src/test/**, *.spec.ts, checks/**) are course-owned → always overwritten; other NEW files are copied;
 * other MODIFIED files are patched with `git apply --3way`, falling back to overwrite + .orig backup.
 * Then commit and tag lesson-NN-start in practice.
 */
export async function startLesson(nn: string, baseRef: string): Promise<StartResult> {
  requireReference();
  requirePractice();
  const start = tagStart(nn);
  await requireTag(PATHS.reference, start);
  if (baseRef !== EMPTY_TREE && !(await tagExists(PATHS.reference, baseRef))) {
    throw new RepoError('tag-missing', `Tag ${baseRef} (the previous lesson's solution in course order) does not exist in reference/ yet, so lesson ${nn} cannot be started.`);
  }
  return exclusive(async () => {
    const result: StartResult = { lesson: nn, base: baseRef, added: [], patched: [], overwritten: [], checkFiles: [], deleted: [], alreadyStarted: false };
    if (await tagExists(PATHS.practice, start)) {
      result.alreadyStarted = true;
      return result;
    }
    const base = baseRef;
    const files = await changedFiles(PATHS.reference, base, start);
    for (const f of files) {
      if (f.status !== 'D' && isCheckFile(f.path)) {
        // check files are course-owned: always take the course's version
        await copyFromRef(start, f.path);
        result.checkFiles.push(f.path);
      } else if (f.status === 'A') {
        await copyFromRef(start, f.path);
        result.added.push(f.path);
      } else if (f.status === 'D') {
        const p = path.join(PATHS.practice, f.path);
        if (existsSync(p)) { unlinkSync(p); result.deleted.push(f.path); }
      } else {
        const patch = await git(['diff', '--binary', base, start, '--', f.path], PATHS.reference);
        const applied = await git(['apply', '--3way', '--whitespace=nowarn'], PATHS.practice, { input: patch.stdout, allowFail: true });
        if (applied.code === 0) {
          result.patched.push(f.path);
        } else {
          const dest = path.join(PATHS.practice, f.path);
          if (existsSync(dest)) renameSync(dest, `${dest}.orig`);
          await copyFromRef(start, f.path);
          result.overwritten.push(f.path);
        }
      }
    }
    await git(['add', '-A'], PATHS.practice);
    const status = await git(['status', '--porcelain'], PATHS.practice);
    if (status.stdout.trim()) {
      await git(['-c', 'user.name=Ledger Course', '-c', 'user.email=course@ledger.local', 'commit', '-q', '-m', `Lesson ${nn} start`], PATHS.practice);
    }
    await git(['tag', '-f', start], PATHS.practice);
    const head = await git(['rev-parse', '--short', 'HEAD'], PATHS.practice);
    result.commit = head.stdout.trim();
    result.needsInstall = touchesNpmManifest([...result.added, ...result.patched, ...result.overwritten, ...result.deleted]);
    return result;
  });
}

export async function resetLesson(nn: string): Promise<{ lesson: string; head: string }> {
  requirePractice();
  const start = tagStart(nn);
  await requireTag(PATHS.practice, start);
  return exclusive(async () => {
    await git(['reset', '--hard', start], PATHS.practice);
    await git(['clean', '-fd'], PATHS.practice);
    const head = await git(['rev-parse', '--short', 'HEAD'], PATHS.practice);
    return { lesson: nn, head: head.stdout.trim() };
  });
}

/** The LAST lesson after `nn` (course order) that practice/ has already started, if any: its tree no longer is lesson nn's. */
export async function movedOnTo(nn: string): Promise<string | undefined> {
  if (!practicePresent()) return undefined;
  const { orderedLessons } = await import('./curriculum.js');
  const ids = orderedLessons().map((l) => l.id);
  const at = ids.indexOf(nn);
  if (at < 0) return undefined;
  const started = new Set((await listTags(PATHS.practice)).map((t) => /^lesson-(\d+)-start$/.exec(t)?.[1]).filter(Boolean));
  for (let i = ids.length - 1; i > at; i--) if (started.has(ids[i])) return ids[i];
  return undefined;
}

/** Raw unified diff between the lesson's start and solution tags in reference (package-lock.json excluded). */
export async function solutionDiff(nn: string): Promise<string> {
  requireReference();
  await requireTag(PATHS.reference, tagStart(nn));
  await requireTag(PATHS.reference, tagSolution(nn));
  const r = await git(['diff', '--no-color', '--no-ext-diff', tagStart(nn), tagSolution(nn), '--', '.', ':(exclude)package-lock.json', ':(exclude)**/package-lock.json'], PATHS.reference);
  return r.stdout;
}

/** True when a set of changed paths includes an npm manifest: node_modules no longer matches until `npm install` runs. */
export function touchesNpmManifest(paths: string[]): boolean {
  return paths.some((p) => /(^|\/)package(-lock)?\.json$/.test(p) && !p.includes('node_modules/'));
}

export async function applySolution(nn: string): Promise<{ lesson: string; files: string[]; deleted: string[]; commit: string; needsInstall: boolean }> {
  requireReference();
  requirePractice();
  await requireTag(PATHS.reference, tagStart(nn));
  await requireTag(PATHS.reference, tagSolution(nn));
  return exclusive(async () => {
    const files = await changedFiles(PATHS.reference, tagStart(nn), tagSolution(nn));
    const copied: string[] = [];
    const deleted: string[] = [];
    for (const f of files) {
      if (f.status === 'D') {
        const p = path.join(PATHS.practice, f.path);
        if (existsSync(p)) { unlinkSync(p); deleted.push(f.path); }
      } else {
        await copyFromRef(tagSolution(nn), f.path);
        copied.push(f.path);
      }
    }
    await git(['add', '-A'], PATHS.practice);
    const status = await git(['status', '--porcelain'], PATHS.practice);
    if (status.stdout.trim()) {
      await git(['-c', 'user.name=Ledger Course', '-c', 'user.email=course@ledger.local', 'commit', '-q', '-m', `Lesson ${nn} solution applied`], PATHS.practice);
    }
    const head = await git(['rev-parse', '--short', 'HEAD'], PATHS.practice);
    return { lesson: nn, files: copied, deleted, commit: head.stdout.trim(), needsInstall: touchesNpmManifest([...copied, ...deleted]) };
  });
}

/* ------------------------------------------------------------------ first-run practice creation */

export type SetupState = 'idle' | 'preparing' | 'ready' | 'missing-reference' | 'error';
export interface SetupStatus {
  state: SetupState;
  step: string;
  log: string[];
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  referencePresent: boolean;
  practicePresent: boolean;
}

const setup: SetupStatus = { state: 'idle', step: '', log: [], referencePresent: referencePresent(), practicePresent: practicePresent() };

export function setupStatus(): SetupStatus & { prewarm: typeof prewarmStatus } {
  setup.referencePresent = referencePresent();
  setup.practicePresent = practicePresent();
  if (setup.state === 'idle' || setup.state === 'ready') setup.state = setup.practicePresent ? 'ready' : setup.referencePresent ? 'idle' : 'missing-reference';
  return { ...setup, log: setup.log.slice(-60), prewarm: { ...prewarmStatus, log: prewarmStatus.log.slice(-20) } };
}

function log(line: string) {
  setup.log.push(line.replace(/\s+$/, ''));
  if (setup.log.length > 400) setup.log.splice(0, setup.log.length - 400);
}

function streamed(cmd: string, args: string[], cwd: string): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env: childEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
    const onData = (d: Buffer) => d.toString().split('\n').filter((l) => l.trim()).forEach(log);
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', (code) => resolve(code ?? 1));
    child.on('error', (e) => { log(`! ${e.message}`); resolve(1); });
  });
}

let preparing: Promise<void> | undefined;

/** Create practice/ from reference@lesson-01-start (fresh history), tag it, then `npm install` inside it. Idempotent. */
export function ensurePractice(): Promise<void> {
  if (preparing) return preparing;
  if (practicePresent()) { setup.state = 'ready'; return Promise.resolve(); }
  if (!referencePresent()) { setup.state = 'missing-reference'; return Promise.resolve(); }
  preparing = (async () => {
    setup.state = 'preparing';
    setup.startedAt = new Date().toISOString();
    setup.error = undefined;
    setup.log = [];
    try {
      if (!(await tagExists(PATHS.reference, tagStart('01')))) {
        throw new Error('reference/ has no lesson-01-start tag yet');
      }
      setup.step = 'Copying lesson 01 start files from the answer key';
      log(`→ ${setup.step}`);
      if (existsSync(PATHS.practice)) rmSync(PATHS.practice, { recursive: true, force: true });
      mkdirSync(PATHS.practice, { recursive: true });
      const archive = await run('bash', ['-c', `git -C "${PATHS.reference}" archive --format=tar ${tagStart('01')} | tar -x -C "${PATHS.practice}"`], PATHS.root);
      if (archive.code !== 0) throw new Error(`git archive failed: ${archive.stderr}`);
      setup.step = 'Creating your git repository';
      log(`→ ${setup.step}`);
      await git(['init', '-q', '-b', 'main'], PATHS.practice);
      await git(['add', '-A'], PATHS.practice);
      await git(['-c', 'user.name=Ledger Course', '-c', 'user.email=course@ledger.local', 'commit', '-q', '-m', 'Lesson 01 start'], PATHS.practice);
      await git(['tag', tagStart('01')], PATHS.practice);
      if (existsSync(path.join(PATHS.practice, 'package.json'))) {
        setup.step = 'Installing npm dependencies (this can take a few minutes the first time)';
        log(`→ ${setup.step}`);
        const code = await streamed('npm', ['install', '--no-audit', '--no-fund', '--loglevel=info'], PATHS.practice);
        if (code !== 0) log(`! npm install exited with ${code} — you can re-run it from the IDE terminal`);
      }
      setup.state = 'ready';
      setup.step = 'Ready';
      log('✔ practice repository ready');
      // pre-warm in the background (never blocks the dashboard): Playwright's Chromium for the e2e phase.
      void prewarm();
    } catch (e) {
      setup.state = 'error';
      setup.error = e instanceof Error ? e.message : String(e);
      log(`! ${setup.error}`);
    } finally {
      setup.finishedAt = new Date().toISOString();
      preparing = undefined;
    }
  })();
  return preparing;
}

export const prewarmStatus: { state: 'idle' | 'running' | 'done' | 'error'; items: string[]; log: string[] } = { state: 'idle', items: [], log: [] };

/** Background warm-ups after the practice repo exists. Kept deliberately small (see DECISIONS.md D-P3-06). */
async function prewarm(): Promise<void> {
  if (prewarmStatus.state !== 'idle') return;
  prewarmStatus.state = 'running';
  const plog = (l: string) => { prewarmStatus.log.push(l); log(`[pre-warm] ${l}`); };
  try {
    plog('Installing Playwright Chromium (one-time, cached in ~/Library/Caches/ms-playwright)');
    const code = await streamed('npx', ['--no-install', 'playwright', 'install', 'chromium'], PATHS.root);
    if (code === 0) { prewarmStatus.items.push('playwright-chromium'); plog('✔ Playwright Chromium ready'); }
    else plog(`! playwright install exited with ${code} (lesson 40 will install it on demand)`);
    prewarmStatus.state = 'done';
  } catch (e) {
    prewarmStatus.state = 'error';
    plog(`! ${e instanceof Error ? e.message : String(e)}`);
  }
}

export function readPracticeFile(rel: string): string | undefined {
  const p = path.join(PATHS.practice, rel);
  return existsSync(p) ? readFileSync(p, 'utf8') : undefined;
}
