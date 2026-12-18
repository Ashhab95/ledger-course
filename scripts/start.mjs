#!/usr/bin/env node
// `npm start` — the single entry point for the Ledger course.
//   1. Node guard (re-exec under nvm Node 24 if the current Node is unsupported)
//   2. Environment (JAVA_HOME like scripts/env.sh, nvm Node first on PATH, CI=true)
//   3. Install node_modules / build course/ui/dist if missing
//   4. Start the helper server (which creates practice/ on first run and spawns code-server)
//   5. Open the browser on lesson 01 (first run) or the dashboard
//   6. Print a one-screen summary; Ctrl+C stops everything
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UI_DIR = path.join(ROOT, 'course', 'ui');
const UI_DIST = path.join(UI_DIR, 'dist', 'ui', 'browser', 'index.html');
const SERVER = path.join(ROOT, 'course', 'server', 'src', 'main.ts');
const PROGRESS = path.join(ROOT, '.course-state', 'progress.json');
const PORT = Number(process.env.LEDGER_PORT ?? 4300);
const IDE_PORT = Number(process.env.LEDGER_IDE_PORT ?? 4310);
const NO_OPEN = process.argv.includes('--no-open') || process.env.LEDGER_NO_OPEN === '1';

const c = {
  dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`, cyan: (s) => `\x1b[36m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`,
};
const log = (msg) => console.log(`${c.dim('›')} ${msg}`);

// ---------------------------------------------------------------- 1. Node guard
function nvmNode24() {
  const base = path.join(homedir(), '.nvm', 'versions', 'node');
  if (!existsSync(base)) return undefined;
  const v = readdirSync(base).filter((d) => d.startsWith('v24.')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1);
  return v ? path.join(base, v, 'bin', 'node') : undefined;
}
function nodeSupported(version) {
  const [maj, min] = version.split('.').map(Number);
  if (maj === 22) return min >= 22;
  return maj === 24 || maj === 26;
}
if (!nodeSupported(process.versions.node) && !process.env.LEDGER_REEXEC) {
  const alt = nvmNode24();
  if (alt && alt !== process.execPath) {
    log(`Node ${process.versions.node} is not supported by Angular 22 — re-running under ${c.cyan(alt)}`);
    const r = spawnSync(alt, [fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, LEDGER_REEXEC: '1' } });
    process.exit(r.status ?? 1);
  }
  console.error(c.red(`\nNode ${process.versions.node} is not supported. This course needs Node 22.22+, 24 or 26 (LTS).`));
  console.error(`Install Node 24 LTS with nvm:\n  ${c.cyan('curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash')}\n  ${c.cyan('nvm install 24 && nvm use 24')}\nthen run ${c.cyan('npm start')} again.\n`);
  process.exit(1);
}

// ---------------------------------------------------------------- 2. environment (mirrors scripts/env.sh)
function pickJavaHome() {
  if (process.env.JAVA_HOME && existsSync(path.join(process.env.JAVA_HOME, 'bin', 'java'))) return process.env.JAVA_HOME;
  for (const cand of [
    '/opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home',
    '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
    '/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home',
  ]) if (existsSync(path.join(cand, 'bin', 'java'))) return cand;
  for (const v of ['25', '21']) {
    const r = spawnSync('/usr/libexec/java_home', ['-v', v], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  }
  const r = spawnSync('/usr/libexec/java_home', [], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : undefined;
}
const env = { ...process.env, CI: 'true', NX_DAEMON: process.env.NX_DAEMON ?? 'false', LEDGER_ROOT: ROOT, LEDGER_NODE_READY: '1' };
const nodeBin = path.dirname(process.execPath);
env.PATH = `${nodeBin}:${env.PATH ?? ''}`;
const javaHome = pickJavaHome();
if (javaHome) { env.JAVA_HOME = javaHome; env.PATH = `${path.join(javaHome, 'bin')}:${env.PATH}`; }

function javaVersion() {
  if (!javaHome) return undefined;
  const r = spawnSync(path.join(javaHome, 'bin', 'java'), ['-version'], { encoding: 'utf8' });
  const m = /version "([^"]+)"/.exec(r.stderr || r.stdout || '');
  return m?.[1];
}

// ---------------------------------------------------------------- spinner
function spinner(text) {
  const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  let i = 0; let current = text;
  const tty = process.stdout.isTTY;
  const timer = tty ? setInterval(() => { process.stdout.write(`\r${c.cyan(frames[i = (i + 1) % frames.length])} ${current}\x1b[K`); }, 80) : undefined;
  if (!tty) console.log(`… ${text}`);
  return {
    update(t) { current = t; if (!tty) console.log(`… ${t}`); },
    stop(finalText, ok = true) { if (timer) clearInterval(timer); if (tty) process.stdout.write(`\r${ok ? c.green('✔') : c.red('✘')} ${finalText}\x1b[K\n`); else console.log(`${ok ? '✔' : '✘'} ${finalText}`); },
  };
}

function run(cmd, args, cwd, label) {
  const sp = spinner(label);
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.status !== 0) {
    sp.stop(`${label} — failed`, false);
    console.error(c.dim((r.stdout || '').split('\n').slice(-20).join('\n')));
    console.error(c.red((r.stderr || '').split('\n').slice(-30).join('\n')));
    process.exit(r.status ?? 1);
  }
  sp.stop(label);
}

// ---------------------------------------------------------------- 3. install / build
console.log(`\n${c.bold('Ledger course')} ${c.dim('— one bank app, the whole stack')}\n`);
log(`Node ${process.versions.node} · ${javaHome ? `Java ${javaVersion() ?? '?'} ${c.dim(`(${javaHome})`)}` : c.yellow('no JDK found — Spring lessons need JDK 21+')}`);

if (!existsSync(path.join(ROOT, 'node_modules', 'express'))) run('npm', ['install', '--no-audit', '--no-fund'], ROOT, 'Installing course dependencies');
if (!existsSync(UI_DIST)) {
  if (!existsSync(path.join(UI_DIR, 'node_modules', '@angular', 'cli'))) run('npm', ['install', '--no-audit', '--no-fund'], UI_DIR, 'Installing course UI dependencies (first run)');
  run('npx', ['ng', 'build'], UI_DIR, 'Building the course UI (first run)');
}

// ---------------------------------------------------------------- 4. server (it creates practice/ and spawns code-server)
const firstRun = !existsSync(PROGRESS);
const practiceExists = existsSync(path.join(ROOT, 'practice', '.git'));
const referenceExists = existsSync(path.join(ROOT, 'reference', '.git'));

// a pid file left by a crashed run must never be acted on
try { rmSync(path.join(process.env.LEDGER_STATE_DIR ? path.resolve(process.env.LEDGER_STATE_DIR) : path.join(ROOT, '.course-state'), 'ide.pid'), { force: true }); } catch { /* ignore */ }

const server = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), SERVER], {
  cwd: ROOT, env: { ...env, LEDGER_PARENT_PIPE: '1' }, stdio: ['pipe', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; if (process.env.LEDGER_VERBOSE) process.stdout.write(d); });
server.stderr.on('data', (d) => { serverLog += d; if (process.env.LEDGER_VERBOSE) process.stderr.write(d); });
server.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(c.red(`\nThe helper server exited (code ${code}).`));
    console.error(c.dim(serverLog.split('\n').slice(-30).join('\n')));
    process.exit(code ?? 1);
  }
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${c.dim('Stopping the course (server + code-server)…')}`);
  // The server stops code-server's whole process tree (SIGTERM, SIGKILL after 3 s) and then exits. Wait for that; if it
  // does not come, kill the server and the IDE's process group ourselves so nothing is left running.
  server.once('exit', () => { killIdeGroup(); process.exit(0); });
  server.kill('SIGTERM');
  setTimeout(() => { try { server.kill('SIGKILL'); } catch { /* gone */ } killIdeGroup(); process.exit(0); }, 8000);
}
/** Last resort: the helper server records code-server's process-group id in <state>/ide.pid and removes it after a clean stop. */
function killIdeGroup() {
  const file = path.join(process.env.LEDGER_STATE_DIR ? path.resolve(process.env.LEDGER_STATE_DIR) : path.join(ROOT, '.course-state'), 'ide.pid');
  try {
    const pid = Number(readFileSync(file, 'utf8'));
    if (pid > 1) { try { process.kill(-pid, 'SIGKILL'); } catch { /* gone */ } }
    rmSync(file, { force: true });
  } catch { /* no file: the IDE was stopped cleanly or never started */ }
}
process.on('exit', () => { if (!shuttingDown) killIdeGroup(); });
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url, timeoutMs = 1500) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const r = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    return r.ok ? await r.json() : undefined;
  } catch { return undefined; }
}

