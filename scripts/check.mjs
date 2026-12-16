#!/usr/bin/env node
// Run one lesson's checks (course/content/lessons/<slug>/checks.json) against a repo.
//
//   node scripts/check.mjs <NN> [--repo practice|reference|/abs/path] [--json] [--only <checkId>]
//
// --repo defaults to practice/ (YOUR code) when it exists, else to reference/ (the answer key). Internal callers that
// grade the answer key (scripts/verify-all.sh, scripts/ref-tag.sh) always pass --repo reference explicitly.
//
// Also importable:  import { loadLesson, runChecks } from './check.mjs'
// Each check: { id, title, cwd?, cmd, timeoutSec? }  — cmd runs with bash after `source scripts/env.sh`,
// with env LEDGER_ROOT, REPO_DIR, LESSON_DIR, LESSON_ID available (so checks can call node $LESSON_DIR/checks/x.mjs).
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { practiceDir, practiceExists, resolveRepo as resolveRepoDir } from './lib/repos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'course', 'content');

export function loadCurriculum() {
  return JSON.parse(readFileSync(path.join(CONTENT, 'curriculum.json'), 'utf8'));
}

export function loadLesson(id) {
  const nn = String(id).padStart(2, '0');
  const cur = loadCurriculum();
  const meta = cur.lessons[nn];
  if (!meta) throw new Error(`Unknown lesson ${nn}`);
  const dir = path.join(CONTENT, 'lessons', meta.slug);
  const checksFile = path.join(dir, 'checks.json');
  if (!existsSync(checksFile)) throw new Error(`No checks.json for lesson ${nn} at ${checksFile}`);
  const checks = JSON.parse(readFileSync(checksFile, 'utf8')).checks;
  return { id: nn, ...meta, dir, checks };
}

/** practice (the learner repo, wherever LEDGER_PRACTICE_DIR puts it) when it exists, otherwise the answer key. */
export function defaultRepo() {
  return practiceExists() ? 'practice' : 'reference';
}

/**
 * A check script that lets a child-process error escape prints Node's whole uncaught-exception dump (internal frames,
 * the source excerpt, a Buffer-filled error object, file: URLs with %20). The learner needs the one line that says what
 * failed and the tool's own messages, so the dump is reduced to that. What the check grades is unchanged.
 */
export function cleanOutput(out) {
  const lines = out.split('\n');
  const kept = [];
  let inErrorObject = false;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (inErrorObject) { if (/^\}\s*$/.test(ln)) inErrorObject = false; continue; }
    if (/^node:internal\/[\w/.-]+:\d+\s*$/.test(ln) || /^file:\/\/\S+:\d+\s*$/.test(ln)) {
      // "node:internal/errors:986" + source excerpt + caret line + blank line
      while (i + 1 < lines.length && !/^\S*Error\b|^\w*Error:/.test(lines[i + 1]) && lines[i + 1].trim() !== '' ) i++;
      continue;
    }
    const frame = (x) => /^\s+at (async )?[^()]*\(?(node:|file:|\/)[^\s)]*:\d+(:\d+)?\)?/.test(x);
    if (/^\s*\^+\s*$/.test(ln)) continue;
    if (/^Node\.js v\d/.test(ln)) continue;
    const FIELD = /^\s+(status|signal|output|pid|stdout|stderr|errno|code|syscall|path|spawnargs|error|cmd): /;
    if (FIELD.test(ln)) { continue; }
    if (/\{\s*$/.test(ln) && FIELD.test(lines[i + 1] ?? '')) { if (!frame(ln)) kept.push(ln.replace(/\s*\{\s*$/, '').replace(/^(?:Uncaught )?Error: spawn(?:Sync)? (\S+) ENOENT$/, '$1 was not found: it does not exist yet (or is not executable) in the folder this check runs in').replace(/^(?:Uncaught )?Error: Command failed: /, 'Command failed: ')); inErrorObject = true; continue; }
    if (frame(ln)) continue;
    kept.push(ln.replace(/^(?:Uncaught )?Error: spawn(?:Sync)? (\S+) ENOENT\s*\{?\s*$/, '$1 was not found: it does not exist yet (or is not executable) in the folder this check runs in').replace(/^(?:Uncaught )?Error: Command failed: /, 'Command failed: ').replace(/file:\/\/(\/[^\s:)]+)/g, (_m, p1) => { try { return decodeURI(p1); } catch { return p1; } }));
  }
  return kept.filter((l, i, a) => !(l.trim() === '' && (a[i - 1] ?? '').trim() === '')).join('\n').trim();
}

