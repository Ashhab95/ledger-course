// Lesson 29 check: codegen is a first-class, cached Nx task, and the app consumes the generated client through adapters.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { webLayout } from '../../../../../scripts/lib/web-layout.mjs';
const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => readFileSync(f, 'utf8');

const pj = path.join(repoDir, 'libs/api-client/project.json');
if (!existsSync(pj)) { bad('libs/api-client/project.json missing'); process.exit(1); }
const proj = JSON.parse(read(pj));
const gen = proj.targets?.generate;
gen?.executor === 'nx:run-commands' ? ok('generate target uses nx:run-commands') : bad('api-client:generate must use the nx:run-commands executor');
gen?.cache === true ? ok('generate is cacheable (cache: true)') : bad('set "cache": true on the generate target');
JSON.stringify(gen?.inputs ?? []).includes('libs/api-contract/openapi') ? ok('inputs include the contract files ({workspaceRoot}/libs/api-contract/openapi/**/*) — the hash changes only when the spec changes') : bad('inputs must include "{workspaceRoot}/libs/api-contract/openapi/**/*"');
JSON.stringify(gen?.outputs ?? []).includes('src/generated') ? ok('outputs declare libs/api-client/src/generated (what the cache restores)') : bad('outputs must include "{projectRoot}/src/generated"');
(proj.implicitDependencies ?? []).includes('api-contract') ? ok('api-client implicitly depends on api-contract (the graph edge nx affected needs)') : bad('add "implicitDependencies": ["api-contract"] to libs/api-client/project.json');
const cmds = JSON.stringify(gen?.options ?? {});
/typescript-angular/.test(cmds) && /ngVersion=22/.test(cmds) ? ok('generator typescript-angular with ngVersion=22.x') : bad('the command must run openapi-generator-cli generate -g typescript-angular … with ngVersion=22.x');
/useSingleRequestParameter=true/.test(cmds) && /providedIn=root/.test(cmds) ? ok('useSingleRequestParameter + providedIn=root') : bad('additional-properties should include providedIn=root,useSingleRequestParameter=true');

const web = JSON.parse(read(path.join(repoDir, 'apps/ledger-web/project.json')));
const dep = (t) => JSON.stringify(web.targets?.[t]?.dependsOn ?? []).includes('"api-client"') && JSON.stringify(web.targets?.[t]?.dependsOn ?? []).includes('"generate"');
['build', 'serve', 'test'].every(dep) ? ok('ledger-web build/serve/test dependsOn {projects:["api-client"], target:"generate"}') : bad('add "dependsOn": [{ "projects": ["api-client"], "target": "generate" }] to ledger-web\'s build, serve and test targets');

const tsb = JSON.parse(read(path.join(repoDir, 'tsconfig.base.json')));
tsb.compilerOptions?.paths?.['@ledger/api-client'] ? ok('tsconfig.base.json maps @ledger/api-client') : bad('add "@ledger/api-client": ["libs/api-client/src/index.ts"] to tsconfig.base.json paths');
/libs\/api-client\/src\/generated/.test(read(path.join(repoDir, '.gitignore'))) ? ok('generated client is git-ignored (regenerated, never edited)') : bad('git-ignore libs/api-client/src/generated/');
const idx = path.join(repoDir, 'libs/api-client/src/index.ts');
existsSync(idx) && /generated/.test(read(idx)) ? ok('libs/api-client/src/index.ts re-exports the generated code') : bad('libs/api-client/src/index.ts must export * from "./generated"');
for (const f of ['package.json', 'README.md', 'git_push.sh']) !existsSync(path.join(repoDir, 'libs/api-client/src/generated', f)) ? ok(`no stray generated ${f}`) : bad(`remove the generated ${f} (second command in the target) — it confuses tooling`);

// Lesson 36+: the adapters live in libs/web/data-access; the layout helper finds them in either place.
const layout = webLayout(path.join(repoDir, 'apps', 'ledger-web'));
const accountsApi = path.join(repoDir, 'apps/ledger-web/src/app/accounts/accounts-api.ts');
if (layout.exists(accountsApi)) { const s = layout.read(accountsApi); /from '@ledger\/api-client'/.test(s) && /AccountsService/.test(s) ? ok('AccountsApi is now an adapter over the generated AccountsService') : bad('AccountsApi should inject the generated AccountsService from @ledger/api-client and delegate to it'); !/HttpClient\b/.test(s.replace(/import[^\n]*\n/g, '')) ? ok('AccountsApi no longer calls HttpClient directly') : bad('remove direct HttpClient calls from AccountsApi — the generated service owns the HTTP'); } else bad('apps/ledger-web/src/app/accounts/accounts-api.ts missing (keep it as the adapter)');
const transfersApi = path.join(repoDir, 'apps/ledger-web/src/app/transfers/transfers-api.ts');
layout.exists(transfersApi) && /TransfersService/.test(layout.read(transfersApi)) ? ok('TransfersApi delegates to the generated TransfersService') : bad('TransfersApi should delegate to the generated TransfersService');
/provideApi\(/.test(read(path.join(repoDir, 'apps/ledger-web/src/app/app.config.ts'))) ? ok("app.config.ts provides the client base path (provideApi(''), relative so the dev proxy applies)") : bad("call provideApi('') in app.config.ts providers — otherwise the client targets http://localhost:8080 directly");

const graph = JSON.parse(execFileSync('npx', ['nx', 'show', 'project', 'api-client', '--json'], { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
(graph.implicitDependencies ?? []).includes('api-contract') && graph.targets?.generate?.cache === true ? ok('nx show project api-client confirms cache + implicit dependency') : bad('nx show project api-client should report targets.generate.cache=true and implicitDependencies [api-contract]');
console.log(failures === 0 ? '\nChecked: the Angular client is generated, cached, and consumed through adapters.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