const base = `http://127.0.0.1:${PORT}`;
{
  const sp = spinner('Starting the helper server');
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    if (await getJson(`${base}/api/health`)) break;
    if (server.exitCode !== null) break;
    await sleep(250);
  }
  if (server.exitCode !== null) { sp.stop('Helper server failed to start', false); process.exit(1); }
  sp.stop(`Helper server ready on ${c.cyan(`http://localhost:${PORT}`)}`);
}

// practice/ creation (first run) — poll the server's setup status so the terminal mirrors the UI
if (!practiceExists) {
  if (referenceExists) {
    const sp = spinner('Preparing your practice repo (copy of the answer key at lesson 01)');
    for (;;) {
      const st = await getJson(`${base}/api/setup/status`);
      if (!st) { await sleep(500); continue; }
      if (st.state === 'preparing') sp.update(`Preparing your practice repo — ${st.step}`);
      else if (st.state === 'ready') { sp.stop('Practice repo ready at practice/'); break; }
      else if (st.state === 'error') { sp.stop(`Practice repo could not be prepared: ${st.error}`, false); break; }
      else { sp.stop('Practice repo not prepared yet (use the dashboard button)', false); break; }
      await sleep(700);
    }
  } else {
    log(c.yellow('reference/ (answer key) is not present yet — lessons are readable, but the practice repo and checks wait for it.'));
  }
}

