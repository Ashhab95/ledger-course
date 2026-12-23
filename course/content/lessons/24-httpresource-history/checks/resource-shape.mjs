// Lesson 24 check: the history view is built on httpResource driven by signals (shape; the spec covers behaviour).
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { routeTable, webLayout } from '../../../../../scripts/lib/web-layout.mjs';

const webDir = process.argv[2];
const app = path.join(webDir, 'src', 'app');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
// Lesson 36+: files move from apps/ledger-web/src/app into libs/web/* — `read`/`exists` find them in either place.
const layout = webLayout(webDir);
const { read, exists } = layout;

const ts = read(path.join(app, 'transactions', 'transactions-page.ts'));
const html = read(path.join(app, 'transactions', 'transactions-page.html'));
if (!ts) bad('transactions/transactions-page.ts is missing');
else {
  /export\s+class\s+TransactionsPage\b/.test(ts) ? ok('class TransactionsPage') : bad('name the class TransactionsPage');
  /import\s*\{[^}]*\bhttpResource\b[^}]*\}\s*from\s*['"]@angular\/common\/http['"]/.test(ts) ? ok("httpResource imported from '@angular/common/http'") : bad("import { httpResource } from '@angular/common/http'");
  /httpResource(?:<[^(]*>)?\s*\(\s*\(\)\s*=>\s*\(\s*\{/.test(ts) ? ok('httpResource(() => ({ … })) takes a reactive request OBJECT') : bad('call httpResource(() => ({ url: …, params: { page: …, size: … } }))');
  /url:\s*`\/api\/accounts\/\$\{[^}]+\}\/transactions`/.test(ts) ? ok('url is built from the id signal: `/api/accounts/${this.id()}/transactions`') : bad('set url: `/api/accounts/${this.id()}/transactions` (template literal reading the input signal)');
  /params:\s*\{[^}]*\bpage\b/.test(ts) ? ok('params carry page (query string stays out of the url)') : bad('pass params: { page: this.page(), size: … } instead of concatenating ?page= into the url');
  /\bid\s*=\s*input\.required<\s*string\s*>\s*\(\s*\)/.test(ts) ? ok('id = input.required<string>() (bound from the route)') : bad('declare `readonly id = input.required<string>();`');
  /\bpage\s*=\s*linkedSignal\s*(<[^>]*>)?\s*\(/.test(ts) && /source\s*:\s*this\.id\b/.test(ts) ? ok('page = linkedSignal({ source: this.id, … }) drives the resource and resets when the account changes') : bad('declare `protected readonly page = linkedSignal({ source: this.id, computation: () => 0 });` — a writable signal that goes back to 0 when the id input changes (a plain signal(0) keeps the old page number when the router reuses the component) — and read it inside the request function');
  !/inject\(\s*HttpClient\s*\)/.test(ts) ? ok('no manual HttpClient injection (httpResource uses the global client)') : bad('httpResource already uses HttpClient — do not inject it here');
  !/\.subscribe\(/.test(ts) ? ok('no subscribe() — the resource manages the request lifecycle') : bad('remove subscribe(): with httpResource there is no Observable to manage');
  /\.reload\(\)/.test(ts + html) ? ok('offers reload()') : bad('add a Refresh button that calls transactions.reload()');
}
if (!html) bad('transactions/transactions-page.html is missing');
else {
  /isLoading\(\)/.test(html) ? ok('template handles isLoading()') : bad('show a loading state from isLoading()');
  /\.error\(\)/.test(html) ? ok('template handles error()') : bad('show an error state from error()');
  /hasValue\(\)/.test(html) ? ok('template guards value() with hasValue()') : bad('read value() only inside @if (resource.hasValue()) — value() throws in the error state');
  /@for\s*\(.*?;\s*track\s+\S+/.test(html) ? ok('rows rendered with @for … track') : bad('render the rows with @for (tx of …; track tx.id)');
  /@empty/.test(html) ? ok('has an @empty state') : bad('add an @empty block ("No transactions yet")');
  /\|\s*date\b/.test(html) ? ok('occurredAt goes through the date pipe') : bad('format occurredAt with the date pipe');
  /\|\s*money\b/.test(html) ? ok('money columns use the money pipe') : bad('format amount / balanceAfter with the money pipe');
  /class="[^"]*\bprev\b/.test(html) && /class="[^"]*\bnext\b/.test(html) ? ok('prev/next buttons carry classes "prev" and "next"') : bad('give the paging buttons class="prev" and class="next" (the spec clicks them)');
}

/export\s+interface\s+Page<\s*T\s*>/.test(read(path.join(app, 'transactions', 'transaction.ts'))) ? ok('transaction.ts exports Page<T> (mirrors PageResponse)') : bad('add `export interface Page<T> { content: T[]; page: { number; size; totalElements; totalPages } }` to transactions/transaction.ts');

const routes = read(path.join(app, 'app.routes.ts'));
// Lesson 37+ ("feature mode"): the route is ':id/transactions' inside the feature library mounted at 'accounts' with loadChildren.
const table = routeTable(webDir);
if (table.featureMode) {
  const history = table.find('accounts/:id/transactions');
  history ? ok("route 'accounts/:id/transactions' exists (':id/transactions' inside the feature mounted at 'accounts')") : bad("add { path: ':id/transactions', component: TransactionsPage } to the routes of the feature mounted at 'accounts'");
  history && history.lazy && (history.component === 'TransactionsPage' || /transactions-page/.test(history.loadComponent ?? '')) ? ok('the history page is lazy-loaded (with its feature library, through loadChildren)') : bad('TransactionsPage must be reached through a lazily loaded route (loadChildren on the shell route)');
} else {
/path:\s*['"]accounts\/:id\/transactions['"]/.test(routes) ? ok("route 'accounts/:id/transactions' exists") : bad("add { path: 'accounts/:id/transactions', loadComponent: () => import('./transactions/transactions-page').then((m) => m.TransactionsPage) }");
/loadComponent:\s*\(\)\s*=>\s*import\(\s*['"][^'"]*transactions-page['"]\s*\)/.test(routes) ? ok('the history page is lazy-loaded') : bad('lazy-load TransactionsPage with loadComponent');
}
/transactions/.test(read(path.join(app, 'accounts', 'account-detail-page.html'))) ? ok('the detail page links to the history') : bad('add a routerLink to [\'/accounts\', id(), \'transactions\'] on the detail page');

console.log(failures === 0 ? '\nChecked: the history view is a signal-driven httpResource with loading, empty, error and paged states.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
