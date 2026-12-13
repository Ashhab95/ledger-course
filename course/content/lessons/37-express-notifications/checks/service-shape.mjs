// Lesson 37 check: the notifications microservice is contract-first — a second OpenAPI file, TypeScript models
// generated from it by a cached Nx target, and an Express app whose routes are typed with those models.
// Global across lesson states: later lessons add routes, targets and a second generated client; only lesson-37 facts are graded.
import { existsSync, readFileSync, readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => readFileSync(f, 'utf8');
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };

// 1. The contract.
const specFile = p('libs/notifications-contract/openapi/notifications-api.yaml');
if (!existsSync(specFile)) { bad('libs/notifications-contract/openapi/notifications-api.yaml missing'); }
else {
  const spec = read(specFile);
  /^openapi:\s*["']?3\./m.test(spec) ? ok('notifications-api.yaml is an OpenAPI 3 document') : bad('notifications-api.yaml must start with openapi: 3.x');
  for (const pathKey of ['/notifications', '/health', '/statements/{accountId}']) new RegExp(`^\\s{2}${pathKey.replace(/[{}/]/g, '\\$&')}:\\s*$`, 'm').test(spec) ? ok(`path ${pathKey}`) : bad(`the contract must declare the path ${pathKey}`);
  for (const op of ['createNotification', 'listNotifications', 'getHealth', 'getStatement']) new RegExp(`operationId:\\s*${op}\\b`).test(spec) ? ok(`operationId ${op}`) : bad(`the contract needs an operation with operationId: ${op}`);
  for (const schema of ['NewNotification', 'Notification', 'ProblemDetail']) new RegExp(`^\\s{4}${schema}:\\s*$`, 'm').test(spec) ? ok(`schema ${schema}`) : bad(`components.schemas.${schema} missing`);
  /application\/problem\+json/.test(spec) ? ok('errors are declared as application/problem+json') : bad('declare the 400 response as application/problem+json (ProblemDetail)');
  /format:\s*number/.test(spec) ? ok('money is type: string, format: number (as in the Ledger contract)') : bad('declare amount as type: string, format: number — the same Money convention as ledger-api.yaml');
}

// 2. The contract project and its generate target.
const contract = json(p('libs/notifications-contract/project.json'));
if (!contract) bad('libs/notifications-contract/project.json missing or not JSON');
else {
  contract.name === 'notifications-contract' ? ok('project is named notifications-contract') : bad('name the project "notifications-contract"');
  /openapi-generator-cli validate/.test(JSON.stringify(contract.targets?.validate ?? {})) ? ok('validate target runs openapi-generator-cli validate') : bad('add a validate target (openapi-generator-cli validate -i …notifications-api.yaml)');
  const gen = contract.targets?.['generate-ts'];
  const cmd = JSON.stringify(gen?.options ?? {});
  gen?.executor === 'nx:run-commands' ? ok('generate-ts uses nx:run-commands') : bad('notifications-contract:generate-ts must use the nx:run-commands executor');
  /-g\s+typescript-fetch|--generator-name[= ]typescript-fetch/.test(cmd) ? ok('generator: typescript-fetch') : bad('generate-ts must run openapi-generator-cli generate -g typescript-fetch');
  /--global-property[= ][^"]*\bmodels\b/.test(cmd) ? ok('--global-property models: only the model types are generated, no fetch client') : bad('pass --global-property models (…) so only models are generated');
  gen?.cache === true ? ok('generate-ts is cacheable') : bad('set "cache": true on generate-ts');
  JSON.stringify(gen?.inputs ?? []).includes('openapi') ? ok('inputs include the contract files') : bad('generate-ts inputs must include the openapi folder');
  JSON.stringify(gen?.outputs ?? []).includes('generated/ts') ? ok('outputs declare generated/ts') : bad('generate-ts outputs must include "{projectRoot}/generated/ts"');
}
const git = (...args) => { try { return execFileSync('git', args, { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch (e) { return null; } };
git('check-ignore', '-q', 'libs/notifications-contract/generated/ts/models/index.ts') !== null ? ok('libs/notifications-contract/generated is git-ignored') : bad('git-ignore libs/notifications-contract/generated/ — generated code is rebuilt, never committed');
(git('ls-files', 'libs/notifications-contract/generated') ?? '').trim() === '' ? ok('no generated file is tracked by git') : bad('generated files are committed: git rm -r --cached libs/notifications-contract/generated');
const alias = json(p('tsconfig.base.json'))?.compilerOptions?.paths?.['@ledger/notifications-contract'];
alias && /libs\/notifications-contract\/generated\/ts/.test(JSON.stringify(alias)) ? ok('tsconfig.base.json maps @ledger/notifications-contract to the generated models') : bad('add "@ledger/notifications-contract": ["./libs/notifications-contract/generated/ts/models/index.ts"] to tsconfig.base.json paths');

// 3. The Express application project.
const app = json(p('apps/notifications/project.json'));
if (!app) bad('apps/notifications/project.json missing or not JSON');
else {
  app.name === 'notifications' ? ok('project is named notifications') : bad('name the project "notifications"');
  for (const t of ['build', 'serve', 'test']) app.targets?.[t] ? ok(`target ${t}`) : bad(`apps/notifications/project.json needs a ${t} target`);
  /generate-ts/.test(JSON.stringify(app.targets?.build?.dependsOn ?? [])) ? ok('build dependsOn generate-ts (the types exist before tsc runs)') : bad('notifications:build must depend on the generate-ts target ("dependsOn": ["^generate-ts"])');
  const tags = app.tags ?? [];
  tags.filter((t) => t.startsWith('type:')).length === 1 && tags.filter((t) => t.startsWith('scope:')).length === 1 ? ok(`tags: ${tags.join(', ')}`) : bad('give the project one type: and one scope: tag (lesson 35)');
}
const srcDir = p('apps/notifications/src');
const sources = [];
const walk = (dir) => { if (!existsSync(dir)) return; for (const e of readdirSync(dir)) { const f = path.join(dir, e); if (statSync(f).isDirectory()) walk(f); else if (/\.(m?ts)$/.test(e) && !/\.spec\.ts$/.test(e)) sources.push(f); } };
walk(srcDir);
for (const f of ['main.ts', 'app.ts']) existsSync(path.join(srcDir, f)) ? ok(`src/${f}`) : bad(`apps/notifications/src/${f} missing`);
const all = sources.map((f) => ({ f: path.relative(repoDir, f), s: read(f) }));
const importsOf = (name) => all.filter(({ s }) => new RegExp(`import\\s+(type\\s+)?\\{[^}]*\\b${name}\\b[^}]*\\}\\s+from\\s+['"]@ledger/notifications-contract['"]`).test(s)).map(({ f }) => f);
for (const model of ['NewNotification', 'Notification']) { const users = importsOf(model); users.length > 0 ? ok(`${model} is imported from @ledger/notifications-contract (${users.join(', ')})`) : bad(`no source file imports the generated ${model} type from '@ledger/notifications-contract'`); }
const handDeclared = all.filter(({ s }) => /\b(interface|type)\s+(NewNotification|Notification)\b/.test(s)).map(({ f }) => f);
handDeclared.length === 0 ? ok('no hand-written copy of the Notification/NewNotification types') : bad(`delete the hand-written Notification types in ${handDeclared.join(', ')} — import the generated ones`);
const appTs = existsSync(path.join(srcDir, 'app.ts')) ? read(path.join(srcDir, 'app.ts')) : '';
/export\s+function\s+createApp\b|export\s+const\s+createApp\b/.test(appTs) ? ok('app.ts exports createApp() (the app can be built without listening — that is what the tests use)') : bad('app.ts must export createApp()');
/express\.json\(\)/.test(all.map(({ s }) => s).join('\n')) ? ok('express.json() parses request bodies') : bad('register express.json() before the routes');
/\.listen\(/.test(appTs) ? bad('app.ts must not call listen() — main.ts does; tests need an app that is not bound to a port') : ok('app.ts does not listen (main.ts does)');
const rootPkg = json(p('package.json'));
/^[\^~]?5\./.test(rootPkg?.dependencies?.express ?? '') ? ok(`express ${rootPkg.dependencies.express}`) : bad('express 5 must be in package.json dependencies');

// 4. The project graph knows the service reads the contract.
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-graph-'));
try {
  const file = path.join(tmp, 'graph.json');
  execFileSync('npx', ['nx', 'graph', `--file=${file}`], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } });
  const deps = JSON.parse(read(file)).graph.dependencies?.notifications ?? [];
  deps.some((d) => d.target === 'notifications-contract') ? ok('project graph: notifications → notifications-contract') : bad('the project graph has no edge notifications → notifications-contract (import the generated types through the @ledger/notifications-contract alias)');
} catch (e) { bad(`nx graph --file failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); } finally { rmSync(tmp, { recursive: true, force: true }); }

console.log(failures === 0 ? '\nChecked: one contract, generated models, an Express app typed by them.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
