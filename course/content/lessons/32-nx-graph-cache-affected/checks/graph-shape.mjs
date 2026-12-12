// Lesson 32 check: the Maven backend is a first-class citizen of the Nx graph — cacheable targets with declared
// inputs/outputs, a hand-declared edge to the contract, and `affected` that follows it.
// Global across lesson states: later lessons add projects (libs/web/*, notifications) and tags; nothing here forbids them.
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const json = (f) => JSON.parse(readFileSync(path.join(repoDir, f), 'utf8'));
const nx = (...args) => execFileSync('npx', ['nx', ...args], { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false', NO_COLOR: '1', FORCE_COLOR: '0' } });
const lastJson = (out) => JSON.parse(out.slice(out.search(/^[[{]/m)));

// 1. nx.json: the vocabulary (named inputs) and the workspace-wide rule (targetDefaults).
const nxJson = json('nx.json');
const named = nxJson.namedInputs ?? {};
for (const n of ['default', 'production', 'maven']) Array.isArray(named[n]) ? ok(`nx.json namedInputs.${n}`) : bad(`nx.json: add namedInputs.${n}`);
const maven = JSON.stringify(named.maven ?? []);
/pom\.xml/.test(maven) && /src\//.test(maven) ? ok('namedInputs.maven covers the POMs and every module\'s src/ ({projectRoot}/**/pom.xml, {projectRoot}/**/src/**/*)') : bad('namedInputs.maven must list the files Maven reads: "{projectRoot}/**/pom.xml" and "{projectRoot}/**/src/**/*"');
!/\/target\b/.test(maven) ? ok('namedInputs.maven does not hash target/ (an output is never an input)') : bad('remove target/ from namedInputs.maven — build output must not feed the hash');
(named.production ?? []).some((p) => typeof p === 'string' && p.startsWith('!')) ? ok('namedInputs.production excludes files that cannot change the shipped app (a "!" pattern)') : bad('namedInputs.production should start from "default" and subtract test/lint files with "!{projectRoot}/…" patterns');
(nxJson.targetDefaults?.build?.dependsOn ?? []).includes('^build') ? ok('targetDefaults.build.dependsOn = ["^build"] (build my dependencies first)') : bad('nx.json: add "build": { "dependsOn": ["^build"] } to targetDefaults');

// 2. What Nx actually resolved for ledger-api (project.json merged with targetDefaults).
let api;
try { api = lastJson(nx('show', 'project', 'ledger-api', '--json')); } catch (e) { bad(`nx show project ledger-api --json failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); }
if (api) {
  (api.implicitDependencies ?? []).includes('api-contract') ? ok('ledger-api implicitDependencies includes api-contract (the edge Nx cannot see in Java/XML)') : bad('apps/ledger-api/project.json: add "implicitDependencies": ["api-contract"]');
  for (const t of ['validate', 'build', 'test']) {
    const target = api.targets?.[t] ?? {};
    target.cache === true ? ok(`ledger-api:${t} is cacheable`) : bad(`ledger-api:${t} needs "cache": true`);
    const inputs = JSON.stringify(target.inputs ?? []);
    /"maven"/.test(inputs) ? ok(`ledger-api:${t} inputs use the maven named input`) : bad(`ledger-api:${t} inputs should be ["maven", "^production"]`);
    /"\^(production|default)"/.test(inputs) ? ok(`ledger-api:${t} inputs include its dependencies' files (^production) — that is how the contract reaches the hash`) : bad(`ledger-api:${t} inputs need "^production" so a contract change invalidates the cache`);
    Array.isArray(target.outputs) ? ok(`ledger-api:${t} declares outputs`) : bad(`ledger-api:${t} must declare "outputs" (use [] when the task writes nothing worth restoring)`);
  }
  for (const t of ['build', 'test']) /target/.test(JSON.stringify(api.targets?.[t]?.outputs ?? [])) ? ok(`ledger-api:${t} outputs point into target/`) : bad(`ledger-api:${t} outputs must include the modules' target directories (e.g. "{projectRoot}/*/target")`);
  (api.targets?.build?.dependsOn ?? []).includes('^build') ? ok('ledger-api:build inherited dependsOn ["^build"] from targetDefaults') : bad('ledger-api:build should inherit dependsOn ["^build"] (do not override dependsOn in project.json)');
  api.targets?.serve?.cache !== true ? ok('ledger-api:serve is not cached (a server has no result to replay)') : bad('do not cache the serve target');
}

// 3. affected: a contract change reaches the backend, the client and the web app; a web-only change leaves the backend alone.
const CONTRACT = 'libs/api-contract/openapi/ledger-api.yaml';
try {
  const projects = lastJson(nx('show', 'projects', '--affected', `--files=${CONTRACT}`, '--json'));
  for (const p of ['ledger-api', 'api-client', 'ledger-web']) projects.includes(p) ? ok(`contract change → ${p} is affected`) : bad(`nx show projects --affected --files=${CONTRACT} should list ${p} (got ${JSON.stringify(projects)})`);
  const tests = lastJson(nx('show', 'projects', '--affected', '-t', 'test', `--files=${CONTRACT}`, '--json'));
  tests.includes('ledger-api') ? ok('…and ledger-api:test is an affected TASK (the contract is among its inputs)') : bad(`nx show projects --affected -t test --files=${CONTRACT} should list ledger-api (got ${JSON.stringify(tests)}) — the test target's inputs do not reach the contract`);
  const web = lastJson(nx('show', 'projects', '--affected', '-t', 'test', '--files=apps/ledger-web/src/main.ts', '--json'));
  !web.includes('ledger-api') ? ok('a change in apps/ledger-web does NOT affect ledger-api:test') : bad('a web-only change must not affect ledger-api — check that its inputs are not "{workspaceRoot}/**/*"');
} catch (e) { bad(`nx show projects --affected failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); }

// 4. The exported graph has the three edges the lesson draws.
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-graph-'));
try {
  const file = path.join(tmp, 'graph.json');
  nx('graph', `--file=${file}`);
  const deps = JSON.parse(readFileSync(file, 'utf8')).graph.dependencies;
  const edge = (a, b) => (deps[a] ?? []).some((d) => d.target === b);
  for (const [a, b] of [['ledger-api', 'api-contract'], ['api-client', 'api-contract']]) edge(a, b) ? ok(`graph edge ${a} → ${b}`) : bad(`nx graph: missing edge ${a} → ${b}`);
  // ledger-web reaches the client directly (until lesson 33) or through its libraries (after): any path counts.
  const reach = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), (deps[a] ?? []).some((d) => reach(d.target, b, seen))));
  reach('ledger-web', 'api-client') && reach('ledger-web', 'api-contract') ? ok('graph path ledger-web → api-client → api-contract') : bad('nx graph: ledger-web should reach api-client (and through it api-contract)');
} catch (e) { bad(`nx graph --file failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); } finally { rmSync(tmp, { recursive: true, force: true }); }

console.log(failures === 0 ? '\nChecked: the backend is cached, hashed from declared inputs, and connected to the contract in the project graph.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
