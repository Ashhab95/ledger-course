// Lesson 45 check: the jar built by `nx run ledger-api:package-prod` is ONE artifact that serves the Angular app
// and the API, and starts in the prod profile by itself. Inspects the jar, then really runs it on a free port with
// a temp data directory, and always stops it.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const target = path.join(repoDir, 'apps/ledger-api/ledger-app/target');
// The newest ledger-app-*.jar: after lesson 46 changes the version, older jars may still sit in target/.
const jar = existsSync(target) ? readdirSync(target).filter((f) => /^ledger-app-.*\.jar$/.test(f) && !/(sources|javadoc)\.jar$/.test(f)).map((f) => path.join(target, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] : undefined;
if (!jar) { bad('no apps/ledger-api/ledger-app/target/ledger-app-*.jar — run npx nx run ledger-api:package-prod'); process.exit(1); }
const unzip = (...args) => execFileSync('unzip', args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).toString();
const listing = unzip('-Z1', jar).split('\n');
const has = (entry) => listing.includes(entry);
has('BOOT-INF/classes/static/index.html') ? ok('jar contains BOOT-INF/classes/static/index.html (the Angular bundle was copied in)') : bad('BOOT-INF/classes/static/index.html is not in the jar — the prod Maven profile must copy dist/apps/ledger-web/browser into ${project.build.outputDirectory}/static before the package phase (and ledger-web must be built first)');
listing.some((e) => /^BOOT-INF\/classes\/static\/main-.*\.js$/.test(e)) ? ok('…with the hashed main-*.js bundle') : bad('no BOOT-INF/classes/static/main-*.js in the jar');
has('BOOT-INF/classes/application-prod.yaml') ? ok('jar contains application-prod.yaml') : bad('application-prod.yaml is not in the jar');
if (has('BOOT-INF/classes/application.yaml')) {
  const yaml = unzip('-p', jar, 'BOOT-INF/classes/application.yaml');
  !/@activated\.profile@/.test(yaml) ? ok('application.yaml was filtered (no literal @activated.profile@ left)') : bad('application.yaml in the jar still contains @activated.profile@ — resource filtering did not run on it');
  /default:\s*['"]?prod['"]?/.test(yaml) ? ok("spring.profiles.default is 'prod' in this jar (set by the Maven profile at build time)") : bad("the jar's application.yaml should say spring.profiles.default: 'prod' — build with -Pprod and filter @activated.profile@");
} else bad('application.yaml is not in the jar');

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.unref(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const port = await freePort();
const deadPort = await freePort(); // nothing listens here: the "notifications service" of this run is down on purpose
const dataDir = mkdtempSync(path.join(os.tmpdir(), 'ledger-jar-'));
const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
let log = '';
// No --spring.profiles.active: the jar must pick prod by itself.
const child = spawn(java, ['-jar', jar, `--server.port=${port}`, `--ledger.data-dir=${dataDir}`, `--ledger.notifications.base-url=http://127.0.0.1:${deadPort}`], {
  cwd: dataDir, env: { ...process.env, LEDGER_SECURITY_JWT_SECRET: 'smoke-test-secret-0123456789-abcdefghijklmnopqrstuvwxyz' }, stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
const exited = new Promise((resolve) => child.on('exit', resolve));
const base = `http://127.0.0.1:${port}`;
try {
  let up = false;
  for (let i = 0; i < 120 && !up && child.exitCode === null; i++) { try { up = (await fetch(`${base}/api/bank`)).ok; } catch { await sleep(500); } }
  if (!up) bad(`the jar did not answer GET /api/bank within 60 s. Last output:\n${log.split('\n').slice(-25).join('\n')}`);
  else {
    ok(`java -jar ${path.basename(jar)} started on a free port (${port}) without --spring.profiles.active`);
    /profile[s]? .*"prod"|default profile[s]?: "prod"/.test(log) ? ok('the log shows the prod profile in charge') : bad('the startup log does not mention the "prod" profile — is spring.profiles.default filtered into application.yaml?');
    existsSync(path.join(dataDir, 'ledger.mv.db')) ? ok('the file database ledger.mv.db was created in ledger.data-dir') : bad(`no ledger.mv.db in ${dataDir} — the prod profile must use jdbc:h2:file:\${ledger.data-dir:./data}/ledger`);
    const html = async (p) => { const r = await fetch(`${base}${p}`, { headers: { Accept: 'text/html' } }); return { status: r.status, text: await r.text() }; };
    const root = await html('/');
    root.status === 200 && /<ledger-root/.test(root.text) ? ok('GET / → the Angular index.html') : bad(`GET / should serve index.html, got ${root.status}`);
    for (const route of ['/login', '/accounts/1', '/transfer']) { const r = await html(route); r.status === 200 && /<ledger-root/.test(r.text) ? ok(`GET ${route} → index.html (deep link forwarded)`) : bad(`GET ${route} should answer with index.html (SpaForwardController), got ${r.status}`); }
    const main = listing.find((e) => /^BOOT-INF\/classes\/static\/main-.*\.js$/.test(e));
    if (main) { const r = await fetch(`${base}/${path.basename(main)}`); r.status === 200 ? ok(`GET /${path.basename(main)} → 200 (static bundle is public)`) : bad(`GET /${path.basename(main)} → ${r.status}: the SPA's files must be permitted in SecurityConfig`); }
    const bank = await (await fetch(`${base}/api/bank`)).json();
    bank.bankName && !/\(dev\)/.test(bank.bankName) ? ok(`GET /api/bank → ${JSON.stringify(bank.bankName)} (not the dev profile)`) : bad(`GET /api/bank answered ${JSON.stringify(bank)} — the dev profile seems active`);
    (await fetch(`${base}/api/accounts`)).status === 401 ? ok('GET /api/accounts without a token → 401 (the API is still locked)') : bad('GET /api/accounts without a token must stay 401');
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'alice', password: 'password' }) });
    login.status === 200 ? ok('alice can log in (migrations ran on the file database)') : bad(`POST /api/auth/login → ${login.status}`);
    // Lesson 50: /notify/** is for logged-in users; alice's token goes with the request (ignored before lesson 50).
    const token = login.status === 200 ? (await login.json()).accessToken : '';
    const gateway = await fetch(`${base}/notify/health`, { headers: { Authorization: `Bearer ${token}` } });
    gateway.status === 502 ? ok('GET /notify/health with the notifications service down → 502 (the jar forwards /notify/** itself)') : bad(`GET /notify/health should be forwarded to the notifications service (502 here, because none is running); got ${gateway.status}`);
  }
} catch (e) { bad(`smoke test crashed: ${e.message}`); } finally {
  if (child.exitCode === null) { child.kill('SIGTERM'); const r = await Promise.race([exited, sleep(10000).then(() => 'timeout')]); if (r === 'timeout') { child.kill('SIGKILL'); await exited; } }
  rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures === 0 ? '\nChecked: one jar, the whole web application.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
