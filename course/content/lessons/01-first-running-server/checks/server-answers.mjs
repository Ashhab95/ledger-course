// Lesson 01 / 02 check: the application really starts and answers HTTP.
//   node server-answers.mjs <apps/ledger-api> maven   → ./mvnw … spring-boot:run        (lesson 01)
//   node server-answers.mjs <apps/ledger-api> jar     → java -jar ledger-app/target/ledger-app-*.jar   (lesson 02)
// Starts the server on a FREE port (never 8080: your own server may be running there), waits until it answers,
// reads the answer, and always stops the server again (the whole process group).
// Global across lesson states: later lessons add modules, security and pages, so "/" may answer something other than 404.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const [, , apiDir, mode = 'maven'] = process.argv;
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.unref(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const listening = (port) => new Promise((resolve) => { const s = net.connect({ port, host: '127.0.0.1' }); s.setTimeout(400); s.once('connect', () => { s.destroy(); resolve(true); }); s.once('timeout', () => { s.destroy(); resolve(false); }); s.once('error', () => resolve(false)); });

const port = await freePort();
let command; let args;
if (mode === 'jar') {
  const target = path.join(apiDir, 'ledger-app/target');
  const jar = existsSync(target) ? readdirSync(target).filter((f) => /^ledger-app-.*\.jar$/.test(f)).map((f) => path.join(target, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] : undefined;
  if (!jar) { bad('no ledger-app/target/ledger-app-*.jar — run ./mvnw package first'); process.exit(1); }
  command = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
  args = ['-jar', jar, `--server.port=${port}`];
  console.log(`  > java -jar ${path.relative(apiDir, jar)} --server.port=${port}`);
} else {
  // From lesson 08 on the application has sibling modules it depends on: -am builds them first.
  const alsoMake = existsSync(path.join(apiDir, 'ledger-core')) ? ['-am'] : [];
  command = './mvnw';
  args = ['-q', '-B', '-ntp', '-pl', 'ledger-app', ...alsoMake, 'spring-boot:run', `-Dspring-boot.run.arguments=--server.port=${port}`];
  console.log(`  > ./mvnw -pl ledger-app ${alsoMake.join(' ')} spring-boot:run   (on port ${port})`.replace('  spring', ' spring'));
}
let log = '';
const child = spawn(command, args, { cwd: apiDir, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LEDGER_SECURITY_JWT_SECRET: process.env.LEDGER_SECURITY_JWT_SECRET ?? 'check-only-secret-0123456789-abcdefghijklmnopqrstuvwxyz' } });
child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
let exited = false; child.on('exit', () => (exited = true));
const stop = async () => {
  if (!exited) { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } }
  for (let i = 0; i < 50 && !exited; i++) await sleep(100);
  if (!exited) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }
  for (let i = 0; i < 50 && (await listening(port)); i++) await sleep(100);
};
try {
  let response = null;
  for (let i = 0; i < 360 && !exited && !response; i++) { try { response = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual', headers: { Accept: '*/*' } }); } catch { await sleep(500); } }
  if (!response) {
    const why = log.split('\n').filter((l) => /ERROR|Unable to find a suitable main class|No plugin found|Could not|Caused by|APPLICATION FAILED/.test(l)).slice(0, 6).join('\n      ');
    bad(`the server never answered on port ${port}${exited ? ' (the process ended)' : ''}.${why ? `\n      ${why}` : `\n      ${log.split('\n').slice(-8).join('\n      ')}`}`);
  } else {
    ok(`the server answered an HTTP request (GET / → ${response.status})`);
    /Tomcat started on port/.test(log) ? ok('the log says "Tomcat started on port …": an embedded web server, started by your application') : bad('the log has no "Tomcat started on port" line — is the web starter on the classpath?');
    /Started LedgerApplication in/.test(log) ? ok('the log says "Started LedgerApplication in … seconds"') : bad('the log has no "Started LedgerApplication" line');
    const body = await response.text();
    if (response.status === 404) {
      let json = null; try { json = JSON.parse(body); } catch { /* not JSON */ }
      json && json.status === 404 ? ok(`404 with a JSON body (${Object.keys(json).join(', ')}): nothing answers "/" yet, and the server says so`) : bad(`GET / answered 404 but not with a JSON body: ${body.slice(0, 120)}`);
    } else if (response.status >= 200 && response.status < 500) ok(`${response.status}: a later lesson changed what "/" answers (a login, a page) — the server is up, which is what this check is about`);
    else bad(`GET / answered ${response.status}: the server is up but failing on the simplest request`);
  }
} catch (e) { bad(`check crashed: ${e.message}`); } finally { await stop(); }
(await listening(port)) ? bad(`port ${port} is still in use after stopping the server`) : ok('the server was stopped again');
console.log(failures === 0 ? '\nChecked: it starts, it listens, it answers.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