// code-server
{
  const sp = spinner('Starting the embedded IDE (code-server)');
  const t0 = Date.now();
  let st;
  while (Date.now() - t0 < 75000) {
    st = await getJson(`${base}/api/ide/status`);
    if (st && (st.ready || !st.enabled || !st.installed || (st.lastError && !st.running))) break;
    await sleep(500);
  }
  if (st?.ready) sp.stop(`IDE ready on ${c.cyan(`http://127.0.0.1:${IDE_PORT}`)} ${c.dim('(embedded in the course UI)')}`);
  else sp.stop(`IDE not available: ${st?.lastError ?? 'unknown'} — the build panel still works; use "Open in VS Code"`, false);
}

// ---------------------------------------------------------------- 5. open the browser
const route = firstRun ? '/lesson/01' : '/';
const url = `http://localhost:${PORT}${route}`;
if (!NO_OPEN) {
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  spawn(opener, [url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

// ---------------------------------------------------------------- 6. summary
let progress = {};
try { progress = JSON.parse(readFileSync(PROGRESS, 'utf8')); } catch { /* first run */ }
const passed = Object.values(progress.lessons ?? {}).filter((l) => l.status === 'passed').length;
console.log(`
${c.bold('Ready.')}
  Course UI      ${c.cyan(`http://localhost:${PORT}`)}   ${c.dim(NO_OPEN ? (firstRun ? '→ open it in your browser; lesson 01 is first' : `→ open it in your browser; continue at lesson ${progress.currentLesson ?? '01'} (${passed} passed)`) : firstRun ? '→ opening lesson 01' : `→ continue at lesson ${progress.currentLesson ?? '01'} (${passed} passed)`)}
  Embedded IDE   ${c.cyan(`http://127.0.0.1:${IDE_PORT}`)}   ${c.dim('code-server on practice/')}
  Your code      ${c.cyan(path.join(ROOT, 'practice'))}
  Answer key     ${c.cyan(path.join(ROOT, 'reference'))}   ${c.dim('tags lesson-NN-start / lesson-NN-solution')}

  CLI            ${c.dim('npm run check -- NN')}   run one lesson's checks on your code · npm run lesson -- --help
  Logs           ${c.dim('.course-state/logs/')}
  Stop           ${c.dim('Ctrl+C')} ${c.dim('(stops the server and code-server)')}
`);