export function resolveRepo(repo = defaultRepo()) {
  return resolveRepoDir(repo);
}

function runOne(check, { repoDir, lessonDir, lessonId }) {
  return new Promise((resolve) => {
    const cwd = path.join(repoDir, check.cwd ?? '.');
    const started = Date.now();
    const timeoutMs = (check.timeoutSec ?? 600) * 1000;
    const script = `source "${ROOT}/scripts/env.sh"\n${check.cmd}`;
    const child = spawn('bash', ['-c', script], {
      cwd,
      env: { ...process.env, LEDGER_ROOT: ROOT, REPO_DIR: repoDir, LESSON_DIR: lessonDir, LESSON_ID: lessonId, FORCE_COLOR: '0', NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const cap = (d) => { out += d.toString(); if (out.length > 200_000) out = out.slice(-150_000); };
    child.stdout.on('data', cap);
    child.stderr.on('data', cap);
    const timer = setTimeout(() => { child.kill('SIGKILL'); out += `\n[check timed out after ${check.timeoutSec ?? 600}s]`; }, timeoutMs);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const status = signal === 'SIGKILL' ? 'timeout' : code === 0 ? 'pass' : 'fail';
      resolve({ id: check.id, title: check.title, status, exitCode: code, durationMs: Date.now() - started, output: cleanOutput(out).split('\n').slice(-80).join('\n') });
    });
  });
}

export async function runChecks({ lesson, repoDir, onEvent = () => {}, only }) {
  const results = [];
  const checks = only ? lesson.checks.filter((c) => c.id === only) : lesson.checks;
  for (const check of checks) {
    onEvent({ type: 'start', id: check.id, title: check.title });
    const r = await runOne(check, { repoDir, lessonDir: lesson.dir, lessonId: lesson.id });
    results.push(r);
    onEvent({ type: 'result', ...r });
  }
  const passed = results.filter((r) => r.status === 'pass').length;
  const summary = { type: 'done', lesson: lesson.id, passed, failed: results.length - passed, total: results.length, results };
  onEvent(summary);
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const id = args.find((a) => /^\d{1,2}$/.test(a));
  const USAGE = `usage: npm run check -- <NN> [--repo practice|reference|<path>] [--only <checkId>] [--json]\n\nRuns lesson NN's checks. By default they run against practice/ (your code); --repo reference runs them against\nthe answer key. Exit code 0 = every check passed. Progress in the course app is not changed.`;
  if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); process.exit(0); }
  if (!id) { console.error(USAGE); process.exit(2); }
  const repo = args.includes('--repo') ? args[args.indexOf('--repo') + 1] : defaultRepo();
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined;
  const json = args.includes('--json');
  const lesson = loadLesson(id);
  const repoDir = resolveRepo(repo);
  const summary = await runChecks({
    lesson, repoDir, only,
    onEvent: (e) => {
      if (json) return;
      if (e.type === 'start') process.stdout.write(`  … ${e.title}`);
      if (e.type === 'result') {
        const icon = e.status === 'pass' ? '✔' : e.status === 'timeout' ? '⏱' : '✘';
        process.stdout.write(`\r  ${icon} ${e.title} (${(e.durationMs / 1000).toFixed(1)}s)\n`);
        if (e.status !== 'pass') console.log(e.output.split('\n').map((l) => '      ' + l).join('\n'));
      }
    },
  });
  if (json) console.log(JSON.stringify(summary, null, 2));
  else console.log(`\nLesson ${lesson.id} — ${summary.passed}/${summary.total} checks passed (${repo === 'practice' ? `your code in ${practiceDir().startsWith(ROOT + path.sep) ? path.relative(ROOT, practiceDir()) + '/' : practiceDir()}` : repo === 'reference' ? 'reference/, the answer key' : repo})`);
  process.exit(summary.failed === 0 ? 0 : 1);
}
