// Lesson 20 check: the transfer form is a Signal Form (shape; the spec covers behaviour).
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
const ts = read(path.join(app, 'transfers', 'transfer-form.ts'));
const html = read(path.join(app, 'transfers', 'transfer-form.html'));
if (!ts) bad('transfers/transfer-form.ts is missing');
else {
  /export\s+class\s+TransferForm\b/.test(ts) ? ok('class TransferForm') : bad('name the class TransferForm');
  /from\s+['"]@angular\/forms\/signals['"]/.test(ts) ? ok("imports from '@angular/forms/signals'") : bad("import form, FormField, FormRoot, required, min, validate from '@angular/forms/signals'");
  !/ReactiveFormsModule|FormBuilder|FormGroup\b/.test(ts) ? ok('no reactive-forms API in the transfer form (this one is signal-based)') : bad('the transfer form must use Signal Forms, not FormBuilder/FormGroup');
  /\bform\s*\(\s*this\.\w+\s*,/.test(ts) ? ok('form(model, …) wraps a WritableSignal model') : bad('create the form with `form(this.model, (schemaPath) => { … })`');
  /\brequired\s*\(/.test(ts) ? ok('schema uses required(…)') : bad('mark the fields required(…) in the schema');
  /\bmin\s*\(\s*\w+(\.\w+)+\s*,\s*0\.01/.test(ts) ? ok('schema uses min(…amount, 0.01)') : bad('add min(schemaPath.amount, 0.01, { message: … })');
  /\bvalidate\s*\(/.test(ts) && /valueOf\s*\(/.test(ts) ? ok('cross-field rule: validate(…, ({ value, valueOf }) => …) compares the two accounts') : bad('add validate(schemaPath.toAccountId, ({ value, valueOf }) => …) returning { kind, message } when both accounts are equal');
  /submitting\(\)/.test(ts + html) ? ok('uses submitting() for the pending state') : bad('disable the button while transferForm().submitting()');
  /\[formRoot\]|\bsubmit\s*\(/.test(ts + html) ? ok('submission goes through FormRoot ([formRoot]) or submit()') : bad('submit with <form [formRoot]="transferForm"> + a submission action, or call submit(transferForm, action)');
  /inject\(\s*TransfersApi\s*\)/.test(ts) ? ok('uses inject(TransfersApi)') : bad('inject(TransfersApi) for the POST');
  /inject\(\s*AccountsStore\s*\)/.test(ts) ? ok('uses inject(AccountsStore) to refresh balances') : bad('inject(AccountsStore) and refresh it after a successful transfer');
  /toFixed\(\s*2\s*\)/.test(ts) ? ok('amount is sent as a money string (toFixed(2))') : bad('format the amount with .toFixed(2) before sending — money is a string on the wire');
}
if (!html) bad('transfers/transfer-form.html is missing');
else {
  (html.match(/\[formField\]\s*=/g) ?? []).length >= 3 ? ok('three inputs bound with [formField]') : bad('bind each input with [formField]="transferForm.<field>" (fromAccountId, toAccountId, amount)');
  !/formControlName|ngModel/.test(html) ? ok('no formControlName/ngModel in the template') : bad('Signal Forms bind with [formField], not formControlName/ngModel');
  /errors\(\)/.test(html) ? ok('template renders field errors from errors()') : bad('show validation messages from <field>().errors()');
  /touched\(\)/.test(html) ? ok('errors are gated on touched()') : bad('only show a field error once the field is touched()');
  /class="[^"]*\berror\b/.test(html) ? ok('has an .error element for server problems') : bad('render the server-side problem in an element with class "error"');
}

// 2. The adapter + types.
const api = read(path.join(app, 'transfers', 'transfers-api.ts'));
/export\s+class\s+TransfersApi\b/.test(api) ? ok('transfers/transfers-api.ts exports TransfersApi') : bad('create transfers/transfers-api.ts with class TransfersApi');
if (clientMode) (/TransfersService/.test(api) && /\.transfer\(\s*\{/.test(api)) ? ok('TransfersApi delegates to the generated TransfersService.transfer({ transferRequest })') : bad('TransfersApi should delegate to the generated TransfersService');
else {
/['"`]\/api\/transfers['"`]/.test(api) ? ok('TransfersApi posts to /api/transfers') : bad('post to /api/transfers');
/inject\(\s*HttpClient\s*\)/.test(api) ? ok('TransfersApi uses inject(HttpClient)') : bad('inject(HttpClient) in TransfersApi');
}
const types = read(path.join(app, 'transfers', 'transfer.ts'));
/export\s+interface\s+TransferRequest\b/.test(types) && /export\s+interface\s+TransferResponse\b/.test(types) ? ok('transfer.ts exports TransferRequest and TransferResponse') : bad('create transfers/transfer.ts exporting TransferRequest { fromAccountId: number; toAccountId: number; amount: string } and TransferResponse');

// 3. The route + nav.
const routes = read(path.join(app, 'app.routes.ts'));
/path:\s*['"]transfer['"]/.test(routes) ? ok("route 'transfer' exists") : bad("add { path: 'transfer', … TransferForm } to appRoutes (before '**')");
/routerLink="\/transfer"/.test(read(path.join(app, 'app.html'))) ? ok('nav links to /transfer') : bad('add <a routerLink="/transfer" routerLinkActive="active">Transfer</a> to the nav');

console.log(failures === 0 ? '\nChecked: the transfer form is a Signal Form with schema validation, a cross-field rule and a submission action.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
