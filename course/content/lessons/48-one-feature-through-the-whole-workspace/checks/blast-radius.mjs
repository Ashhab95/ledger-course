// Lesson 48 check: does the workspace KNOW what the memo touched?
// For one file of each tier, ask Nx which projects a change to that file affects (`--files`, so the answer does not
// depend on git history or on what else is edited — it is a pure function of the project graph). Whatever file the
// feature touched, the end-to-end suite must be in the answer; and no project that cannot be affected may be.
import { execFileSync } from 'node:child_process';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };

function affected(file, extra = []) {
  const out = execFileSync('npx', ['nx', 'show', 'projects', '--affected', `--files=${file}`, ...extra, '--json'], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } }).toString();
  return JSON.parse(out.slice(out.lastIndexOf('[')));
}

const API = 'apps/ledger-api';
const cases = [
  { file: `${API}/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`, tier: 'the service (ledger-core)', must: ['ledger-api', 'ledger-web-e2e'], mustNot: ['notifications', 'rates-service', 'ledger-web', 'api-client'] },
  { file: `${API}/ledger-core/src/main/resources/db/migration/V3__create_transactions.sql`, tier: 'a migration', must: ['ledger-api', 'ledger-web-e2e'], mustNot: ['notifications', 'ledger-web'] },
  { file: `${API}/ledger-app/src/main/java/dev/ledger/notifications/TransferNotifier.java`, tier: 'the notifier (ledger-app)', must: ['ledger-api', 'ledger-web-e2e'], mustNot: ['notifications', 'ledger-web'] },
  { file: 'libs/api-contract/openapi/ledger-api.yaml', tier: 'the presentation contract', must: ['api-client', 'ledger-api', 'web-data-access', 'web-feature-accounts', 'ledger-web', 'ledger-web-e2e'], mustNot: ['notifications', 'notifications-client', 'rates-service'] },
  { file: 'libs/notifications-contract/openapi/notifications-api.yaml', tier: 'the notifications contract', must: ['notifications', 'notifications-client', 'ledger-api', 'web-feature-accounts', 'ledger-web', 'ledger-web-e2e'], mustNot: ['api-client', 'web-data-access', 'rates-service'] },
  { file: 'apps/notifications/src/routes/statements.ts', tier: 'the Express service', exactly: ['notifications', 'ledger-web-e2e'] },
  { file: 'libs/web/feature-accounts/src/lib/transfer-form.html', tier: 'the Angular form', exactly: ['web-feature-accounts', 'ledger-web', 'ledger-web-e2e'] },
  { file: 'apps/rates-service/src/main/resources/application.yaml', tier: 'the rates service (untouched by the memo, started by the e2e suite)', exactly: ['rates-service', 'ledger-web-e2e'] },
];

try {
  for (const c of cases) {
    const got = affected(c.file);
    const missing = (c.must ?? c.exactly).filter((name) => !got.includes(name));
    const extra = c.exactly ? got.filter((name) => !c.exactly.includes(name)) : (c.mustNot ?? []).filter((name) => got.includes(name));
    if (missing.length === 0 && extra.length === 0) ok(`${c.tier}: ${c.file.split('/').pop()} → ${got.filter((n) => !n.startsWith('dev.ledger:')).join(', ')}`);
    else bad(`${c.tier}: a change to ${c.file} affects [${got.join(', ')}]${missing.length ? ` — MISSING ${missing.join(', ')}` : ''}${extra.length ? ` — should NOT include ${extra.join(', ')}` : ''}`);
  }
  // …and at the level of tasks: `nx affected -t test` after a Java change must have something to run.
  const withTest = affected(`${API}/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`, ['--withTarget=test']);
  withTest.includes('ledger-api') ? ok('nx affected -t test after a change to TransferService.java selects ledger-api:test') : bad(`after a change to TransferService.java, "nx affected -t test" selects [${withTest.join(', ')}] — the backend's own tests are not in it. The .java files belong to the inferred Maven projects (dev.ledger:ledger-core, …), whose targets are named mvn-*; the project whose test/build targets you actually run, ledger-api, does not depend on them yet.`);
  const withE2e = affected('apps/rates-service/src/main/resources/application.yaml', ['--withTarget=e2e']);
  withE2e.includes('ledger-web-e2e') ? ok('nx affected -t e2e after a change in rates-service selects ledger-web-e2e:e2e') : bad('the e2e suite starts FOUR processes (playwright.config.mts) but its project depends on three: a change in apps/rates-service does not re-run it');
} catch (error) {
  bad(`nx show projects --affected failed: ${String(error.stderr ?? error.message).trim().split('\n').slice(-3).join(' | ')}`);
}

console.log(failures === 0 ? '\nChecked: whichever tier the feature touched, the end-to-end suite is affected — and nothing unrelated is.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
