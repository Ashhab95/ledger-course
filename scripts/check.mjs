#!/usr/bin/env node
// Run one lesson's checks (course/content/lessons/<slug>/checks.json) against a repo.
//
//   node scripts/check.mjs <NN> [--repo reference|practice|/abs/path] [--json] [--only <checkId>]
//
// Also importable:  import { loadLesson, runChecks } from './check.mjs'
// Each check: { id, title, cwd?, cmd, timeoutSec? }  — cmd runs with bash after `source scripts/env.sh`,
// with env LEDGER_ROOT, REPO_DIR, LESSON_DIR, LESSON_ID available (so checks can call node $LESSON_DIR/checks/x.mjs).
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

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

export function resolveRepo(repo = 'reference') {
  if (repo === 'reference' || repo === 'practice') return path.join(ROOT, repo);
  return path.resolve(repo);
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
      resolve({ id: check.id, title: check.title, status, exitCode: code, durationMs: Date.now() - started, output: out.trim().split('\n').slice(-80).join('\n') });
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
  if (!id) { console.error('usage: node scripts/check.mjs <NN> [--repo reference|practice|path] [--json] [--only id]'); process.exit(2); }
  const repo = args.includes('--repo') ? args[args.indexOf('--repo') + 1] : 'reference';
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
  else console.log(`\nLesson ${lesson.id} — ${summary.passed}/${summary.total} checks passed (${repo})`);
  process.exit(summary.failed === 0 ? 0 : 1);
}
