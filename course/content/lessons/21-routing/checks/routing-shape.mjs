// Lesson 21 check: the route table is declared the Angular 22 way (shape; the harness spec covers behaviour).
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

// 1. The route table.
const routes = read(path.join(app, 'app.routes.ts'));
if (!routes) bad('app.routes.ts is missing');
else {
  /export\s+const\s+appRoutes\s*:\s*Routes\b/.test(routes) ? ok('appRoutes is typed Routes') : bad('declare `export const appRoutes: Routes = [...]` (import Routes from @angular/router)');
  /path:\s*''[\s\S]*?redirectTo:\s*['"]\/?accounts['"]/.test(routes) ? ok("'' redirects to /accounts") : bad("add { path: '', redirectTo: 'accounts', pathMatch: 'full' }");
  /pathMatch:\s*['"]full['"]/.test(routes) ? ok("redirect uses pathMatch: 'full' (an empty path would otherwise match EVERY url as a prefix)") : bad("the '' redirect needs pathMatch: 'full'");
  // Lesson 37+ ("feature mode"): the shell mounts feature libraries with loadChildren and the leaf routes live in the
  // library's *.routes.ts. routeTable() flattens both shapes, so the same three facts are asserted in either world.
  const table = routeTable(webDir);
  if (table.featureMode) {
    console.log('  ℹ feature mode (lesson 37+): leaf routes are read from the lazily loaded feature libraries');
    const list = table.find('accounts');
    list && list.component === 'AccountsPage' ? ok(`'accounts' renders AccountsPage (route '' of ${list.where}, mounted at 'accounts')`) : bad("the feature library mounted at 'accounts' needs { path: '', component: AccountsPage }");
    const detail = table.find('accounts/:id');
    detail ? ok("'accounts/:id' route exists (':id' inside the feature mounted at 'accounts')") : bad("add { path: ':id', component: AccountDetailPage } to the routes of the feature mounted at 'accounts'");
    detail && detail.lazy && (detail.component === 'AccountDetailPage' || /account-detail-page/.test(detail.loadComponent ?? '')) ? ok('the detail page is lazy: its whole feature library is loaded with loadChildren: () => import(…)') : bad("the detail page must stay out of the main bundle: mount its feature with loadChildren: () => import('@ledger/web/feature-accounts').then((m) => m.accountsRoutes)");
  } else {
  /path:\s*['"]accounts['"][\s\S]*?component:\s*AccountsPage/.test(routes) ? ok("'accounts' renders AccountsPage eagerly") : bad("add { path: 'accounts', component: AccountsPage }");
  /path:\s*['"]accounts\/:id['"]/.test(routes) ? ok("'accounts/:id' route exists") : bad("add a route with path: 'accounts/:id'");
  /loadComponent:\s*\(\)\s*=>\s*import\(\s*['"][^'"]*account-detail-page['"]\s*\)/.test(routes) ? ok('the detail page is lazy: loadComponent: () => import(…account-detail-page…)') : bad("use loadComponent: () => import('./accounts/account-detail-page').then((m) => m.AccountDetailPage)");
  }
  !/^import\s.*AccountDetailPage.*from/m.test(routes) ? ok('AccountDetailPage is NOT statically imported in app.routes.ts (that would defeat lazy loading)') : bad('remove the static `import { AccountDetailPage }` from app.routes.ts — a static import pulls the lazy chunk into the main bundle');
  const wildcardIdx = routes.search(/path:\s*['"]\*\*['"]/);
  wildcardIdx >= 0 ? ok("wildcard '**' route exists") : bad("add { path: '**', component: NotFoundPage } as the LAST route");
  if (wildcardIdx >= 0) {
    const after = routes.slice(wildcardIdx);
    !/path:\s*['"](?!\*\*)[^'"]*['"]/.test(after) ? ok('wildcard is the last route (routes match first-wins)') : bad("the '**' route must be last — anything after it is unreachable");
  }
}

// 2. Router features in the app config.
const config = read(path.join(app, 'app.config.ts'));
/provideRouter\(\s*appRoutes\s*,[\s\S]*?withComponentInputBinding\(\)/.test(config) ? ok('provideRouter(appRoutes, withComponentInputBinding())') : bad('pass withComponentInputBinding() to provideRouter so :id becomes a component input');

// 3. The detail page reads the param as a signal input.
const detail = read(path.join(app, 'accounts', 'account-detail-page.ts'));
if (!detail) bad('accounts/account-detail-page.ts is missing');
else {
  /export\s+class\s+AccountDetailPage\b/.test(detail) ? ok('class AccountDetailPage') : bad('name the class AccountDetailPage');
  /\bid\s*=\s*input\.required<\s*string\s*>\s*\(\s*\)/.test(detail) ? ok('id = input.required<string>() — bound from the :id route parameter') : bad('declare `readonly id = input.required<string>();` (route params arrive as strings)');
  !/ActivatedRoute/.test(detail) ? ok('no ActivatedRoute plumbing needed') : bad('with withComponentInputBinding you do not need ActivatedRoute here — use the input');
  exists(path.join(app, 'accounts', 'account-detail-page.html')) ? ok('template in account-detail-page.html') : bad('put the template in account-detail-page.html');
}

// 4. Not-found page + nav shell.
const notFound = read(path.join(app, 'not-found-page.ts'));
/export\s+class\s+NotFoundPage\b/.test(notFound) ? ok('not-found-page.ts exports NotFoundPage') : bad('create not-found-page.ts exporting class NotFoundPage');
const appHtml = read(path.join(app, 'app.html'));
/<router-outlet\s*\/?>/.test(appHtml) ? ok('app.html has <router-outlet />') : bad('render routed pages with <router-outlet /> in app.html');
/routerLink/.test(appHtml) ? ok('app.html navigates with routerLink') : bad('use routerLink (not href) for in-app links in app.html');
/routerLinkActive/.test(appHtml) ? ok('app.html marks the active link with routerLinkActive') : bad('add routerLinkActive="active" to the nav links');
const appTs = read(path.join(app, 'app.ts'));
/RouterOutlet/.test(appTs) && /RouterLink\b/.test(appTs) ? ok('App imports RouterOutlet and RouterLink (standalone imports, not RouterModule)') : bad('import RouterOutlet, RouterLink, RouterLinkActive into App\'s imports array');

console.log(failures === 0 ? '\nChecked: the route table redirects, lazy-loads the detail page, binds :id to an input and falls back to NotFoundPage.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
