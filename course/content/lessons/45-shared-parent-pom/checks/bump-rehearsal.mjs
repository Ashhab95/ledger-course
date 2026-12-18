// Lesson 45 check: the bump workflow, on a THROW-AWAY COPY (platform/, apps/ledger-api, the contracts) with a private
// local repository chained in front of the real one — nothing in the workspace or under ~/.m2 is written.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
if (!existsSync(path.join(repoDir, 'platform/ledger-parent/pom.xml')) || !existsSync(path.join(repoDir, 'platform/repo'))) { bad('platform/ledger-parent/pom.xml and platform/repo must exist before the bump can be rehearsed'); process.exit(1); }

const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-parent-bump-'));
try {
  const skip = (src) => !/[\\/](target|data|node_modules)$/.test(src);
  cpSync(path.join(repoDir, 'platform'), path.join(tmp, 'platform'), { recursive: true, filter: skip });
  cpSync(path.join(repoDir, 'apps/ledger-api'), path.join(tmp, 'apps/ledger-api'), { recursive: true, filter: skip });
  for (const lib of ['api-contract', 'notifications-contract', 'rates-contract']) if (existsSync(path.join(repoDir, 'libs', lib, 'openapi'))) cpSync(path.join(repoDir, 'libs', lib, 'openapi'), path.join(tmp, 'libs', lib, 'openapi'), { recursive: true });
  const local = [`-Dmaven.repo.local=${path.join(tmp, 'local-repo')}`, `-Dmaven.repo.local.tail=${path.join(os.homedir(), '.m2', 'repository')}`];
  const mvnw = path.join(tmp, 'apps/ledger-api/mvnw');
  const run = (cwd, ...args) => spawnSync(mvnw, ['-B', '-ntp', ...local, ...args], { cwd: path.join(tmp, cwd), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  const lines = (r, re) => (r.stdout + r.stderr).split('\n').filter((l) => re.test(l)).slice(0, 6).join('\n');
  const apiPom = () => readFileSync(path.join(tmp, 'apps/ledger-api/pom.xml'), 'utf8');
  const parentVersion = () => (apiPom().match(/<artifactId>ledger-parent<\/artifactId>\s*<version>([^<]+)</) ?? [])[1];
  const before = parentVersion();

  // 1. The platform team releases 1.2.0.
  let r = run('platform/ledger-parent', 'versions:set', '-DnewVersion=1.2.0', '-DgenerateBackupPoms=false');
  if (r.status === 0) r = run('platform/ledger-parent', 'deploy', '-DaltDeploymentRepository=ledger-platform::file:../repo');
  r.status === 0 && existsSync(path.join(tmp, 'platform/repo/dev/ledger-platform/ledger-parent/1.2.0/ledger-parent-1.2.0.pom')) ? ok('ledger-parent 1.2.0 released into the (copied) repository') : bad(`releasing the parent failed:\n${lines(r, /ERROR|BUILD/)}`);

  // 2. The service team sees it and adopts it.
  r = run('apps/ledger-api', '-N', 'versions:display-parent-updates');
  new RegExp(`ledger-parent[ .]+${before?.replace(/\./g, '\\.')} -> 1\\.2\\.0`).test(r.stdout) ? ok(`versions:display-parent-updates: ledger-parent ${before} -> 1.2.0`) : bad(`versions:display-parent-updates should report ${before} -> 1.2.0:\n${lines(r, /parent|->|ERROR/)}`);
  r = run('apps/ledger-api', '-N', 'versions:update-parent', '-DgenerateBackupPoms=false');
  parentVersion() === '1.2.0' ? ok('versions:update-parent rewrote <parent><version> to 1.2.0') : bad(`after versions:update-parent the parent version is ${parentVersion()}:\n${lines(r, /ERROR|BUILD/)}`);
  r = run('apps/ledger-api', '-q', 'validate');
  r.status === 0 ? ok('the reactor validates under the new parent (resolved from the repository)') : bad(`./mvnw validate failed under the new parent:\n${lines(r, /ERROR/)}`);

  // 3. A version nobody published.
  writeFileSync(path.join(tmp, 'apps/ledger-api/pom.xml'), apiPom().replace(/(<artifactId>ledger-parent<\/artifactId>\s*<version>)[^<]+</, '$19.9.9<'));
  r = run('apps/ledger-api', '-q', 'validate');
  r.status !== 0 && /Non-resolvable parent POM/.test(r.stdout + r.stderr) ? ok('a parent version that is not in the repository: "Non-resolvable parent POM" (the build stops before any module is read)') : bad('referencing ledger-parent 9.9.9 should fail with "Non-resolvable parent POM"');
} catch (e) { bad(`bump rehearsal crashed: ${e.message}`); } finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(failures === 0 ? '\nChecked: release the parent, see the update, adopt it — and what a missing version looks like.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
