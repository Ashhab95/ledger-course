// Lesson 23 check: the contract says what the backend already does — precisely.
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
const repoDir = process.argv[2];
const require = createRequire(path.join(repoDir, 'package.json'));
const yaml = require('js-yaml');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };

const specPath = path.join(repoDir, 'libs/api-contract/openapi/ledger-api.yaml');
if (!existsSync(specPath)) { bad('libs/api-contract/openapi/ledger-api.yaml missing'); process.exit(1); }
const spec = yaml.load(readFileSync(specPath, 'utf8'));
/^3\.0\.\d+$/.test(spec.openapi) ? ok(`OpenAPI ${spec.openapi} (3.0.x — the version openapi-generator supports best)`) : bad(`openapi should be 3.0.x, got ${spec.openapi}`);

const resolve = (s) => { let cur = s, guard = 0; while (cur && cur.$ref && guard++ < 10) { cur = cur.$ref.split('/').slice(1).reduce((o, k) => o?.[k], spec); } return cur; };
const ops = {};
for (const [p, item] of Object.entries(spec.paths ?? {})) for (const [m, op] of Object.entries(item)) if (op && typeof op === 'object' && op.operationId) ops[op.operationId] = { path: p, method: m, op };
const expected = { getBankInfo: ['get', '/api/bank'], listAccounts: ['get', '/api/accounts'], openAccount: ['post', '/api/accounts'], getAccount: ['get', '/api/accounts/{id}'], deposit: ['post', '/api/accounts/{id}/deposits'], listTransactions: ['get', '/api/accounts/{id}/transactions'], transfer: ['post', '/api/transfers'] };
for (const [id, [method, p]] of Object.entries(expected)) {
  const o = ops[id];
  o && o.method === method && o.path === p ? ok(`operationId ${id} → ${method.toUpperCase()} ${p}`) : bad(`missing or misplaced operationId "${id}" (expected ${method.toUpperCase()} ${p})`);
}
// tags → generated interface names
const tagged = Object.values(ops).every((o) => Array.isArray(o.op.tags) && o.op.tags.length === 1);
tagged ? ok('every operation carries exactly one tag (tags become the generated *Api classes)') : bad('give every operation exactly one tag (Bank, Accounts, Transactions, Transfers)');

// money
const account = resolve(spec.components?.schemas?.Account);
const balance = resolve(account?.properties?.balance);
balance?.type === 'string' && balance?.format === 'number' ? ok('Account.balance is type: string, format: number (BigDecimal in Java, string in TypeScript)') : bad('Account.balance must be { type: string, format: number } (via a shared Money schema is fine)');
for (const [schema, prop] of [['Transaction', 'amount'], ['Transaction', 'balanceAfter'], ['DepositRequest', 'amount'], ['TransferRequest', 'amount'], ['Transfer', 'amount']]) {
  const s = resolve(spec.components?.schemas?.[schema]); const pr = resolve(s?.properties?.[prop]);
  pr?.type === 'string' && pr?.format === 'number' ? ok(`${schema}.${prop} is string/number`) : bad(`${schema}.${prop} must be { type: string, format: number }`);
}
// 4xx → ProblemDetail
let problemOk = true;
for (const { op, path: p, method } of Object.values(ops)) {
  for (const [code, resp] of Object.entries(op.responses ?? {})) {
    if (!/^4\d\d$/.test(code)) continue;
    const r = resolve(resp);
    const media = r?.content?.['application/problem+json'];
    const schema = media?.schema; const ref = schema?.$ref ?? '';
    if (!media || !/ProblemDetail$/.test(ref)) { problemOk = false; bad(`${method.toUpperCase()} ${p} → ${code} must return application/problem+json with schema $ref …/ProblemDetail`); }
  }
}
if (problemOk) ok('every 4xx response is an application/problem+json ProblemDetail');
const pd = spec.components?.schemas?.ProblemDetail;
pd && ['type', 'title', 'status', 'detail', 'instance'].every((k) => pd.properties?.[k]) ? ok('ProblemDetail schema has type/title/status/detail/instance') : bad('ProblemDetail schema must declare type, title, status, detail, instance (RFC 9457)');
// paging envelope
const page = spec.components?.schemas?.TransactionPage;
page?.properties?.content && page?.properties?.page ? ok('TransactionPage mirrors our PageResponse (content + page)') : bad('add TransactionPage { content: Transaction[], page: PageMeta }');
// tooling
const ot = path.join(repoDir, 'openapitools.json');
existsSync(ot) && JSON.parse(readFileSync(ot, 'utf8'))['generator-cli']?.version === '7.27.0' ? ok('openapitools.json pins openapi-generator 7.27.0') : bad('create openapitools.json pinning "generator-cli": { "version": "7.27.0" } — every machine must generate the same code');
const pj = path.join(repoDir, 'libs/api-contract/project.json');
if (existsSync(pj)) { const j = JSON.parse(readFileSync(pj, 'utf8')); const v = j.targets?.validate; v?.executor === 'nx:run-commands' && /openapi-generator-cli validate/.test(v?.options?.command ?? '') ? ok('api-contract:validate is an nx:run-commands target running openapi-generator-cli validate') : bad('libs/api-contract/project.json needs a validate target: executor nx:run-commands, command "npx openapi-generator-cli validate -i libs/api-contract/openapi/ledger-api.yaml"'); } else bad('libs/api-contract/project.json missing');

console.log(failures === 0 ? '\nChecked: the contract is complete and precise.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
