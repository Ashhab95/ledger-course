// Lesson 42 check: the browser reaches TWO backends through one origin, and reads the second one through a second
// generated Angular client. Global across lesson states (later lessons add an interceptor and e2e).
import { existsSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// 1. One origin, two backends: the dev-server proxy.
const proxy = json(p('apps/ledger-web/proxy.conf.json')) ?? {};
const notify = proxy['/notify'];
proxy['/api']?.target === 'http://localhost:8080' ? ok('proxy: /api → http://localhost:8080 (unchanged)') : bad('keep the /api → http://localhost:8080 proxy rule');
notify?.target === 'http://localhost:3001' ? ok('proxy: /notify → http://localhost:3001') : bad('add a "/notify" proxy rule with "target": "http://localhost:3001"');
notify?.pathRewrite && Object.entries(notify.pathRewrite).some(([from, to]) => /notify/.test(from) && to === '') ? ok('pathRewrite strips the /notify prefix (Express has no /notify routes)') : bad('the /notify rule needs "pathRewrite": { "^/notify": "" } — the Express routes are /notifications and /statements, not /notify/…');

// 2. The second generated client.
const client = json(p('libs/notifications-client/project.json'));
if (!client) bad('libs/notifications-client/project.json missing or not JSON');
else {
  client.name === 'notifications-client' ? ok('project notifications-client') : bad('name the project "notifications-client"');
  const gen = client.targets?.generate; const cmd = JSON.stringify(gen?.options ?? {});
  gen?.executor === 'nx:run-commands' && gen?.cache === true ? ok('generate: nx:run-commands, cached') : bad('notifications-client:generate must be a cached nx:run-commands target');
  /typescript-angular/.test(cmd) && /notifications-api\.yaml/.test(cmd) ? ok('typescript-angular from notifications-api.yaml') : bad('generate must run openapi-generator-cli generate -g typescript-angular -i libs/notifications-contract/openapi/notifications-api.yaml');
  /ngVersion=22/.test(cmd) && /useSingleRequestParameter=true/.test(cmd) && /providedIn=root/.test(cmd) ? ok('same generator options as the first client (ngVersion=22.x, providedIn=root, useSingleRequestParameter)') : bad('use the same additional-properties as api-client:generate (ngVersion=22.x, providedIn=root, useSingleRequestParameter=true)');
  JSON.stringify(gen?.inputs ?? []).includes('libs/notifications-contract/openapi') ? ok('inputs: the notifications contract') : bad('generate inputs must include "{workspaceRoot}/libs/notifications-contract/openapi/**/*"');
  JSON.stringify(gen?.outputs ?? []).includes('src/generated') ? ok('outputs: src/generated') : bad('generate outputs must include "{projectRoot}/src/generated"');
  (client.implicitDependencies ?? []).includes('notifications-contract') ? ok('implicit dependency on notifications-contract') : bad('add "implicitDependencies": ["notifications-contract"]');
  (client.tags ?? []).includes('type:client') && (client.tags ?? []).includes('scope:web') ? ok('tags type:client, scope:web') : bad('tag the library type:client and scope:web');
  /generate/.test(JSON.stringify(client.targets?.build?.dependsOn ?? [])) ? ok('build dependsOn generate (feature-accounts is buildable and needs it)') : bad('give notifications-client a build target (ng-packagr-lite, like api-client) with "dependsOn": ["generate"]');
}
const git = (...args) => { try { return execFileSync('git', args, { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch { return null; } };
git('check-ignore', '-q', 'libs/notifications-client/src/generated/index.ts') !== null ? ok('libs/notifications-client/src/generated is git-ignored') : bad('git-ignore libs/notifications-client/src/generated/');
(git('ls-files', 'libs/notifications-client/src/generated') ?? '').trim() === '' ? ok('no generated client file is tracked') : bad('generated client files are committed: git rm -r --cached libs/notifications-client/src/generated');
/libs\/notifications-client\/src\/index\.ts/.test(JSON.stringify(json(p('tsconfig.base.json'))?.compilerOptions?.paths?.['@ledger/notifications-client'] ?? '')) ? ok('tsconfig.base.json maps @ledger/notifications-client') : bad('add "@ledger/notifications-client": ["./libs/notifications-client/src/index.ts"] to tsconfig.base.json paths');
/generated/.test(read(p('libs/notifications-client/src/index.ts'))) ? ok('index.ts re-exports the generated code') : bad('libs/notifications-client/src/index.ts must export * from "./generated"');
for (const f of ['package.json', 'README.md', 'git_push.sh']) !existsSync(p('libs/notifications-client/src/generated', f)) ? ok(`no stray generated ${f}`) : bad(`remove the generated ${f} (second command of the target)`);

// 3. The app provides both clients, each with its own base path.
const config = noComments(read(p('apps/ledger-web/src/app/app.config.ts')));
/from\s+['"]@ledger\/notifications-client['"]/.test(config) && /\(\s*['"]\/notify['"]\s*\)/.test(config) ? ok("app.config.ts provides the notifications client with base path '/notify'") : bad("app.config.ts must call the notifications client's provideApi('/notify') (import { provideApi as provideNotificationsApi } from '@ledger/notifications-client')");
/provideApi\(\s*['"]{2}\s*\)/.test(config) ? ok("the Ledger client keeps base path ''") : bad("keep provideApi('') for @ledger/api-client");
const web = json(p('apps/ledger-web/project.json'));
['build', 'serve', 'test'].every((t) => JSON.stringify(web?.targets?.[t]?.dependsOn ?? []).includes('"notifications-client"')) ? ok('ledger-web build/serve/test also depend on notifications-client:generate') : bad('add "notifications-client" to the generate dependsOn of ledger-web\'s build, serve and test targets');

// 4. The panel.
const lib = p('libs/web/feature-accounts/src/lib');
const panel = noComments(read(path.join(lib, 'notifications-panel.ts')));
if (!panel) bad('libs/web/feature-accounts/src/lib/notifications-panel.ts missing');
else {
  /import\s+\{[^}]*\bNotificationsService\b[^}]*\}\s+from\s+['"]@ledger\/notifications-client['"]/.test(panel) ? ok('NotificationsPanel injects the generated NotificationsService') : bad("import { NotificationsService } from '@ledger/notifications-client' and use it");
  /listNotifications\(/.test(panel) ? ok('calls listNotifications(...)') : bad('load the list with NotificationsService.listNotifications({ accountId })');
  !/\bHttpClient\b|httpResource\(\s*\(\)\s*=>\s*[`'"]/.test(panel) && !/['"`]\/notify\/notifications/.test(panel) ? ok('no hand-written URL or HttpClient call for the list') : bad('do not spell out /notify/notifications or call HttpClient in the panel — the generated service owns the URL');
  /\.reload\(\)/.test(panel) ? ok('reload() refreshes the resource') : bad('the Refresh button should call reload() on the resource');
  /selector:\s*['"]ledger-notifications-panel['"]/.test(panel) ? ok('selector ledger-notifications-panel') : bad("the component selector must be 'ledger-notifications-panel'");
}
/<ledger-notifications-panel\b/.test(read(path.join(lib, 'account-detail-page.html'))) ? ok('the account detail page shows the panel') : bad('render <ledger-notifications-panel [accountId]="account.id" /> in account-detail-page.html');
/@ledger\/notifications-client/.test(read(p('libs/web/feature-accounts/package.json'))) ? ok('feature-accounts declares @ledger/notifications-client in package.json (dependency-checks)') : bad('add "@ledger/notifications-client" to peerDependencies in libs/web/feature-accounts/package.json');

// 5. Express side.
existsSync(p('apps/notifications/src/routes/statements.ts')) ? ok('apps/notifications/src/routes/statements.ts') : bad('apps/notifications/src/routes/statements.ts missing');
/['"]\/statements['"]/.test(read(p('apps/notifications/src/app.ts'))) ? ok('app.ts mounts /statements') : bad("mount the statements router: app.use('/statements', …) before the 404 middleware");

// 6. The graph.
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-graph-'));
try {
  const file = path.join(tmp, 'graph.json');
  execFileSync('npx', ['nx', 'graph', `--file=${file}`], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } });
  const deps = JSON.parse(read(file)).graph.dependencies ?? {};
  const edge = (a, b) => (deps[a] ?? []).some((d) => d.target === b);
  edge('web-feature-accounts', 'notifications-client') ? ok('graph: web-feature-accounts → notifications-client') : bad('no graph edge web-feature-accounts → notifications-client');
  edge('notifications-client', 'notifications-contract') ? ok('graph: notifications-client → notifications-contract') : bad('no graph edge notifications-client → notifications-contract');
  !edge('web-ui', 'notifications-client') ? ok('ui does not depend on the client') : bad('web-ui must not import @ledger/notifications-client');
} catch (e) { bad(`nx graph --file failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); } finally { rmSync(tmp, { recursive: true, force: true }); }

console.log(failures === 0 ? '\nChecked: two backends behind one origin, two generated clients, one panel.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
