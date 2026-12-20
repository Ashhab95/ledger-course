// Lesson 37 check: the BUILT notifications service really runs as its own process.
// Starts dist/apps/notifications/main.(mjs|js) on a free port (PORT env), talks HTTP to it, and always stops it.
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

// From lesson 47 on the service wants a Ledger bearer token (HS256). The smoke test mints one with the development
// secret and starts the service with the same secret; before lesson 47 the header is simply ignored.
const SECRET = 'ledger-dev-only-secret-change-me-in-production-0123456789';
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const head = b64({ alg: 'HS256' }); const claims = b64({ iss: 'ledger', sub: 'alice', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600, roles: ['USER'] });
const bearer = `Bearer ${head}.${claims}.${createHmac('sha256', SECRET).update(`${head}.${claims}`).digest('base64url')}`;

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };

const dist = path.join(repoDir, 'dist/apps/notifications');
const entry = ['main.mjs', 'main.js'].map((f) => path.join(dist, f)).find(existsSync);
if (!entry) { bad('dist/apps/notifications/main.mjs not found — does the build target bundle src/main.ts into dist/apps/notifications?'); process.exit(1); }

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.unref(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
let log = '';
const child = spawn(process.execPath, [entry], { cwd: repoDir, env: { ...process.env, PORT: String(port), JWT_SECRET: SECRET }, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
const exited = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal })));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let up = false;
  for (let i = 0; i < 50 && !up && child.exitCode === null; i++) { try { up = (await fetch(`${base}/health`)).ok; } catch { await sleep(100); } }
  if (!up) { bad(`the service did not answer GET /health on port ${port} within 5 s (it must listen on process.env.PORT, default 3001). Output:\n${log}`); }
  else {
    ok(`node ${path.relative(repoDir, entry)} listens on $PORT (${port})`);
    const health = await (await fetch(`${base}/health`)).json();
    health.status === 'UP' ? ok('GET /health → { status: "UP", … }') : bad(`GET /health should answer { status: "UP" }, got ${JSON.stringify(health)}`);
    const body = { accountId: 1, type: 'TRANSFER_SENT', amount: '40.00', reference: 'LDG-SMOKE-1', message: 'You sent 40.00 to account 2', occurredAt: '2026-12-12T14:00:00Z' };
    const created = await fetch(`${base}/notifications`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: bearer }, body: JSON.stringify(body) });
    created.status === 201 ? ok('POST /notifications → 201') : bad(`POST /notifications should answer 201, got ${created.status}`);
    const list = await (await fetch(`${base}/notifications?accountId=1`, { headers: { Authorization: bearer } })).json();
    Array.isArray(list) && list.length === 1 && list[0].reference === 'LDG-SMOKE-1' && list[0].amount === '40.00' ? ok('GET /notifications?accountId=1 returns what was posted (amount still the string "40.00")') : bad(`GET /notifications?accountId=1 should return the posted notification, got ${JSON.stringify(list)}`);
    const missing = await fetch(`${base}/nope`, { headers: { Authorization: bearer } });
    missing.status === 404 && (missing.headers.get('content-type') ?? '').startsWith('application/problem+json') ? ok('unknown path → 404 application/problem+json') : bad(`GET /nope should be a 404 problem document, got ${missing.status} ${missing.headers.get('content-type')}`);
  }
} catch (e) { bad(`smoke test crashed: ${e.message}`); } finally {
  // Always stop the process: SIGTERM first (the service should close and exit by itself), SIGKILL as the safety net.
  if (child.exitCode === null) {
    child.kill('SIGTERM');
    const r = await Promise.race([exited, sleep(3000).then(() => null)]);
    if (r === null) { child.kill('SIGKILL'); await exited; bad('the service ignored SIGTERM for 3 s (handle SIGTERM: server.close(() => process.exit(0))) — it was killed'); }
    else ok('SIGTERM stops the service');
  }
}
console.log(failures === 0 ? '\nChecked: the bundle runs as its own process and honours the contract over real HTTP.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
