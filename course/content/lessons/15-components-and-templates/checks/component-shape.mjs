// Lesson 15 check: the SHAPE of the components (style-guide names, signal inputs, new control flow),
// not just their behaviour — the Vitest specs cover behaviour.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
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
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    const p = path.join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const files = layout.files();

// 1. The Account interface mirrors the backend's AccountResponse (money is a string on the wire).
const accountTs = read(path.join(app, 'accounts', 'account.ts'));
if (!accountTs) bad('accounts/account.ts is missing');
else {
  /export\s+interface\s+Account\b/.test(accountTs) ? ok('accounts/account.ts exports interface Account') : bad('accounts/account.ts should `export interface Account`');
  for (const field of ['id', 'ownerName', 'balance', 'openedAt']) {
    new RegExp(`\\b${field}\\s*:`).test(accountTs) ? ok(`Account has a ${field} field`) : bad(`Account should declare ${field} (see the shared API shapes)`);
  }
  /balance\s*:\s*string/.test(accountTs) ? ok('balance is typed as string — money travels as "100.00", not as a float') : bad('type balance as string: the API sends money as a JSON string ("100.00")');
}

// 2. AccountCard: style-guide file names, a required signal input, @if for the badge.
const cardTs = read(path.join(app, 'accounts', 'account-card.ts'));
const cardHtml = read(path.join(app, 'accounts', 'account-card.html'));
if (!cardTs) bad('accounts/account-card.ts is missing (style guide: no .component suffix)');
else {
  /export\s+class\s+AccountCard\b/.test(cardTs) ? ok('class is named AccountCard (no "Component" suffix)') : bad('name the class AccountCard — the 2025+ style guide drops the Component suffix');
  /selector:\s*['"]ledger-account-card['"]/.test(cardTs) ? ok('selector is ledger-account-card (project prefix "ledger")') : bad('use selector: \'ledger-account-card\'');
  /templateUrl:\s*['"]\.\/account-card\.html['"]/.test(cardTs) ? ok('template lives in account-card.html') : bad('keep the template in ./account-card.html (templateUrl)');
  /input\.required<\s*Account\s*>\s*\(\s*\)/.test(cardTs) ? ok('account is a required signal input: input.required<Account>()') : bad('declare `readonly account = input.required<Account>();`');
  !/@Input\(/.test(cardTs) ? ok('no decorator-based @Input() (signal inputs only)') : bad('use the input() function instead of the @Input() decorator');
  /<\s*10\b/.test(cardTs) ? ok('low-balance threshold is written as `< 10` (lesson 22 mutates this line to prove your tests bite)') : bad('compare the balance with `< 10` in account-card.ts, e.g. `Number(this.account().balance) < 10`');
}
if (!cardHtml) bad('accounts/account-card.html is missing');
else {
  /@if\s*\(/.test(cardHtml) ? ok('account-card.html uses @if for the badge') : bad('render the badge with an @if block');
  /class="[^"]*\bbadge\b/.test(cardHtml) ? ok('the badge element has class "badge"') : bad('give the badge element class="badge" (the spec looks for it)');
}

// 3. AccountList: @for with track.
const listTs = read(path.join(app, 'accounts', 'account-list.ts'));
const listHtml = read(path.join(app, 'accounts', 'account-list.html'));
if (!listTs) bad('accounts/account-list.ts is missing');
else {
  /export\s+class\s+AccountList\b/.test(listTs) ? ok('class is named AccountList') : bad('name the class AccountList');
  /input\.required<\s*Account\[\]\s*>\s*\(\s*\)|input\.required<\s*readonly\s+Account\[\]\s*>\s*\(\s*\)/.test(listTs) ? ok('accounts is a required signal input: input.required<Account[]>()') : bad('declare `readonly accounts = input.required<Account[]>();`');
  /AccountCard/.test(listTs) ? ok('AccountList imports AccountCard') : bad('add AccountCard to the imports array of AccountList');
}
if (!listHtml) bad('accounts/account-list.html is missing');
else {
  /@for\s*\(.*?;\s*track\s+\S+/.test(listHtml) ? ok('account-list.html uses @for … track') : bad('loop with `@for (account of accounts(); track account.id)` — track is mandatory');
  /<ledger-account-card/.test(listHtml) ? ok('each row renders <ledger-account-card>') : bad('render <ledger-account-card [account]="…" /> inside the @for');
}

// 4. Workspace-wide hygiene: new control flow only, style-guide names only.
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const legacy = htmlFiles.filter((f) => /\*ngIf|\*ngFor/.test(read(f)));
legacy.length === 0 ? ok('no *ngIf / *ngFor anywhere (built-in control flow only)') : bad(`legacy structural directives found in: ${legacy.map((f) => path.relative(webDir, f)).join(', ')}`);
const suffixed = files.filter((f) => /\.(component|service|pipe)\.ts$/.test(f));
suffixed.length === 0 ? ok('no .component.ts / .service.ts file names (2025+ style guide)') : bad(`rename to style-guide names (no .component/.service suffix): ${suffixed.map((f) => path.relative(webDir, f)).join(', ')}`);

console.log(failures === 0 ? '\nChecked: components follow the Angular 22 style guide and use signal inputs + built-in control flow.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
