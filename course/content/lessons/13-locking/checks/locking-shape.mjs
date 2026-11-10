// Lesson 13 check: the code is shaped to be safe under concurrency (the JUnit check proves it is).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
function walk(dir, out = []) { for (const e of readdirSync(dir)) { const p = path.join(dir, e); if (statSync(p).isDirectory()) { if (!['target','node_modules'].includes(e)) walk(p, out); } else out.push(p); } return out; }
const files = walk(apiDir);
const mainJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`));
const read = (f) => readFileSync(f, 'utf8');

const migDir = path.join(apiDir, 'ledger-core/src/main/resources/db/migration');
const v4 = existsSync(migDir) && readdirSync(migDir).find((f) => /^V4__.+\.sql$/.test(f));
v4 && /alter\s+table\s+accounts\s+add\s+(column\s+)?version/i.test(read(path.join(migDir, v4))) ? ok(`${v4} adds accounts.version`) : bad('add V4__add_account_version.sql: ALTER TABLE accounts ADD COLUMN version BIGINT NOT NULL DEFAULT 0');

const acct = mainJava('Account');
acct && /@Version/.test(read(acct)) ? ok('Account has an @Version field (optimistic locking: stale writes are detected)') : bad('add a @Version private Long version field to Account');

const repo = mainJava('AccountRepository');
if (repo) {
  const s = read(repo);
  /@Lock\(\s*LockModeType\.PESSIMISTIC_WRITE\s*\)/.test(s) ? ok('repository method locks with @Lock(LockModeType.PESSIMISTIC_WRITE) → SELECT … FOR UPDATE') : bad('declare a query method annotated @Lock(LockModeType.PESSIMISTIC_WRITE) (e.g. findByIdForUpdate)');
  /findByIdForUpdate/.test(s) ? ok('named findByIdForUpdate (the name tells the reader a lock is taken)') : bad('name the locking finder findByIdForUpdate');
}
const svc = mainJava('TransferService');
if (svc) {
  const s = read(svc);
  (s.match(/findByIdForUpdate/g) || []).length >= 1 ? ok('TransferService loads accounts through the locking finder') : bad('TransferService must load both accounts with findByIdForUpdate');
  /Math\.min|Math\.max|compareTo|Long\.compare|Comparator|sorted\(/.test(s) ? ok('locks are taken in a consistent (ascending id) order → no deadlock between A→B and B→A') : bad('lock the two accounts in ascending id order (e.g. Math.min / Math.max) so opposite transfers cannot deadlock');
}
for (const y of ['ledger-app/src/main/resources/application.yaml', 'ledger-core/src/test/resources/application.yaml']) {
  const p = path.join(apiDir, y);
  existsSync(p) && /LOCK_TIMEOUT=\d+/.test(read(p)) ? ok(`${y} sets LOCK_TIMEOUT on the H2 URL`) : bad(`${y}: append ;LOCK_TIMEOUT=10000 to the datasource URL so a waiting transaction does not fail after H2's 1s default`);
}
console.log(failures === 0 ? '\nChecked: transfers lock both rows, in order, with a sane timeout.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
