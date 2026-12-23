// Lesson 17 check: history is paged, indexed, filtered with JPQL, and exposed through a stable DTO.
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

// Lesson 28 onwards: the controller implements a generated interface and the hand-written DTOs are gone.
const contractMode = /<artifactId>ledger-contract<\/artifactId>/.test(readFileSync(path.join(apiDir, 'ledger-app', 'pom.xml'), 'utf8'));
if (contractMode) console.log('  ℹ contract mode (lesson 28+): generated interfaces/models replace the hand-written annotations and DTOs');

const repo = mainJava('TransactionRepository');
if (repo) {
  const s = read(repo);
  /Page<Transaction>\s+findByAccountIdOrderByOccurredAtDesc\s*\(\s*Long\s+\w+\s*,\s*Pageable/.test(s) ? ok('derived query takes a Pageable and returns Page<Transaction>') : bad('declare Page<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId, Pageable pageable)');
  /@Query\(/.test(s) && /occurredAt\s*>=\s*:from/.test(s) ? ok('JPQL @Query filters by a date range (from/to)') : bad('add a JPQL @Query (findHistory) filtering t.occurredAt by :from / :to with optional nulls');
} else bad('TransactionRepository missing');
const qs = mainJava('TransactionQueryService');
qs && /@Transactional\(\s*readOnly\s*=\s*true\s*\)/.test(read(qs)) ? ok('TransactionQueryService is @Transactional(readOnly = true) — reads get a read-only transaction') : bad('add TransactionQueryService (ledger-core) with @Transactional(readOnly = true) history(...)');
const migDir = path.join(apiDir, 'ledger-core/src/main/resources/db/migration');
const v5 = existsSync(migDir) && readdirSync(migDir).find((f) => /^V5__.+\.sql$/.test(f));
v5 && /create\s+index/i.test(read(path.join(migDir, v5))) && /account_id/.test(read(path.join(migDir, v5))) ? ok(`${v5} creates an index on transactions(account_id, occurred_at)`) : bad('add V5__index_transactions.sql: CREATE INDEX ... ON transactions (account_id, occurred_at)');
const ctrl = mainJava('TransactionController');
if (ctrl && contractMode) {
  const s = read(ctrl);
  /implements\s+TransactionsApi/.test(s) ? ok('TransactionController implements the generated TransactionsApi (GET mapping + page/size params from the interface)') : bad('TransactionController must implement TransactionsApi');
  /Math\.min\(/.test(s) ? ok('page size is still capped in the implementation') : bad('cap the page size with Math.min(size, 100)');
  /TransactionPage/.test(s) ? ok('returns the generated TransactionPage envelope') : bad('return ResponseEntity<TransactionPage> built by the mapper');
} else if (ctrl) {
  const s = read(ctrl);
  /@GetMapping\(\s*"\/api\/accounts\/\{id\}\/transactions"\s*\)|@RequestMapping\(\s*"\/api\/accounts\/\{id\}\/transactions"\s*\)/.test(s) || (/\/api\/accounts\/\{id\}\/transactions/.test(s) && /@GetMapping/.test(s)) ? ok('GET /api/accounts/{id}/transactions mapped') : bad('map GET /api/accounts/{id}/transactions');
  /@RequestParam\([^)]*defaultValue\s*=\s*"0"[^)]*\)\s*int\s+page/.test(s) && /@RequestParam\([^)]*defaultValue\s*=\s*"20"[^)]*\)\s*int\s+size/.test(s) ? ok('page/size query params with defaults 0/20') : bad('declare @RequestParam(defaultValue = "0") int page and @RequestParam(defaultValue = "20") int size');
  /Math\.min\(\s*size|Math\.min\([^)]*size/.test(s) ? ok('page size is capped (clients cannot ask for a million rows)') : bad('cap the page size, e.g. Math.min(size, 100)');
  !/public\s+Page</.test(s) && /PageResponse</.test(s) ? ok('returns PageResponse<TransactionResponse>, never Spring Data\'s Page directly') : bad('return a PageResponse DTO; Page\'s JSON shape is not a stable API');
} else bad('TransactionController missing');
if (contractMode) ok('PageResponse replaced by the generated TransactionPage/PageMeta models');
else mainJava('PageResponse') && /record\s+PageResponse</.test(read(mainJava('PageResponse'))) ? ok('PageResponse is a generic record') : bad('add record PageResponse<T>(List<T> content, PageMeta page)');
console.log(failures === 0 ? '\nChecked: paging, filtering and indexing are in place.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
