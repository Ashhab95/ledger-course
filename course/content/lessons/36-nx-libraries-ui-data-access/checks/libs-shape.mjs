// Lesson 36 check: two generated libraries (ui, data-access) own the code that used to sit in the app, are imported
// through their path aliases only, and the project graph shows the layering.
// Global across lesson states: lesson 37 adds feature libraries (the app may then reach ui/data-access only through
// them), lesson 38 adds tags and cuts the ui → data-access edge. Nothing here forbids either.
import { readFileSync, existsSync, readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs';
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
const walk = (dir, out = []) => { if (!existsSync(dir)) return out; for (const e of readdirSync(dir)) { if (e === 'node_modules' || e === 'generated') continue; const f = path.join(dir, e); statSync(f).isDirectory() ? walk(f, out) : out.push(f); } return out; };
const rel = (f) => path.relative(repoDir, f);

const LIBS = {
  ui: { name: 'web-ui', alias: '@ledger/web/ui', owns: ['account-card.ts', 'account-card.html', 'money-pipe.ts'] },
  'data-access': { name: 'web-data-access', alias: '@ledger/web/data-access', owns: ['accounts-store.ts', 'accounts-api.ts', 'transfers-api.ts', 'auth-store.ts', 'auth-interceptor.ts', 'auth-guard.ts'] },
};
const tsBase = json(p('tsconfig.base.json'));
const appFiles = walk(p('apps/ledger-web/src'));

for (const [dir, lib] of Object.entries(LIBS)) {
  const root = p('libs/web', dir);
  const pj = json(path.join(root, 'project.json'));
  if (!pj) { bad(`libs/web/${dir}/project.json is missing — generate the library: npx nx g @nx/angular:library libs/web/${dir} --name=${lib.name} --importPath=${lib.alias} --buildable --unitTestRunner=vitest-angular --prefix=ledger`); continue; }
  pj.name === lib.name ? ok(`libs/web/${dir} is the Nx project "${lib.name}"`) : bad(`libs/web/${dir}/project.json: name should be "${lib.name}" (got "${pj.name}")`);
  pj.projectType === 'library' ? ok(`${lib.name} is projectType: library`) : bad(`${lib.name} should be "projectType": "library"`);
  pj.targets?.test?.executor === '@nx/angular:unit-test' ? ok(`${lib.name}:test uses @nx/angular:unit-test (Vitest, same runner as the app)`) : bad(`${lib.name} needs a test target with executor @nx/angular:unit-test (--unitTestRunner=vitest-angular)`);
  /ng-packagr/.test(pj.targets?.build?.executor ?? '') ? ok(`${lib.name} is buildable (build → ${pj.targets.build.executor})`) : bad(`${lib.name} needs a build target (--buildable): the vitest-angular runner reads its options from it`);
  const mapped = tsBase?.compilerOptions?.paths?.[lib.alias]?.[0] ?? '';
  path.normalize(mapped) === path.normalize(`libs/web/${dir}/src/index.ts`) ? ok(`tsconfig.base.json maps ${lib.alias} → libs/web/${dir}/src/index.ts`) : bad(`tsconfig.base.json paths: "${lib.alias}" must point at libs/web/${dir}/src/index.ts (got ${JSON.stringify(mapped)})`);
  const index = read(path.join(root, 'src/index.ts'));
  const libFiles = walk(path.join(root, 'src'));
  for (const file of lib.owns) {
    const here = libFiles.find((f) => path.basename(f) === file);
    here ? ok(`${file} lives in ${lib.name} (${rel(here)})`) : bad(`move ${file} into libs/web/${dir}/src/lib/`);
    const stale = appFiles.filter((f) => path.basename(f) === file);
    stale.length === 0 ? ok(`…and is gone from the app`) : bad(`${file} still exists in the app (${stale.map(rel).join(', ')}) — move it, do not copy it`);
    if (here && file.endsWith('.ts')) {
      const spec = `./${path.relative(path.join(root, 'src'), here).replace(/\.ts$/, '').split(path.sep).join('/')}`;
      new RegExp(`from\\s+['"]${spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`).test(index) ? ok(`…and is exported from the public API (src/index.ts)`) : bad(`libs/web/${dir}/src/index.ts should \`export * from '${spec}';\` — what index.ts does not export, nobody outside can import`);
    }
  }
  !libFiles.some((f) => /web-(ui|data-access)\.(ts|html|css|spec\.ts)$/.test(path.basename(f))) ? ok(`the generator's placeholder component is deleted from ${lib.name}`) : bad(`delete the generated placeholder component (libs/web/${dir}/src/lib/${lib.name}/) and its export`);
}

// Imports: aliases only. No relative path may cross a project boundary; no deep import may reach past index.ts.
const projectRoots = ['apps/ledger-web', ...(existsSync(p('libs/web')) ? readdirSync(p('libs/web')).map((d) => `libs/web/${d}`) : [])].map((d) => p(d));
const ownerOf = (f) => projectRoots.find((r) => f.startsWith(r + path.sep));
const IMPORT = /(?:from\s+|import\(\s*)['"]([^'"]+)['"]/g;
const crossing = []; const deep = [];
for (const f of [...appFiles, ...walk(p('libs/web'))].filter((f) => f.endsWith('.ts'))) {
  for (const m of read(f).matchAll(IMPORT)) {
    const spec = m[1];
    if (spec.startsWith('.')) { const target = path.resolve(path.dirname(f), spec); if (ownerOf(target + path.sep + 'x') !== ownerOf(f) && ownerOf(target) !== ownerOf(f)) crossing.push(`${rel(f)} → ${spec}`); }
    else if (/^@ledger\/(web\/[^/'"]+|api-client)\/.+/.test(spec)) deep.push(`${rel(f)} → ${spec}`);
  }
}
crossing.length === 0 ? ok('no relative import crosses a project boundary (the app never writes ../../libs/…)') : bad(`relative imports that leave their project — use the path alias instead:\n      ${crossing.join('\n      ')}`);
deep.length === 0 ? ok('no deep imports past a library\'s index.ts') : bad(`deep imports bypass the public API — import from the alias root:\n      ${deep.join('\n      ')}`);

// The graph Nx derived from those imports.
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-graph-'));
try {
  const file = path.join(tmp, 'graph.json');
  execFileSync('npx', ['nx', 'graph', `--file=${file}`], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } });
  const deps = JSON.parse(readFileSync(file, 'utf8')).graph.dependencies;
  const edge = (a, b) => (deps[a] ?? []).some((d) => d.target === b);
  const reach = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), (deps[a] ?? []).some((d) => reach(d.target, b, seen))));
  for (const lib of ['web-ui', 'web-data-access']) reach('ledger-web', lib) ? ok(`graph: ledger-web depends on ${lib}`) : bad(`nx graph: ledger-web should depend on ${lib} — import from its alias in the app`);
  edge('web-data-access', 'api-client') ? ok('graph: web-data-access → api-client (the adapters wrap the generated client)') : bad('nx graph: web-data-access should depend on api-client');
  !reach('web-data-access', 'web-ui') ? ok('graph: web-data-access does NOT depend on web-ui (state never imports presentation)') : bad('web-data-access must not import @ledger/web/ui');
  !edge('ledger-web', 'api-client') || reach('ledger-web', 'web-data-access') ? ok('graph: the app reaches the generated client through data-access') : bad('ledger-web should use the API through @ledger/web/data-access');
  const back = Object.keys(deps).filter((k) => k.startsWith('web-') && reach(k, 'ledger-web'));
  back.length === 0 ? ok('graph: no library depends on the app') : bad(`libraries must not import the app: ${back.join(', ')}`);
} catch (e) { bad(`nx graph --file failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); } finally { rmSync(tmp, { recursive: true, force: true }); }

// A buildable library can only depend on buildable libraries — so the generated client got a build target too.
/ng-packagr/.test(json(p('libs/api-client/project.json'))?.targets?.build?.executor ?? '') ? ok('api-client is buildable too (a buildable library may only depend on buildable libraries)') : bad('give libs/api-client a build target (@nx/angular:ng-packagr-lite, dependsOn ["generate"]) — otherwise `nx build web-data-access` fails with TS6059 and lint reports "Buildable libraries cannot import or export from non-buildable libraries"');

console.log(failures === 0 ? '\nChecked: ui and data-access are real libraries with a public API, and the app consumes them through aliases.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
