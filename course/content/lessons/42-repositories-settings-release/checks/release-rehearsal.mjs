// Lesson 42 check: SNAPSHOT vs release, demonstrated on a THROW-AWAY COPY of the reactor so the learner's POMs and
// target/ folders are never touched. Deploys go to a file repository inside the temp folder.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { platformParentPom, platformParentInheritsBoot } from '../../../../../scripts/lib/pom-chain.mjs';

const apiDir = process.argv[2];
const repoDir = path.resolve(apiDir, '../..');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };

// Safety first: `deploy` runs `install` on the way. Without the switch in the parent POM this rehearsal would itself
// write Ledger modules into ~/.m2 — so it does not start until the switch is there.
const parentPom = readFileSync(path.join(apiDir, 'pom.xml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
if (!/<maven\.install\.skip>\s*true\s*<\/maven\.install\.skip>/.test(parentPom + platformParentPom(apiDir))) {
  console.log('  ✘ the parent POM does not set <maven.install.skip>true</maven.install.skip> yet — add it first (deploy runs install; Ledger must never be installed into ~/.m2). The rehearsal was not run.');
  process.exit(1);
}
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-release-'));
const copyApi = path.join(tmp, 'apps/ledger-api');
const repo = path.join(tmp, 'staging-repo');
try {
  // Same relative layout as the workspace: the POMs reach the contracts through ../../../libs/…
  cpSync(apiDir, copyApi, { recursive: true, filter: (src) => !/[\\/](target|data)$/.test(src) });
  // lesson 45: the reactor's parent is resolved from platform/repo (file:../../platform/repo) — the copy needs it too
  if (existsSync(path.join(repoDir, 'platform/repo'))) cpSync(path.join(repoDir, 'platform/repo'), path.join(tmp, 'platform/repo'), { recursive: true });
  for (const lib of ['api-contract', 'notifications-contract', 'rates-contract'].filter((l) => existsSync(path.join(repoDir, 'libs', l, 'openapi')))) cpSync(path.join(repoDir, 'libs', lib, 'openapi'), path.join(tmp, 'libs', lib, 'openapi'), { recursive: true });

  // A private local repository for the rehearsal, with the real one chained behind it READ-ONLY (maven.repo.local.tail,
  // Maven 3.9): dependencies are found without downloading again, and the bookkeeping that `deploy` writes into the
  // local repository (maven-metadata-local.xml, resolver-status.properties) lands in the temp folder, not in ~/.m2.
  const localRepo = path.join(tmp, 'local-repo');
  const realRepo = path.join(os.homedir(), '.m2', 'repository');
  const mvn = (...args) => spawnSync('./mvnw', ['-B', '-ntp', `-Dmaven.repo.local=${localRepo}`, `-Dmaven.repo.local.tail=${realRepo}`, ...args], { cwd: copyApi, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  const deploy = () => mvn('-DskipTests', 'deploy', `-DaltDeploymentRepository=local::file:${path.relative(copyApi, repo)}`);
  const tail = (r) => (r.stdout + r.stderr).split('\n').filter((l) => /ERROR|BUILD/.test(l)).slice(0, 12).join('\n');
  const files = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
  const appDir = path.join(repo, 'dev/ledger/ledger-app');

  // 1. The current version is a SNAPSHOT: every deploy gets its own timestamped file name.
  let r = deploy();
  if (r.status !== 0) bad(`./mvnw deploy failed for the current version:\n${tail(r)}`);
  else {
    r = deploy();
    const snap = files(path.join(appDir, '1.1.0-SNAPSHOT'));
    const jars = snap.filter((f) => /^ledger-app-1\.1\.0-\d{8}\.\d{6}-\d+\.jar$/.test(f)).sort();
    jars.length === 2 && /-1\.jar$/.test(jars[0]) && /-2\.jar$/.test(jars[1]) ? ok(`two SNAPSHOT deploys → two files: ${jars.join(', ')}`) : bad(`expected ledger-app-1.1.0-<yyyymmdd.hhmmss>-1.jar and …-2.jar in 1.1.0-SNAPSHOT/, found: ${snap.filter((f) => f.endsWith('.jar')).join(', ') || 'none'}`);
    !snap.includes('ledger-app-1.1.0-SNAPSHOT.jar') ? ok('no file is literally named …-SNAPSHOT.jar in a remote repository') : bad('found ledger-app-1.1.0-SNAPSHOT.jar in the deployment repository — deploy should write timestamped names');
    /<buildNumber>2<\/buildNumber>/.test(existsSync(path.join(appDir, '1.1.0-SNAPSHOT/maven-metadata.xml')) ? readFileSync(path.join(appDir, '1.1.0-SNAPSHOT/maven-metadata.xml'), 'utf8') : '') ? ok('maven-metadata.xml points at the latest snapshot (buildNumber 2)') : bad('1.1.0-SNAPSHOT/maven-metadata.xml should record buildNumber 2');
  }

  // 2. A release: one version, one file name, for ever.
  r = mvn('versions:set', '-DnewVersion=1.0.0', '-DgenerateBackupPoms=false');
  if (r.status !== 0) bad(`versions:set -DnewVersion=1.0.0 failed:\n${tail(r)}`);
  else {
    r = deploy();
    if (r.status !== 0) bad(`./mvnw deploy failed for 1.0.0:\n${tail(r)}`);
    else {
      const rel = files(path.join(appDir, '1.0.0'));
      rel.includes('ledger-app-1.0.0.jar') && rel.includes('ledger-app-1.0.0.pom') ? ok('release deploy → ledger-app-1.0.0.jar and ledger-app-1.0.0.pom (no timestamp)') : bad(`expected ledger-app-1.0.0.jar in 1.0.0/, found: ${rel.join(', ') || 'nothing'}`);
      for (const module of ['ledger-api', 'ledger-contract', 'ledger-core']) files(path.join(repo, 'dev/ledger', module, '1.0.0')).some((f) => f.endsWith('-1.0.0.pom')) ? ok(`${module} 1.0.0 deployed too (the whole reactor is released together)`) : bad(`${module}-1.0.0.pom missing from the deployment repository`);
      /<release>1\.0\.0<\/release>/.test(existsSync(path.join(appDir, 'maven-metadata.xml')) ? readFileSync(path.join(appDir, 'maven-metadata.xml'), 'utf8') : '') ? ok('ledger-app/maven-metadata.xml: <release>1.0.0</release>') : bad('ledger-app/maven-metadata.xml should name 1.0.0 as the release');
      statSync(path.join(appDir, '1.0.0/ledger-app-1.0.0.jar')).size > 10_000_000 ? ok('the deployed ledger-app jar is the executable (repackaged) one') : bad('ledger-app-1.0.0.jar is suspiciously small — is the Boot repackage still part of the build?');
    }
  }

  // 3. Nothing reached the local repository.
  const local = path.join(os.homedir(), '.m2/repository/dev/ledger');
  const artifacts = [];
  const walk = (dir) => { if (!existsSync(dir)) return; for (const e of readdirSync(dir)) { const f = path.join(dir, e); if (statSync(f).isDirectory()) walk(f); else if (/\.(jar|pom)$/.test(e)) artifacts.push(path.relative(local, f)); } };
  walk(local);
  artifacts.length === 0 ? ok('~/.m2/repository/dev/ledger holds no Ledger artifact: deploy ran install, install was skipped') : bad(`Ledger artifacts were installed into ~/.m2 (${artifacts.slice(0, 3).join(', ')}) — set maven.install.skip in the parent POM and delete them: rm -rf ~/.m2/repository/dev/ledger`);
} catch (e) { bad(`release rehearsal crashed: ${e.message}`); } finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(failures === 0 ? '\nChecked: a SNAPSHOT is a moving name, a release is a fixed one.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
