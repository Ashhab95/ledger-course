// Lesson 44 check (structure): the e2e project, its Playwright configuration and the app's e2e serve configuration.
// Global across lesson states.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

const e2e = 'apps/ledger-web-e2e';
const proj = json(p(e2e, 'project.json'));
if (!proj) bad(`${e2e}/project.json missing or not JSON`);
else {
  proj.name === 'ledger-web-e2e' ? ok('project ledger-web-e2e') : bad('name the project "ledger-web-e2e"');
  const tags = proj.tags ?? [];
  tags.filter((t) => t.startsWith('type:')).length === 1 && tags.filter((t) => t.startsWith('scope:')).length === 1 ? ok(`tags: ${tags.join(', ')}`) : bad('give the e2e project one type: and one scope: tag (and a depConstraint for a new tag)');
  ['ledger-web', 'ledger-api', 'notifications'].every((d) => (proj.implicitDependencies ?? []).includes(d)) ? ok('implicitDependencies: ledger-web, ledger-api, notifications (the tests import none of them, but they test all three)') : bad('add "implicitDependencies": ["ledger-web", "ledger-api", "notifications"] — no import reveals what an e2e test depends on');
}
const configFile = ['playwright.config.mts', 'playwright.config.ts'].map((f) => p(e2e, f)).find(existsSync);
if (!configFile) bad(`${e2e}/playwright.config.mts missing`);
else {
  const config = noComments(read(configFile));
  ok(path.relative(repoDir, configFile));
  /webServer\s*:\s*\[/.test(config) ? ok('webServer is a list (several processes)') : bad('webServer must be an array: notifications, ledger-api and ledger-web');
  const servers = (config.match(/reuseExistingServer\s*:/g) ?? []).length;
  servers >= 3 ? ok(`${servers} web servers configured`) : bad(`configure three web servers (found ${servers}): the Express service, the Spring Boot API and the Angular dev server`);
  !/reuseExistingServer\s*:\s*(true|!process)/.test(config) ? ok('reuseExistingServer: false everywhere (never test against a stale server)') : bad('set reuseExistingServer: false on every web server');
  for (const [name, port] of [['web', 14200], ['API', 18080], ['notifications', 13001]]) config.includes(String(port)) ? ok(`${name} on dedicated port ${port}`) : bad(`the ${name} server should use the dedicated e2e port ${port}`);
  !/localhost:(4200|8080|3001)\b/.test(config) && !/\b(4300|4310)\b/.test(config) ? ok('no dev or course port (4200, 8080, 3001, 4300, 4310) in the configuration') : bad('do not use the dev ports 4200/8080/3001 or the course ports 4300/4310 in playwright.config');
  /baseURL/.test(config) ? ok('use.baseURL set (tests navigate with relative URLs)') : bad('set use.baseURL to the e2e web address');
  /spring-boot:run/.test(config) && /server\.port/.test(config) && /ledger\.notifications\.base-url/.test(config) ? ok('the API is started with its own --server.port and --ledger.notifications.base-url') : bad('start the API with spring-boot:run and pass --server.port=18080 --ledger.notifications.base-url=http://localhost:13001');
  /workers\s*:\s*1\b/.test(config) ? ok('workers: 1 (the tests share one bank)') : bad('set workers: 1 — the tests share one in-memory database and build on each other');
}
const pagesDir = p(e2e, 'src/pages');
const pages = existsSync(pagesDir) ? readdirSync(pagesDir).filter((f) => f.endsWith('.ts')) : [];
for (const f of ['login.page.ts', 'transfer.page.ts', 'account.page.ts']) pages.includes(f) ? ok(`page object src/pages/${f}`) : bad(`${e2e}/src/pages/${f} missing`);
const pageSrc = pages.map((f) => noComments(read(path.join(pagesDir, f)))).join('\n');
/getByRole\(|getByLabel\(/.test(pageSrc) ? ok('page objects locate elements by role/label') : bad('use user-facing locators (page.getByRole, page.getByLabel) in the page objects');
!/waitForTimeout\(/.test(pageSrc) ? ok('no fixed sleeps (waitForTimeout) — locators and expect() auto-wait') : bad('remove page.waitForTimeout(...) from the page objects: rely on auto-waiting');
existsSync(p(e2e, 'src/transfer.spec.ts')) ? ok('src/transfer.spec.ts (course-owned)') : bad(`${e2e}/src/transfer.spec.ts missing — start the lesson again`);

const web = json(p('apps/ledger-web/project.json'));
const serveE2e = web?.targets?.serve?.configurations?.e2e;
serveE2e?.port === 14200 ? ok('ledger-web serve configuration "e2e" on port 14200') : bad('add an "e2e" configuration to ledger-web\'s serve target with "port": 14200');
const proxyFile = serveE2e?.proxyConfig ? p(serveE2e.proxyConfig) : '';
const proxy = proxyFile ? json(proxyFile) : null;
proxy?.['/api']?.target === 'http://localhost:18080' && proxy?.['/notify']?.target === 'http://localhost:13001' && proxy?.['/notify']?.pathRewrite ? ok(`${serveE2e.proxyConfig}: /api → :18080, /notify → :13001 (rewritten)`) : bad('the e2e serve configuration needs its own proxyConfig: /api → http://localhost:18080 and /notify → http://localhost:13001 with the same pathRewrite as the dev proxy');
json(p('apps/ledger-web/proxy.conf.json'))?.['/api']?.target === 'http://localhost:8080' ? ok('the dev proxy is untouched') : bad('leave apps/ledger-web/proxy.conf.json pointing at :8080 / :3001');

const plugins = json(p('nx.json'))?.plugins ?? [];
plugins.some((x) => (typeof x === 'string' ? x : x.plugin) === '@nx/playwright/plugin') ? ok('nx.json registers @nx/playwright/plugin') : bad('add { "plugin": "@nx/playwright/plugin", "options": { "targetName": "e2e" } } to nx.json plugins');
try {
  const shown = JSON.parse(execFileSync('npx', ['nx', 'show', 'project', 'ledger-web-e2e', '--json'], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } }).toString());
  const t = shown.targets?.e2e;
  t && /playwright test/.test(JSON.stringify(t.options ?? {})) ? ok('ledger-web-e2e:e2e exists and runs "playwright test" (inferred from the config file, or declared)') : bad('nx show project ledger-web-e2e has no e2e target that runs "playwright test"');
} catch (e) { bad(`nx show project ledger-web-e2e failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); }

console.log(failures === 0 ? '\nChecked: the e2e project is wired; now it has to pass.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
