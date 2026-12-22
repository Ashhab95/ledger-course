// Lesson 48 check (structure): the optional memo is in every place it has to be — and in none it must not be.
// Text checks only: they say WHERE each change belongs; the test checks say whether it works.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
const yaml = (s) => s.replace(/\s+#.*$/gm, '').replace(/^\s*#.*$/gm, '');

/** The text of one schema under components.schemas (4-space indent), up to the next schema. */
function schema(spec, name) {
  const m = new RegExp(`^    ${name}:\\s*\\n((?:(?:      .*)?\\n)*)`, 'm').exec(spec);
  return m ? m[1] : '';
}
/** Does this schema have a `memo` property that is a ≤140 string (inline or through a $ref to such a schema)? */
function memoOf(spec, name) {
  const body = schema(spec, name);
  const m = /^        memo:\s*\n((?:          .*\n)+)/m.exec(body);
  if (!m) return { present: false };
  let def = m[1];
  const ref = /\$ref:\s*['"]#\/components\/schemas\/(\w+)['"]/.exec(def);
  if (ref) def = schema(spec, ref[1]);
  const required = /^      required:\s*\[([^\]]*)\]/m.exec(body)?.[1] ?? '';
  return { present: true, string: /type:\s*string/.test(def), max: /maxLength:\s*140\b/.test(def), nullable: /nullable:\s*true/.test(def), required: /\bmemo\b/.test(required) };
}

// 1. The two contracts.
const contracts = [
  ['libs/api-contract/openapi/ledger-api.yaml', ['TransferRequest', 'Transfer', 'Transaction', 'ActivityItem'], 'TransferRequest'],
  ['libs/notifications-contract/openapi/notifications-api.yaml', ['NewNotification', 'Notification'], 'NewNotification'],
];
for (const [file, schemas, inbound] of contracts) {
  const spec = yaml(read(p(file)));
  for (const name of schemas) {
    const memo = memoOf(spec, name);
    if (!memo.present) { bad(`${file}: schema ${name} needs a "memo" property`); continue; }
    memo.string ? ok(`${path.basename(file)}: ${name}.memo is a string`) : bad(`${file}: ${name}.memo must be type: string`);
    !memo.required ? ok(`…and is NOT in ${name}'s required list (optional: existing clients keep working)`) : bad(`${file}: remove memo from ${name}.required — a new REQUIRED request property breaks every existing client, and a required response property is a promise the old rows cannot keep`);
    !memo.nullable ? ok('…and is not nullable (optional means absent, not null)') : bad(`${file}: ${name}.memo should not be "nullable: true" — leave the property out when there is no memo`);
    if (name === inbound) memo.max ? ok(`…with maxLength: 140 where it comes IN (${name})`) : bad(`${file}: ${name}.memo needs maxLength: 140 — the limit belongs in the contract, so both generators and every reader see it`);
  }
}

// 2. The database: a NEW migration.
const migrations = p('apps/ledger-api/ledger-core/src/main/resources/db/migration');
const files = existsSync(migrations) ? readdirSync(migrations).sort() : [];
const v8 = files.find((f) => /^V8__.+\.sql$/.test(f));
const sql = (f) => read(path.join(migrations, f)).replace(/--.*$/gm, '');
v8 && /ALTER\s+TABLE\s+transactions\s+ADD\s+(COLUMN\s+)?memo\s+VARCHAR\s*\(\s*140\s*\)/i.test(sql(v8)) ? ok(`${v8}: ALTER TABLE transactions ADD COLUMN memo VARCHAR(140)`) : bad('add a migration V8__<name>.sql with: ALTER TABLE transactions ADD COLUMN memo VARCHAR(140);');
v8 && !/memo\s+VARCHAR\s*\(\s*140\s*\)\s+NOT\s+NULL/i.test(sql(v8)) ? ok('…nullable (the rows that already exist have no memo)') : bad('the memo column must be nullable — existing rows have nothing to put there');
const edited = files.filter((f) => /^V[1-7]__/.test(f) && /memo/i.test(sql(f)));
edited.length === 0 ? ok('V1…V7 are untouched — an applied migration is never edited') : bad(`${edited.join(', ')} mentions memo: undo that edit. On a fresh in-memory database the application would start and the column would be there; on a database that already exists it refuses to start (Flyway: Migration checksum mismatch for migration version 3).`);
files.filter((f) => /^V\d+__/.test(f)).length === 8 ? ok('eight migrations, V1…V8') : bad(`expected exactly eight versioned migrations (found ${files.filter((f) => /^V\d+__/.test(f)).length})`);

// 3. ledger-core: stored, normalised once, carried by the event.
const core = p('apps/ledger-api/ledger-core/src/main/java/dev/ledger');
const entity = code(read(path.join(core, 'transaction/Transaction.java')));
/private\s+String\s+memo\s*;/.test(entity) && /getMemo\(\)/.test(entity) ? ok('Transaction entity: a memo field with a getter') : bad('Transaction.java: add `private String memo;` (mapped to the new column) and getMemo()');
!/@Column\([^)]*nullable\s*=\s*false[^)]*\)\s*private\s+String\s+memo/.test(entity) ? ok('…mapped as a nullable column') : bad('Transaction.memo must not be nullable = false');
const service = code(read(path.join(core, 'transfer/TransferService.java')));
/public\s+TransferResult\s+transfer\([^)]*String\s+memo[^)]*\)/.test(service) ? ok('TransferService.transfer(...) takes the memo') : bad('TransferService.transfer needs a `String memo` parameter (the course tests call transfer(from, to, amount, memo, username))');
/isBlank\(\)|strip\(\)|trim\(\)|StringUtils/.test(service) ? ok('…and decides in ONE place what "no memo" means (blank → none, trimmed)') : bad('normalise the memo in TransferService (blank → null, otherwise trimmed), so the row, the event and the receipt agree');
for (const [file, what] of [['transfer/TransferCompletedEvent.java', 'the after-commit event'], ['transfer/TransferResult.java', 'the receipt the service returns']]) {
  /record\s+\w+\([^)]*String\s+memo[^)]*\)/.test(code(read(path.join(core, file)))) ? ok(`${path.basename(file)}: carries the memo (${what})`) : bad(`${file}: add a \`String memo\` component — ${what} has to carry it`);
}

