// Lesson 15 check: a transfer is one transaction touching two accounts and writing two ledger rows.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
function walk(dir, out = []) { for (const e of readdirSync(dir)) { const p = path.join(dir, e); if (statSync(p).isDirectory()) { if (!['target','node_modules'].includes(e)) walk(p, out); } else out.push(p); } return out; }
const files = walk(apiDir);
const mainJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`));
const read = (f) => readFileSync(f, 'utf8');

// Lesson 28 onwards: the controller implements a generated interface and the hand-written DTOs are gone.
const contractMode = /<artifactId>ledger-contract<\/artifactId>/.test(readFileSync(path.join(apiDir, 'ledger-app', 'pom.xml'), 'utf8'));
if (contractMode) console.log('  ℹ contract mode (lesson 28+): generated interfaces/models replace the hand-written annotations and DTOs');

const svc = mainJava('TransferService');
if (!svc) bad('TransferService.java missing (ledger-core, dev.ledger.transfer)');
else {
  const s = read(svc);
  svc.includes(`${path.sep}ledger-core${path.sep}`) ? ok('TransferService lives in ledger-core (business rule, not web)') : bad('TransferService belongs in ledger-core');
  /@Transactional[\s\S]{0,200}\btransfer\s*\(/.test(s) ? ok('TransferService.transfer is @Transactional') : bad('annotate transfer(...) with @Transactional');
  /ObjectProvider<\s*ReferenceGenerator\s*>/.test(s) ? ok('asks the container for a FRESH prototype ReferenceGenerator via ObjectProvider (the singleton-holds-prototype gotcha, solved)') : bad('inject ObjectProvider<ReferenceGenerator> and call getObject() per transfer — a directly injected prototype would be created once');
  /SameAccountTransferException/.test(s) ? ok('rejects same-account transfers') : bad('throw SameAccountTransferException when from == to');
}
for (const n of ['InsufficientFundsException', 'SameAccountTransferException', 'TransferResult']) mainJava(n) ? ok(`${n} exists`) : bad(`${n}.java missing`);
const acct = mainJava('Account');
acct && /void\s+withdraw\s*\(\s*BigDecimal/.test(read(acct)) && /InsufficientFundsException/.test(read(acct)) ? ok('Account.withdraw(BigDecimal) enforces the no-negative-balance invariant') : bad('add Account.withdraw(BigDecimal) that throws InsufficientFundsException when the balance is too low');
const tx = mainJava('Transaction');
tx && /transferOut\s*\(/.test(read(tx)) && /transferIn\s*\(/.test(read(tx)) ? ok('Transaction has transferOut/transferIn factories') : bad('add static factories Transaction.transferOut(...) and Transaction.transferIn(...)');

const ctrl = mainJava('TransferController');
if (contractMode) (ctrl && /implements\s+TransfersApi/.test(read(ctrl))) ? ok('TransferController implements the generated TransfersApi (POST /api/transfers, @Valid body from the interface)') : bad('TransferController must implement TransfersApi');
else ctrl && /@RequestMapping\(\s*"\/api\/transfers"\s*\)/.test(read(ctrl)) && /@PostMapping/.test(read(ctrl)) && /@Valid/.test(read(ctrl)) ? ok('POST /api/transfers with a validated body') : bad('TransferController: @RestController @RequestMapping("/api/transfers") with a @PostMapping taking @Valid @RequestBody TransferRequest');
const req = mainJava('TransferRequest');
if (contractMode) ok('TransferRequest is generated (required ids + amount minimum live in the contract)');
else req && /@DecimalMin\(\s*(value\s*=\s*)?"0\.01"/.test(read(req)) && (read(req).match(/@NotNull/g) || []).length >= 3 ? ok('TransferRequest validates both ids and the amount') : bad('TransferRequest needs @NotNull on fromAccountId, toAccountId, amount and @DecimalMin("0.01") on amount');

const handler = mainJava('ApiExceptionHandler');
if (handler) {
  const s = read(handler);
  /@ExceptionHandler\(\s*InsufficientFundsException\.class\s*\)/.test(s) && /insufficient-funds/.test(s) && /422|UNPROCESSABLE/.test(s) ? ok('InsufficientFundsException → 422 problem with type …/insufficient-funds') : bad('map InsufficientFundsException to a 422 ProblemDetail with type https://ledger.dev/problems/insufficient-funds');
  /@ExceptionHandler\(\s*SameAccountTransferException\.class\s*\)/.test(s) && /same-account/.test(s) ? ok('SameAccountTransferException → 400 problem with type …/same-account') : bad('map SameAccountTransferException to a 400 ProblemDetail with type …/same-account');
}
console.log(failures === 0 ? '\nChecked: transfers are atomic, referenced, and their failures are problems.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
