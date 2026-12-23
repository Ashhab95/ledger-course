// Lesson 37 check: two feature libraries own the pages and their routes; the app is a thin shell that lazy-loads them.
//   node feature-shape.mjs <workspace>            structure + project graph
//   node feature-shape.mjs <workspace> --dist     additionally inspect dist/apps/ledger-web (run after `nx build ledger-web`)
// Global across lesson states: lesson 38 adds tags and cuts ui → data-access; later lessons add more features.
import { readFileSync, existsSync, readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { routeTable } from '../../../../../scripts/lib/web-layout.mjs';

const repoDir = process.argv[2];
const checkDist = process.argv.includes('--dist');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };
const walk = (dir, out = []) => { if (!existsSync(dir)) return out; for (const e of readdirSync(dir)) { if (e === 'node_modules' || e === 'generated') continue; const f = path.join(dir, e); statSync(f).isDirectory() ? walk(f, out) : out.push(f); } return out; };
const rel = (f) => path.relative(repoDir, f);
const code = (s) => s.replace(/(^|\s)\/\*[\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/[^\n]*/g, '$1');

const FEATURES = {
  'feature-accounts': { name: 'web-feature-accounts', alias: '@ledger/web/feature-accounts', owns: ['accounts-page.ts', 'account-detail-page.ts', 'deposit-form.ts', 'transactions-page.ts', 'transfer-form.ts'] },
  'feature-auth': { name: 'web-feature-auth', alias: '@ledger/web/feature-auth', owns: ['login-page.ts'] },
};
const tsBase = json(p('tsconfig.base.json'));
const appDir = p('apps/ledger-web/src');
const appFiles = walk(appDir);

// 1. Four libraries under libs/web.
for (const [dir, name] of [['ui', 'web-ui'], ['data-access', 'web-data-access'], ...Object.entries(FEATURES).map(([d, f]) => [d, f.name])]) {
  json(p('libs/web', dir, 'project.json'))?.name === name ? ok(`libs/web/${dir} is the Nx project "${name}"`) : bad(`libs/web/${dir}/project.json with "name": "${name}" is missing — npx nx g @nx/angular:library libs/web/${dir} --name=${name} --importPath=@ledger/web/${dir} --buildable --prefix=ledger --routing --lazy --parent=apps/ledger-web/src/app/app.routes.ts`);
}

// 2. Each feature owns its pages and exports its routes.
for (const [dir, lib] of Object.entries(FEATURES)) {
  const root = p('libs/web', dir);
  const libFiles = walk(path.join(root, 'src'));
  const mapped = tsBase?.compilerOptions?.paths?.[lib.alias]?.[0] ?? '';
  path.normalize(mapped) === path.normalize(`libs/web/${dir}/src/index.ts`) ? ok(`tsconfig.base.json maps ${lib.alias}`) : bad(`tsconfig.base.json paths: "${lib.alias}" must point at libs/web/${dir}/src/index.ts`);
  for (const file of lib.owns) {
    const here = libFiles.find((f) => path.basename(f) === file);
    const stale = appFiles.filter((f) => path.basename(f) === file);
    here && stale.length === 0 ? ok(`${file} lives in ${lib.name} and is gone from the app`) : bad(`move ${file} from the app into libs/web/${dir}/src/lib/${stale.length ? ` (still in ${stale.map(rel).join(', ')})` : ''}`);
  }
  const routeFiles = libFiles.filter((f) => /routes\.ts$/.test(f));
  const routesSrc = routeFiles.map(read).join('\n');
  routeFiles.length > 0 && /export\s+const\s+\w+\s*:\s*Routes?\b/.test(routesSrc) ? ok(`${lib.name} declares its own routes (${routeFiles.map((f) => path.basename(f)).join(', ')})`) : bad(`libs/web/${dir}/src/lib/lib.routes.ts should export a Route[] constant`);
  const index = code(read(path.join(root, 'src/index.ts')));
  /routes['"]/.test(index) ? ok(`${lib.name}/src/index.ts exports the routes (a feature's public API)`) : bad(`libs/web/${dir}/src/index.ts must \`export * from './lib/lib.routes';\``);
  !libFiles.some((f) => /web-feature-(accounts|auth)\./.test(path.basename(f))) ? ok(`the generator's placeholder component is deleted from ${lib.name}`) : bad(`delete the generated placeholder (libs/web/${dir}/src/lib/${lib.name}/)`);
}

