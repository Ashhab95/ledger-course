// Lesson 11 check: transactions are modelled, atomic, and money travels as a string.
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

// Lesson 25 onwards: the controller implements a generated interface and the hand-written DTOs are gone.
const contractMode = /<artifactId>ledger-contract<\/artifactId>/.test(readFileSync(path.join(apiDir, 'ledger-app', 'pom.xml'), 'utf8'));
if (contractMode) console.log('  ℹ contract mode (lesson 25+): generated interfaces/models replace the hand-written annotations and DTOs');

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
const money = mainJava('Money');
money && /HALF_EVEN/.test(read(money)) && /setScale\(\s*(4|SCALE)/.test(read(money)) ? ok('Money helper fixes scale 4 with HALF_EVEN') : bad('add dev.ledger.money.Money with setScale(4, RoundingMode.HALF_EVEN) helpers');
const acct = mainJava('Account');
acct && /void\s+deposit\s*\(\s*BigDecimal/.test(read(acct)) ? ok('Account.deposit(BigDecimal) keeps the arithmetic inside the entity') : bad('add Account.deposit(BigDecimal amount) that updates the balance via Money');

const ser = mainJava('MoneySerializer');
if (!ser) bad('MoneySerializer.java missing (ledger-app, dev.ledger.config)');
else { const s = read(ser); /@JacksonComponent/.test(s) && /extends\s+ValueSerializer<\s*BigDecimal\s*>/.test(s) && /writeString\(/.test(s) ? ok('@JacksonComponent MoneySerializer extends ValueSerializer<BigDecimal> and writes a string (Boot registers it; web slices include it)') : bad('MoneySerializer should be a @JacksonComponent extending tools.jackson.databind.ValueSerializer<BigDecimal> that calls generator.writeString(Money.format(value))'); }

const req = mainJava('DepositRequest');
if (contractMode) ok('DepositRequest is generated (amount minimum lives in the contract)');
else req && /@DecimalMin\(\s*(value\s*=\s*)?"0\.01"/.test(read(req)) ? ok('DepositRequest.amount has @DecimalMin("0.01")') : bad('DepositRequest.amount needs @NotNull @DecimalMin("0.01")');
const ctrl = mainJava('AccountController');
if (contractMode) (ctrl && /deposit\s*\(/.test(read(ctrl))) ? ok('deposit(...) implemented from AccountsApi') : bad('AccountController must implement deposit(Long id, DepositRequest)');
else ctrl && /@PostMapping\(\s*"\/\{id\}\/deposits"\s*\)/.test(read(ctrl)) ? ok('POST /api/accounts/{id}/deposits mapped') : bad('add @PostMapping("/{id}/deposits") to AccountController');

console.log(failures === 0 ? '\nChecked: deposits are atomic and money is a string on the wire.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