// 4. ledger-app: in at the door, out on four paths.
const app = p('apps/ledger-api/ledger-app/src/main/java/dev/ledger');
/getMemo\(\)/.test(code(read(path.join(app, 'transfer/TransferController.java')))) ? ok('TransferController passes request.getMemo() to the service') : bad('TransferController: pass request.getMemo() on to TransferService.transfer');
(code(read(path.join(app, 'web/ApiMapper.java'))).match(/\.memo\(/g) ?? []).length >= 2 ? ok('ApiMapper maps the memo twice: Transaction (history) and Transfer (receipt)') : bad('ApiMapper: set .memo(...) on BOTH the Transaction and the Transfer API models');
const notifier = code(read(path.join(app, 'notifications/TransferNotifier.java')));
(notifier.match(/\.memo\(/g) ?? []).length >= 2 ? ok('TransferNotifier sets memo on both notifications — a field of its own') : bad('TransferNotifier: set .memo(event.memo()) on the TRANSFER_SENT and the TRANSFER_RECEIVED notification');
!/\.message\([^\n]*memo/i.test(notifier) ? ok('…and does not glue it into the message text') : bad('TransferNotifier: keep the memo out of .message(...) — it has its own property in the notifications contract');
!/log\.\w+\([^;]*memo/i.test(notifier + service) ? ok('the memo is not written to the log (it is the user\'s text)') : bad('do not log the memo: it is free text typed by a user');
/\.memo\(/.test(code(read(path.join(app, 'overview/OverviewMapper.java')))) ? ok('OverviewMapper copies memo from the downstream model into the presentation model') : bad('OverviewMapper.toActivityItem: add .memo(notification.getMemo()) — the one class allowed to know both models');

// 5. Express: a generated type is not a runtime check.
const routes = code(read(p('apps/notifications/src/routes/notifications.ts')));
/\bmemo\b/.test(routes) && /140/.test(routes) ? ok('Express: parseNewNotification names memo and checks its length') : bad('apps/notifications/src/routes/notifications.ts: validate the optional memo (string, 1–140) and include it in the object you return — unnamed fields are dropped');
/\.memo\b/.test(code(read(p('apps/notifications/src/routes/statements.ts')))) ? ok('Express: the statement prints the memo') : bad('apps/notifications/src/routes/statements.ts: add the memo to its statement line when there is one');

// 6. Angular: hand-written types, the form, three views.
const da = p('libs/web/data-access/src/lib');
(code(read(path.join(da, 'transfer.ts'))).match(/memo\?\s*:\s*string/g) ?? []).length >= 2 ? ok('data-access: TransferRequest and TransferResponse have memo?: string') : bad('libs/web/data-access/src/lib/transfer.ts: add `memo?: string` to TransferRequest and TransferResponse (hand-written since lesson 17; the generator does not update them)');
/memo\?\s*:\s*string/.test(code(read(path.join(da, 'transaction.ts')))) ? ok('data-access: Transaction has memo?: string') : bad('libs/web/data-access/src/lib/transaction.ts: add `memo?: string`');
const fa = p('libs/web/feature-accounts/src/lib');
const formTs = code(read(path.join(fa, 'transfer-form.ts')));
/maxLength\(\s*schemaPath\.memo\s*,\s*140\b/.test(formTs) && !/required\(\s*schemaPath\.memo/.test(formTs) ? ok('TransferForm: maxLength(schemaPath.memo, 140), and no required()') : bad('transfer-form.ts: add memo to the model with maxLength(schemaPath.memo, 140, …) — and do not make it required');
for (const [file, re, what] of [
  ['transfer-form.html', /id="transfer-memo"[^>]*\[formField\]="transferForm\.memo"|\[formField\]="transferForm\.memo"[^>]*id="transfer-memo"/, 'an <input id="transfer-memo" [formField]="transferForm.memo">'],
  ['transfer-form.html', /receipt\.memo/, 'the receipt shows receipt.memo'],
  ['transactions-page.html', /transaction\.memo/, 'the history shows transaction.memo'],
  ['notifications-panel.html', /notification\.memo/, 'the panel shows notification.memo'],
  ['account-overview.html', /item\.memo/, 'the overview shows item.memo'],
]) re.test(read(path.join(fa, file)).replace(/<!--[\s\S]*?-->/g, '')) ? ok(`${file}: ${what}`) : bad(`libs/web/feature-accounts/src/lib/${file}: ${what}`);
![...'transfer-form.html transactions-page.html notifications-panel.html account-overview.html'.split(' ')].some((f) => /\[innerHTML\]/.test(read(path.join(fa, f)))) ? ok('user text is rendered with {{ }} (escaped), never with [innerHTML]') : bad('render the memo with {{ }} — [innerHTML] would turn a user\'s text into markup');

console.log(failures === 0 ? '\nChecked: one optional field, two contracts, one migration, four processes.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
