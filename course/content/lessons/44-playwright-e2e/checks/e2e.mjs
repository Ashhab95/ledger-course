// Lesson 44 check: run the Playwright suite through Nx and guarantee that nothing is left behind.
// The suite's three servers use dedicated ports (web 14200, API 18080, notifications 13001) — never the dev ports
// and never the course's own 4300/4310. Before: the ports must be free. After: they must be free again; anything
// still listening is killed and reported.
import { spawnSync, execFileSync } from 'node:child_process';
import net from 'node:net';

const repoDir = process.argv[2];
const PORTS = { 'ledger-web': 14200, 'ledger-api': 18080, notifications: 13001, rates: 18081 }; // rates: the second microservice, from lesson 48 on (free and unused before)
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };

const inUse = (port) => new Promise((resolve) => {
  const socket = net.connect({ port, host: '127.0.0.1' });
  socket.setTimeout(500);
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('timeout', () => { socket.destroy(); resolve(false); });
  socket.once('error', () => resolve(false));
});
const listeners = (port) => { try { return execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split('\n').filter(Boolean).map(Number); } catch { return []; } };

const busy = [];
for (const [name, port] of Object.entries(PORTS)) if (await inUse(port)) busy.push(`${port} (${name})`);
if (busy.length > 0) {
  bad(`port(s) ${busy.join(', ')} already in use — the e2e servers need them (reuseExistingServer is false on purpose). Stop whatever is listening there and run the check again.`);
  process.exit(1);
}

// --skip-nx-cache: the inferred e2e target is cacheable; a check must really drive the browser.
const run = spawnSync('npx', ['nx', 'e2e', 'ledger-web-e2e', '--skip-nx-cache', '--output-style=static'], { cwd: repoDir, stdio: 'inherit', env: { ...process.env, CI: 'true', NX_DAEMON: 'false' } });
run.status === 0 ? ok('npx nx e2e ledger-web-e2e passed') : bad(`npx nx e2e ledger-web-e2e failed (exit ${run.status}). Traces: dist/.playwright/apps/ledger-web-e2e/test-output/**/trace.zip → npx playwright show-trace <file>`);

await new Promise((r) => setTimeout(r, 1500)); // give the killed process groups a moment to release their sockets
for (const [name, port] of Object.entries(PORTS)) {
  const pids = listeners(port);
  if (pids.length === 0) { ok(`port ${port} (${name}) is free again`); continue; }
  for (const pid of pids) { try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } }
  bad(`port ${port} (${name}) was still held by pid ${pids.join(', ')} after the run — killed. Start servers only through Playwright's webServer (it kills the whole process group).`);
}
console.log(failures === 0 ? '\nChecked: one browser, three processes, started and stopped by the test run.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
