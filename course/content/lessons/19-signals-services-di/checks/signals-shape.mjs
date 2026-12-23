// Lesson 19 check: signals + DI + events are used the Angular 22 way (shape, not behaviour).
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { webLayout } from '../../../../../scripts/lib/web-layout.mjs';

const webDir = process.argv[2];
const app = path.join(webDir, 'src', 'app');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
// Lesson 36+: files move from apps/ledger-web/src/app into libs/web/* — `read`/`exists` find them in either place.
const layout = webLayout(webDir);
const { read, exists } = layout;
const constructorInjection = /constructor\s*\([^)]*\b(private|public|protected|readonly)\s+\w+\s*:/;

// 1. The store: a root-provided service built on signals.
const store = read(path.join(app, 'accounts', 'accounts-store.ts'));
if (!store) bad('accounts/accounts-store.ts is missing');
else {
  /export\s+class\s+AccountsStore\b/.test(store) ? ok('class AccountsStore') : bad('name the class AccountsStore');
  /@Injectable\(\s*\{\s*providedIn:\s*['"]root['"]\s*\}\s*\)/.test(store) ? ok('@Injectable({ providedIn: \'root\' }) — one tree-shakable singleton, no providers array needed') : bad('decorate the store with @Injectable({ providedIn: \'root\' })');
  /\bsignal\s*(<[^>]+>)?\s*\(/.test(store) ? ok('accounts are held in a signal()') : bad('hold the accounts in a signal (import { signal } from \'@angular/core\')');
  /\bcomputed\s*\(/.test(store) ? ok('total is a computed()') : bad('derive the total with computed(() => …)');
  /\bsetAccounts\s*\(/.test(store) ? ok('has setAccounts(…)') : bad('add a setAccounts(accounts: Account[]) method');
  /\bupsert\s*\(/.test(store) ? ok('has upsert(…)') : bad('add an upsert(account: Account) method (replace by id, else append)');
  !/BehaviorSubject|Subject</.test(store) ? ok('no RxJS Subjects in the store (signals are the state primitive)') : bad('use signals, not BehaviorSubject, for the store state');
}

// 2. The page: inject(), not constructor parameters.
const page = read(path.join(app, 'accounts', 'accounts-page.ts'));
const pageHtml = read(path.join(app, 'accounts', 'accounts-page.html'));
if (!page) bad('accounts/accounts-page.ts is missing');
else {
  /export\s+class\s+AccountsPage\b/.test(page) ? ok('class AccountsPage') : bad('name the class AccountsPage');
  /inject\(\s*AccountsStore\s*\)/.test(page) ? ok('AccountsPage gets the store with inject(AccountsStore)') : bad('use `inject(AccountsStore)` in a field initializer');
  !constructorInjection.test(page) ? ok('no constructor-parameter injection (older style)') : bad('prefer the inject() function over constructor parameters');
}
if (!pageHtml) bad('accounts/accounts-page.html is missing');
else {
  /<ledger-account-list/.test(pageHtml) ? ok('page renders <ledger-account-list>') : bad('render the store\'s accounts through <ledger-account-list [accounts]="store.accounts()">');
  /\(selected\)\s*=/.test(pageHtml) ? ok('page listens to the (selected) event') : bad('bind the child\'s output: (selected)="…"');
  /\|\s*money\b/.test(pageHtml) ? ok('total is formatted with the money pipe') : bad('format the total with `| money`');
}

// 3. The card emits an event with output().
const card = read(path.join(app, 'accounts', 'account-card.ts'));
const cardHtml = read(path.join(app, 'accounts', 'account-card.html'));
if (card) {
  /output<\s*number\s*>\s*\(/.test(card) ? ok('AccountCard declares `selected = output<number>()`') : bad('declare `readonly selected = output<number>();` on AccountCard');
  !/@Output\(|EventEmitter/.test(card) ? ok('no @Output()/EventEmitter (signal-era output() only)') : bad('use the output() function instead of @Output() + EventEmitter');
  /\(click\)|\(keydown\.enter\)/.test(card + cardHtml) ? ok('the card reacts to (click)') : bad('emit `selected` from a (click) binding (template or host metadata)');
  /\|\s*money\b/.test(cardHtml) ? ok('balance is formatted with the money pipe') : bad('format the balance with `| money` in account-card.html');
}

// 4. The pipe.
const pipe = read(path.join(app, 'shared', 'money-pipe.ts'));
if (!pipe) bad('shared/money-pipe.ts is missing');
else {
  /@Pipe\(\s*\{[^}]*name:\s*['"]money['"]/.test(pipe) ? ok('@Pipe({ name: \'money\' })') : bad('declare the pipe with @Pipe({ name: \'money\' })');
  /export\s+class\s+MoneyPipe\b/.test(pipe) ? ok('class MoneyPipe') : bad('name the class MoneyPipe');
  /implements\s+PipeTransform/.test(pipe) ? ok('implements PipeTransform') : bad('implement PipeTransform so the compiler checks transform()');
}

console.log(failures === 0 ? '\nChecked: state lives in a signal store, components use inject() and output(), money goes through one pipe.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
