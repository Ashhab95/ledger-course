// Lesson 19 check: the deposit form is a TYPED reactive form wired to the API adapter (shape; the spec covers behaviour).
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { webLayout } from '../../../../../scripts/lib/web-layout.mjs';

const webDir = process.argv[2];
const app = path.join(webDir, 'src', 'app');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
// Lesson 33+: files move from apps/ledger-web/src/app into libs/web/* — `read`/`exists` find them in either place.
const layout = webLayout(webDir);
const { read, exists } = layout;

// Lesson 26 onwards: the adapters delegate to the GENERATED client (libs/api-client) instead of calling HttpClient themselves.
const clientMode = existsSync(path.join(webDir, '..', '..', 'libs', 'api-client', 'project.json'));
if (clientMode) console.log('  ℹ client mode (lesson 26+): AccountsApi/TransfersApi are adapters over the generated services');

// 1. The form component.
const ts = read(path.join(app, 'accounts', 'deposit-form.ts'));
const html = read(path.join(app, 'accounts', 'deposit-form.html'));
if (!ts) bad('accounts/deposit-form.ts is missing');
else {
  /export\s+class\s+DepositForm\b/.test(ts) ? ok('class DepositForm') : bad('name the class DepositForm');
  /ReactiveFormsModule/.test(ts) ? ok('imports ReactiveFormsModule (formGroup/formControlName directives)') : bad('add ReactiveFormsModule to the component imports');
  /nonNullable\s*\.\s*group\s*\(/.test(ts) ? ok('form built with FormBuilder.nonNullable.group(…) — reset() returns to the initial value, never null') : bad('build the form with inject(FormBuilder).nonNullable.group({ amount: [...] })');
  /Validators\.required/.test(ts) ? ok('amount has Validators.required') : bad('add Validators.required to amount');
  /Validators\.min\(\s*0\.01\s*\)/.test(ts) ? ok('amount has Validators.min(0.01)') : bad('add Validators.min(0.01) to amount');
  /inject\(\s*AccountsApi\s*\)/.test(ts) ? ok('uses inject(AccountsApi)') : bad('inject(AccountsApi) — the component must not call HttpClient directly');
  /inject\(\s*AccountsStore\s*\)/.test(ts) ? ok('uses inject(AccountsStore)') : bad('inject(AccountsStore) and upsert the account after a successful deposit');
  /\.upsert\(/.test(ts) ? ok('calls store.upsert(...) with the new balance') : bad('after the API answers, call store.upsert({ ...account, balance: tx.balanceAfter })');
  !/HttpClient\b/.test(ts) ? ok('no direct HttpClient use in the component') : bad('keep HttpClient inside AccountsApi');
  /input\.required<\s*Account\s*>/.test(ts) ? ok('account = input.required<Account>()') : bad('declare `readonly account = input.required<Account>();` so the form knows which account to credit');
}
if (!html) bad('accounts/deposit-form.html is missing');
else {
  /\[formGroup\]\s*=/.test(html) ? ok('template binds [formGroup]') : bad('bind the group: <form [formGroup]="form">');
  /formControlName\s*=\s*"amount"/.test(html) ? ok('amount input uses formControlName="amount"') : bad('bind the input with formControlName="amount"');
  /\(ngSubmit\)\s*=/.test(html) ? ok('submits through (ngSubmit)') : bad('handle (ngSubmit)="submit()" on the <form>');
  !/ngModel/.test(html) ? ok('no ngModel (that is template-driven forms)') : bad('do not mix ngModel into a reactive form');
  /type="number"/.test(html) ? ok('amount is a type="number" input') : bad('use <input type="number" step="0.01"> for the amount');
  /class="[^"]*\berror\b/.test(html) ? ok('has an .error banner for server problems') : bad('render the server error in an element with class "error"');
  /class="[^"]*\bfield-error\b/.test(html) ? ok('has a .field-error message for invalid input') : bad('render the validation message in an element with class "field-error"');
}

// 2. The adapter gained deposit().
const api = read(path.join(app, 'accounts', 'accounts-api.ts'));
/\bdeposit\s*\(\s*\w+\s*:\s*number\s*,\s*\w+\s*:\s*string\s*\)/.test(api) ? ok('AccountsApi.deposit(id: number, amount: string) — money is a string on the wire') : bad('add deposit(id: number, amount: string): Observable<Transaction> to AccountsApi');
(/\/deposits/.test(api) || (clientMode && /\.deposit\(\s*\{/.test(api))) ? ok(clientMode ? 'deposit() delegates to the generated deposit({ id, depositRequest })' : 'deposit() posts to …/deposits') : bad('deposit() should POST to `/api/accounts/${id}/deposits` (or delegate to the generated AccountsService.deposit)');

// 3. Shared types.
/export\s+interface\s+ProblemDetail\b/.test(read(path.join(app, 'shared', 'problem-detail.ts'))) ? ok('shared/problem-detail.ts exports ProblemDetail (RFC 9457 body)') : bad('create shared/problem-detail.ts with `export interface ProblemDetail { type; title; status; detail?; instance?; errors? }`');
/export\s+interface\s+Transaction\b/.test(read(path.join(app, 'transactions', 'transaction.ts'))) ? ok('transactions/transaction.ts exports Transaction') : bad('create transactions/transaction.ts mirroring TransactionResponse (id, accountId, type, amount, balanceAfter, occurredAt, reference)');

// 4. The form is on the detail page.
/<ledger-deposit-form/.test(read(path.join(app, 'accounts', 'account-detail-page.html'))) ? ok('AccountDetailPage renders <ledger-deposit-form>') : bad('render <ledger-deposit-form [account]="account" /> on the detail page');

console.log(failures === 0 ? '\nChecked: a typed reactive form posts money as a string through the adapter and reports ProblemDetail errors.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