// 3. The shell: loadChildren to the features, no static import of a feature, nothing but the shell left in the app.
const table = routeTable(p('apps/ledger-web'));
table.featureMode ? ok('app.routes.ts mounts features with loadChildren') : bad("app.routes.ts must mount the features: { path: 'accounts', loadChildren: () => import('@ledger/web/feature-accounts').then((m) => m.accountsRoutes) }");
for (const [url, component, alias] of [['accounts', 'AccountsPage', '@ledger/web/feature-accounts'], ['accounts/:id', 'AccountDetailPage', '@ledger/web/feature-accounts'], ['accounts/:id/transactions', 'TransactionsPage', '@ledger/web/feature-accounts'], ['transfer', 'TransferForm', '@ledger/web/feature-accounts'], ['login', 'LoginPage', '@ledger/web/feature-auth']]) {
  const leaf = table.find(url);
  leaf && leaf.lazy && leaf.where === alias && leaf.component === component ? ok(`/${url} → ${component}, lazily, from ${alias}`) : bad(`/${url} should resolve to ${component} through a loadChildren mount of ${alias} (found: ${leaf ? `${leaf.component ?? '?'} from ${leaf.where}${leaf.lazy ? '' : ', not lazy'}` : 'no such route'})`);
}
const staticFeature = appFiles.filter((f) => f.endsWith('.ts')).filter((f) => /^import\s[^;]*from\s+['"]@ledger\/web\/feature-[^'"]+['"]/m.test(code(read(f))));
staticFeature.length === 0 ? ok('no file in the app imports a feature library statically (that would pull it into main.js)') : bad(`static imports of a lazy feature — use import() in the route instead: ${staticFeature.map(rel).join(', ')}`);
const components = appFiles.filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts') && /@Component\(/.test(read(f))).map((f) => path.basename(f)).sort();
components.every((c) => ['app.ts', 'not-found-page.ts'].includes(c)) ? ok(`the app is a shell: its only components are ${components.join(' and ')}`) : bad(`components that still live in the app: ${components.filter((c) => !['app.ts', 'not-found-page.ts'].includes(c)).join(', ')} — pages and forms belong in a feature library`);
const folders = existsSync(path.join(appDir, 'app')) ? readdirSync(path.join(appDir, 'app')).filter((e) => statSync(path.join(appDir, 'app', e)).isDirectory() && walk(path.join(appDir, 'app', e)).length > 0) : []; // empty folders are fine: git does not track them
folders.length === 0 ? ok('apps/ledger-web/src/app has no feature folders left') : bad(`empty the app's feature folders: ${folders.join(', ')}`);

// 4. The project graph: lazy edges from the shell, features on top of ui/data-access, never the other way round.
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-graph-'));
try {
  const file = path.join(tmp, 'graph.json');
  execFileSync('npx', ['nx', 'graph', `--file=${file}`], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } });
  const deps = JSON.parse(readFileSync(file, 'utf8')).graph.dependencies;
  const edges = (a, b) => (deps[a] ?? []).filter((d) => d.target === b);
  const reach = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), (deps[a] ?? []).some((d) => reach(d.target, b, seen))));
  for (const f of Object.values(FEATURES)) {
    const e = edges('ledger-web', f.name);
    e.length > 0 && e.every((d) => d.type === 'dynamic') ? ok(`graph: ledger-web → ${f.name} is a DYNAMIC edge (import() only)`) : bad(`nx graph: ledger-web → ${f.name} should exist and be type "dynamic" (got ${e.map((d) => d.type).join(', ') || 'no edge'})`);
    reach(f.name, 'web-data-access') ? ok(`graph: ${f.name} → web-data-access`) : bad(`${f.name} should use @ledger/web/data-access`);
    for (const lower of ['web-ui', 'web-data-access']) !reach(lower, f.name) ? ok(`graph: ${lower} does not depend on ${f.name}`) : bad(`${lower} must not import ${f.name}`);
  }
  !reach('web-feature-accounts', 'web-feature-auth') && !reach('web-feature-auth', 'web-feature-accounts') ? ok('graph: the two features do not depend on each other') : bad('feature libraries must not import each other — share through ui or data-access');
  reach('web-feature-accounts', 'web-ui') ? ok('graph: web-feature-accounts → web-ui') : bad('web-feature-accounts should render with @ledger/web/ui');
} catch (e) { bad(`nx graph --file failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); } finally { rmSync(tmp, { recursive: true, force: true }); }

// 5. (--dist) The bundle proves it: page code is in lazy chunks, not in main.
if (checkDist) {
  const browser = p('dist/apps/ledger-web/browser');
  const js = existsSync(browser) ? readdirSync(browser).filter((f) => f.endsWith('.js')) : [];
  const main = js.filter((f) => /^main[-.]/.test(f));
  if (main.length === 0) bad('dist/apps/ledger-web/browser/main-*.js not found — run npx nx build ledger-web first');
  else for (const marker of ['ledger-transactions-page', 'ledger-login-page']) {
    const inMain = main.some((f) => read(path.join(browser, f)).includes(marker));
    const inLazy = js.filter((f) => !main.includes(f)).some((f) => read(path.join(browser, f)).includes(marker));
    !inMain && inLazy ? ok(`bundle: <${marker}> is in a lazy chunk, not in main.js`) : bad(`bundle: <${marker}> should be in a lazy chunk only (in main: ${inMain}, in a lazy chunk: ${inLazy})`);
  }
}

console.log(failures === 0 ? '\nChecked: features own pages and routes; the shell only mounts them, lazily.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
