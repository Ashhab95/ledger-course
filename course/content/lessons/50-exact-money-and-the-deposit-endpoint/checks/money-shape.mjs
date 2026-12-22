// Lesson 50 check: money is exact in Java (scale 4, HALF_EVEN, inside the entity) and a string on the wire.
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

const money = mainJava('Money');
money && /HALF_EVEN/.test(read(money)) && /setScale\(\s*(4|SCALE)/.test(read(money)) ? ok('Money helper fixes scale 4 with HALF_EVEN') : bad('add dev.ledger.money.Money with setScale(4, RoundingMode.HALF_EVEN) helpers');
const acct = mainJava('Account');
acct && /Money\.(add|normalize)\(/.test(read(acct)) ? ok('Account does its arithmetic through Money (the opening balance and every deposit have scale 4)') : bad('Account: use Money.normalize(openingBalance) in the constructor and Money.add(balance, amount) in deposit(...)');
const svc = mainJava('AccountService');
svc && /Money\.normalize\(/.test(read(svc)) ? ok('AccountService writes the normalised amount on the ledger row') : bad('AccountService.deposit: write Money.normalize(amount) on the Transaction, not the raw request value');

const ser = mainJava('MoneySerializer');
if (!ser) bad('MoneySerializer.java missing (ledger-app, dev.ledger.config)');
else { const s = read(ser); /@JacksonComponent/.test(s) && /extends\s+ValueSerializer<\s*BigDecimal\s*>/.test(s) && /writeString\(/.test(s) ? ok('@JacksonComponent MoneySerializer extends ValueSerializer<BigDecimal> and writes a string (Boot registers it; web slices include it)') : bad('MoneySerializer should be a @JacksonComponent extending tools.jackson.databind.ValueSerializer<BigDecimal> that calls generator.writeString(Money.format(value))'); }

const req = mainJava('DepositRequest');
if (contractMode) ok('DepositRequest is generated (amount minimum lives in the contract)');
else req && /@DecimalMin\(\s*(value\s*=\s*)?"0\.01"/.test(read(req)) ? ok('DepositRequest.amount has @DecimalMin("0.01")') : bad('DepositRequest.amount needs @NotNull @DecimalMin("0.01")');
const ctrl = mainJava('AccountController');
if (contractMode) (ctrl && /deposit\s*\(/.test(read(ctrl))) ? ok('deposit(...) implemented from AccountsApi') : bad('AccountController must implement deposit(Long id, DepositRequest)');
else ctrl && /@PostMapping\(\s*"\/\{id\}\/deposits"\s*\)/.test(read(ctrl)) ? ok('POST /api/accounts/{id}/deposits mapped') : bad('add @PostMapping("/{id}/deposits") to AccountController');

console.log(failures === 0 ? '\nChecked: one rounding rule in one class, and money is a string on the wire.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
