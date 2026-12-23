// Lesson 25 check (3/3): a test that cannot fail is not a test. Flip the badge threshold in account-card.ts
// (`< 10` → `> 10`), run ONLY the learner's account-card.spec.ts, and demand a failing run. Always restore the file.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { webLayout } from '../../../../../scripts/lib/web-layout.mjs';

const repoDir = process.argv[2];
// Lesson 36+: account-card.ts and its spec live in libs/web/ui; the layout helper finds them in either place.
const layout = webLayout(path.join(repoDir, 'apps', 'ledger-web'));
const target = layout.find(path.join(repoDir, 'apps/ledger-web/src/app/accounts/account-card.ts'))[0] ?? path.join(repoDir, 'apps/ledger-web/src/app/accounts/account-card.ts');
const learnerSpec = layout.find(path.join(repoDir, 'apps/ledger-web/src/app/accounts/account-card.spec.ts'))[0] ?? path.join(repoDir, 'apps/ledger-web/src/app/accounts/account-card.spec.ts');
const project = existsSync(learnerSpec) ? (layout.projectOf(learnerSpec)?.name ?? 'ledger-web') : 'ledger-web';
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => console.log(`  ✘ ${m}`);

if (!existsSync(target)) { bad('apps/ledger-web/src/app/accounts/account-card.ts not found'); process.exit(1); }
if (!existsSync(learnerSpec)) { bad('apps/ledger-web/src/app/accounts/account-card.spec.ts not found — write it first (check 1)'); process.exit(1); }

const original = readFileSync(target, 'utf8');
const mutated = original.replace(/<\s*10\b/, '> 10');
if (mutated === original) {
  bad('could not find the `< 10` comparison in account-card.ts — keep the low-balance rule as `Number(...) < 10` so this check can flip it');
  process.exit(1);
}

// Belt and braces: a copy outside the repo survives even a SIGKILL. Its path is printed so it can be restored by hand.
const backupDir = mkdtempSync(path.join(os.tmpdir(), 'ledger-sabotage-'));
const backup = path.join(backupDir, 'account-card.ts');
copyFileSync(target, backup);
console.log(`  · backup of account-card.ts: ${backup}`);

let restored = false;
function restore() {
  if (restored) return;
  restored = true;
  writeFileSync(target, original);
  if (readFileSync(target, 'utf8') === original) {
    ok('account-card.ts restored');
    rmSync(backupDir, { recursive: true, force: true });
  } else {
    bad(`account-card.ts could NOT be restored — copy it back from ${backup}`);
  }
}

let child;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    console.log(`\n  · ${signal} received — restoring account-card.ts`);
    child?.kill('SIGTERM');
    restore();
    process.exit(130);
  });
}
process.on('exit', restore);

function runLearnerSpec() {
  return new Promise((resolve) => {
    // Only the learner's file: the course's own *.lesson-18.spec.ts would also fail and mask a weak spec.
    const args = ['nx', 'test', project, '--include=**/account-card.spec.ts', '--skip-nx-cache', '--output-style=static'];
    child = spawn('npx', args, { cwd: repoDir, env: { ...process.env, CI: 'true', NX_DAEMON: 'false', FORCE_COLOR: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => resolve({ code, out }));
  });
}

let exitCode = 1;
try {
  writeFileSync(target, mutated);
  ok('threshold flipped: `< 10` → `> 10` (a 5.00 balance no longer gets the badge)');
  const { code, out } = await runLearnerSpec();
  const compileError = /error TS\d+|NG\d{4}|Could not resolve/.test(out);
  const testsFailed = /\d+ failed/.test(out);
  if (compileError) {
    bad('the sabotaged build did not even compile — this check needs a test failure, not a compile error');
    console.log(out.split('\n').slice(-25).join('\n'));
  } else if (code !== 0 && testsFailed) {
    ok('your account-card.spec.ts FAILED against the sabotaged component — it really checks the badge rule');
    exitCode = 0;
  } else if (code === 0) {
    bad('your account-card.spec.ts still PASSES with the threshold flipped — the "below 10" test is not asserting the badge');
    console.log(out.split('\n').slice(-20).join('\n'));
  } else {
    bad(`the test run exited with ${code} but no failing tests were reported`);
    console.log(out.split('\n').slice(-25).join('\n'));
  }
} finally {
  restore();
}
process.exit(exitCode);
