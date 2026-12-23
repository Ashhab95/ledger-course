// Lesson 28 check: the contract is now the only description of the API; controllers implement it, DTOs are generated.
import { createRequire } from 'node:module';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
const repoDir = path.resolve(apiDir, '../..');
const require = createRequire(path.join(repoDir, 'package.json'));
const yaml = require('js-yaml');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
function walk(dir, out = []) { for (const e of readdirSync(dir)) { const p = path.join(dir, e); if (statSync(p).isDirectory()) { if (!['target','node_modules'].includes(e)) walk(p, out); } else out.push(p); } return out; }
const files = walk(apiDir);
const mainJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`) && !f.includes('generated-sources'));
const read = (f) => readFileSync(f, 'utf8');

/<artifactId>ledger-contract<\/artifactId>/.test(read(path.join(apiDir, 'ledger-app/pom.xml'))) ? ok('ledger-app depends on ledger-contract') : bad('add dev.ledger:ledger-contract to ledger-app (manage its version in the parent like ledger-core)');
for (const [ctrl, api] of [['AccountController', 'AccountsApi'], ['BankController', 'BankApi'], ['TransferController', 'TransfersApi'], ['TransactionController', 'TransactionsApi']]) {
  const f = mainJava(ctrl);
  if (!f) { bad(`${ctrl}.java missing`); continue; }
  const s = read(f);
  new RegExp(`implements\\s+${api}`).test(s) ? ok(`${ctrl} implements ${api}`) : bad(`${ctrl} must implement the generated ${api}`);
  !/^@RequestMapping\(/m.test(s) ? ok(`${ctrl} has no class-level @RequestMapping (the generated methods carry full paths)`) : bad(`${ctrl}: remove the class-level @RequestMapping — the interface methods already map /api/... paths; keeping it doubles the prefix`);
  !/@(Get|Post|Put|Delete)Mapping/.test(s) ? ok(`${ctrl} inherits its mappings from the interface`) : bad(`${ctrl}: drop @GetMapping/@PostMapping on the overriding methods; Spring inherits them from the interface`);
  /@Override/.test(s) ? ok(`${ctrl} marks its handlers @Override`) : bad(`${ctrl}: annotate the implemented handlers with @Override so a contract change fails to compile here`);
}
for (const dto of ['AccountResponse', 'OpenAccountRequest', 'DepositRequest', 'TransactionResponse', 'TransferRequest', 'TransferResponse', 'PageResponse', 'BankInfoResponse']) {
  !mainJava(dto) ? ok(`hand-written ${dto} deleted`) : bad(`delete the hand-written ${dto} — the generated dev.ledger.api.model.* classes replace it`);
}
mainJava('ApiMapper') ? ok('ApiMapper translates domain objects into generated models (entities never go on the wire)') : bad('add dev.ledger.web.ApiMapper with toApi(...) methods for Account, Transaction, TransferResult and a page mapper');

const spec = yaml.load(read(path.join(repoDir, 'libs/api-contract/openapi/ledger-api.yaml')));
const sch = spec.components.schemas;
!sch.Money.pattern ? ok('Money has no `pattern` (the generator would turn it into @Pattern on a BigDecimal, which no validator can apply)') : bad('remove `pattern` from the Money schema — Bean Validation has no @Pattern validator for BigDecimal (UnexpectedTypeException at runtime)');
sch.OpenAccountRequest.properties.ownerName.pattern ? ok('OpenAccountRequest.ownerName has a pattern rejecting blank names (replaces @NotBlank)') : bad("add pattern: '^.*\\S.*$' to OpenAccountRequest.ownerName — minLength alone accepts three spaces");
const ob = sch.OpenAccountRequest.properties.openingBalance; (ob.minimum === 0 && ob.type === 'string' && ob.format === 'number') ? ok('openingBalance is an inline string/number with minimum 0 (replaces @DecimalMin("0.00"))') : bad('make openingBalance an inline schema { type: string, format: number, minimum: 0 }');
for (const [schema] of [['DepositRequest'], ['TransferRequest']]) { const a = sch[schema].properties.amount; (a.minimum === 0.01 && a.type === 'string' && a.format === 'number') ? ok(`${schema}.amount has minimum 0.01 (replaces @DecimalMin("0.01"))`) : bad(`${schema}.amount must be an inline schema { type: string, format: number, minimum: 0.01 }`); }
const sizeParam = spec.paths['/api/accounts/{id}/transactions'].get.parameters.find((p) => p.name === 'size');
sizeParam && sizeParam.schema.maximum === undefined ? ok('size has no `maximum` (the server caps it; a @Max would turn size=5000 into a 400)') : bad('remove `maximum: 100` from the size query parameter — the controller caps the size instead of rejecting the request');
console.log(failures === 0 ? '\nChecked: the contract is implemented, and it is the single source of the API\'s shape and rules.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
