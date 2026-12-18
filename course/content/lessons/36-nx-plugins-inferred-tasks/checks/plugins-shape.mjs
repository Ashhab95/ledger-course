// Lesson 36 check: a root aggregator POM + the (experimental) @nx/maven plugin with a target-name prefix; the plugin
// infers Maven projects and phase targets NEXT TO the hand-written run-commands targets, which stay in charge.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => (existsSync(path.join(repoDir, f)) ? readFileSync(path.join(repoDir, f), 'utf8') : '');
const xml = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const nx = (...args) => { const out = execFileSync('npx', ['nx', ...args], { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false', NO_COLOR: '1', FORCE_COLOR: '0' } }); return JSON.parse(out.slice(out.search(/^[[{]/m))); };

// 1. The root aggregator POM.
const pom = xml(read('pom.xml'));
if (!pom) bad('pom.xml at the workspace root is missing — @nx/maven needs one to resolve the Maven project tree');
else {
  /<packaging>\s*pom\s*<\/packaging>/.test(pom) ? ok('root pom.xml has <packaging>pom</packaging>') : bad('the root pom.xml must be <packaging>pom</packaging> (it builds nothing itself)');
  /<modules>[\s\S]*<module>\s*apps\/ledger-api\s*<\/module>[\s\S]*<\/modules>/.test(pom) ? ok('…and aggregates <module>apps/ledger-api</module>') : bad('list <module>apps/ledger-api</module> in the root pom.xml');
  !/<parent>/.test(pom) ? ok('…and is a pure aggregator (no <parent>)') : bad('the root pom.xml should not declare a <parent>');
  !/<dependencies>|<dependencyManagement>/.test(pom) ? ok('…with no dependencies of its own') : bad('keep dependencies out of the root aggregator — versions live in apps/ledger-api/pom.xml');
  /<groupId>\s*dev\.nx\.maven\s*<\/groupId>\s*<artifactId>\s*nx-maven-plugin\s*<\/artifactId>/.test(pom) ? ok('nx add @nx/maven registered dev.nx.maven:nx-maven-plugin (the analyzer) in the root pom.xml') : bad('run `npx nx add @nx/maven` — it adds the dev.nx.maven:nx-maven-plugin analyzer to the root pom.xml');
}
const apiPom = xml(read('apps/ledger-api/pom.xml'));
/<parent>[\s\S]*<artifactId>\s*(spring-boot-starter-parent|ledger-parent)\s*<\/artifactId>[\s\S]*<\/parent>/.test(apiPom) /* lesson 45: the platform parent, which inherits Boot's — still not the aggregator */ ? ok('apps/ledger-api/pom.xml still inherits from spring-boot-starter-parent (aggregation is not inheritance)') : bad('do not re-parent apps/ledger-api/pom.xml onto the aggregator — its parent stays spring-boot-starter-parent');

// 2. nx.json: the plugin entry with a prefix, next to the ESLint plugin from lesson 1.
let nxJson = {};
try { nxJson = JSON.parse(read('nx.json')); } catch { bad('nx.json is not valid JSON'); }
const plugins = nxJson.plugins ?? [];
const pluginName = (p) => (typeof p === 'string' ? p : p?.plugin);
const maven = plugins.find((p) => pluginName(p) === '@nx/maven');
maven ? ok('nx.json plugins include @nx/maven') : bad('nx.json: add @nx/maven to "plugins" (npx nx add @nx/maven)');
const prefix = typeof maven === 'object' ? maven?.options?.targetNamePrefix : undefined;
typeof prefix === 'string' && prefix.length > 0 ? ok(`…with options.targetNamePrefix "${prefix}" (inferred Maven targets cannot collide with build/test/serve)`) : bad('give the @nx/maven entry "options": { "targetNamePrefix": "mvn-" } — without a prefix the Maven modules get targets named `test`, `compile`, `install`…, and `nx run-many -t test` would start running them');
plugins.some((p) => pluginName(p) === '@nx/eslint/plugin') ? ok('@nx/eslint/plugin is still registered (it infers every lint target)') : bad('keep @nx/eslint/plugin in nx.json plugins');

// 3. What the plugins inferred.
if (maven && prefix && pom) {
  try {
    const names = nx('show', 'projects', '--json');
    const projects = Object.fromEntries(names.map((n) => [n, null]));
    const byRoot = (root) => names.find((n) => { projects[n] ??= nx('show', 'project', n, '--json'); return projects[n].root === root; });
    const app = byRoot('apps/ledger-api/ledger-app');
    app ? ok(`@nx/maven inferred a project for the ledger-app module: "${app}"`) : bad('no Nx project has root apps/ledger-api/ledger-app — the plugin did not discover the Maven modules (is the root pom.xml aggregating apps/ledger-api?)');
    if (app) {
      const t = projects[app].targets ?? {};
      t[`${prefix}test`]?.executor === '@nx/maven:maven' ? ok(`${app} has an inferred ${prefix}test (executor @nx/maven:maven, phase "${t[`${prefix}test`].options?.phase}")`) : bad(`${app} should have an inferred target ${prefix}test run by @nx/maven:maven`);
      for (const phase of ['validate', 'compile', 'package']) t[`${prefix}${phase}`] ? ok(`…and ${prefix}${phase}`) : bad(`${app} is missing the inferred ${prefix}${phase} target`);
      !existsSync(path.join(repoDir, 'apps/ledger-api/ledger-app/project.json')) ? ok('…without any project.json in the module (that is what "inferred" means)') : ok('(ledger-app also has a project.json — allowed, its entries win over inferred ones)');
    }
    const api = projects['ledger-api'] ?? nx('show', 'project', 'ledger-api', '--json');
    for (const target of ['validate', 'build', 'test', 'serve']) api.targets?.[target]?.executor === 'nx:run-commands' ? ok(`ledger-api:${target} is still YOUR nx:run-commands target`) : bad(`ledger-api:${target} must stay the explicit nx:run-commands target from project.json (got ${api.targets?.[target]?.executor})`);
    api.targets?.test?.cache === true && JSON.stringify(api.targets.test.inputs ?? []).includes('maven') ? ok('…with the cache settings from lesson 32 intact') : bad('ledger-api:test lost its lesson-32 cache/inputs');
    api.targets?.[`${prefix}test`] ? ok(`ledger-api also received inferred ${prefix}* targets from its pom.xml — two sources merged into one project`) : bad(`ledger-api should show inferred ${prefix}test next to the explicit test`);
    const web = projects['ledger-web'] ?? nx('show', 'project', 'ledger-web', '--json');
    web.targets?.lint && !JSON.stringify(JSON.parse(read('apps/ledger-web/project.json')).targets ?? {}).includes('"lint"') ? ok('ledger-web:lint exists although apps/ledger-web/project.json never mentions it (inferred by @nx/eslint/plugin)') : bad('ledger-web:lint should be an inferred target (not written in project.json)');
  } catch (e) { bad(`nx show project(s) failed with the plugin enabled: ${String(e.stderr ?? e.message).trim().split('\n').slice(-3).join(' | ')}`); }
}

// 4. Look, do not run: every inferred phase target dependsOn mvn-install of the upstream modules, which writes
//    dev/ledger/** into the local repository; a stale installed ledger-core then hides source changes from `-pl` builds.
const installed = path.join(os.homedir(), '.m2', 'repository', 'dev', 'ledger');
// Lesson 42: `deploy` leaves bookkeeping there (maven-metadata-local.xml, resolver-status.properties) even with the install
// step skipped. Those are harmless; what must never be there is an ARTIFACT (a .jar or .pom another build could pick up).
const installedArtifacts = [];
const walkInstalled = (dir) => { if (!existsSync(dir)) return; for (const e of readdirSync(dir)) { const f = path.join(dir, e); if (statSync(f).isDirectory()) walkInstalled(f); else if (/\.(jar|pom)$/.test(e)) installedArtifacts.push(path.relative(installed, f)); } };
walkInstalled(installed);
installedArtifacts.length === 0 ? ok('no Ledger artifact (.jar/.pom) in ~/.m2/repository/dev/ledger (no Ledger module was installed into the local repository)') : bad(`${installed} contains ${installedArtifacts.slice(0, 3).join(', ')}${installedArtifacts.length > 3 ? ', …' : ''} — an inferred ${prefix ?? 'mvn-'}* phase target (or \`mvn install\`) installed Ledger modules into your local repository. Delete it: rm -rf ~/.m2/repository/dev/ledger`);

console.log(failures === 0 ? '\nChecked: plugins infer targets from the files they understand; your explicit targets stay in charge.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
