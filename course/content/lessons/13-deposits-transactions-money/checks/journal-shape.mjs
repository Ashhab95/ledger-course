// Lesson 13 check: the journal exists, and a deposit's two writes are one transaction.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
function walk(dir, out = []) { for (const e of readdirSync(dir)) { const p = path.join(dir, e); if (statSync(p).isDirectory()) { if (!['target','node_modules'].includes(e)) walk(p, out); } else out.push(p); } return out; }
const files = walk(apiDir);
const mainJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`));
const read = (f) => readFileSync(f, 'utf8');


const tx = mainJava('Transaction');
if (!tx) bad('Transaction.java missing (dev.ledger.transaction, ledger-core)');
else {
  const s = read(tx);
  /@Entity/.test(s) && /@Table\(\s*name\s*=\s*"transactions"\s*\)/.test(s) ? ok('Transaction is an entity on table "transactions"') : bad('Transaction should be @Entity @Table(name = "transactions")');
  /@Enumerated\(\s*EnumType\.STRING\s*\)/.test(s) ? ok('type is stored as a STRING enum (readable, reorder-safe)') : bad('store TransactionType with @Enumerated(EnumType.STRING) — ORDINAL breaks when the enum is reordered');
  /balance_after/.test(s) ? ok('records balance_after (the ledger line shows the running balance)') : bad('add a balanceAfter column (balance_after)');
}
const type = mainJava('TransactionType');
type && /DEPOSIT/.test(read(type)) && /TRANSFER_IN/.test(read(type)) && /TRANSFER_OUT/.test(read(type)) ? ok('TransactionType has DEPOSIT, TRANSFER_IN, TRANSFER_OUT') : bad('TransactionType enum must have DEPOSIT, TRANSFER_IN, TRANSFER_OUT');
mainJava('TransactionRepository') ? ok('TransactionRepository exists') : bad('add TransactionRepository extends JpaRepository<Transaction, Long>');

const migDir = path.join(apiDir, 'ledger-core/src/main/resources/db/migration');
const v3 = existsSync(migDir) && readdirSync(migDir).find((f) => /^V3__.+\.sql$/.test(f));
if (!v3) bad('V3__create_transactions.sql missing');
else { const sql = read(path.join(migDir, v3)).toLowerCase(); /create\s+table\s+transactions/.test(sql) && /references\s+accounts/.test(sql) ? ok(`${v3} creates transactions with a foreign key to accounts`) : bad('V3 should CREATE TABLE transactions with account_id REFERENCES accounts(id)'); }

const svc = mainJava('AccountService');
if (svc) {
  const s = read(svc);
  /@Transactional[\s\S]{0,200}\bdeposit\s*\(/.test(s) ? ok('AccountService.deposit is @Transactional (balance update + ledger row commit or roll back together)') : bad('annotate AccountService.deposit(...) with @Transactional (org.springframework.transaction.annotation)');
  /import org\.springframework\.transaction\.annotation\.Transactional/.test(s) ? ok('uses Spring\'s @Transactional (not jakarta.transaction)') : bad('import org.springframework.transaction.annotation.Transactional');
}
const acct = mainJava('Account');
acct && /void\s+deposit\s*\(\s*BigDecimal/.test(read(acct)) ? ok('Account.deposit(BigDecimal) keeps the arithmetic inside the entity') : bad('add Account.deposit(BigDecimal amount): reject amounts that are not positive, then add to the balance');

console.log(failures === 0 ? '\nChecked: the journal is a table of its own, and a deposit commits or rolls back as one.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
