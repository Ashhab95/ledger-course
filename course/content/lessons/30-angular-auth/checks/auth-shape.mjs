// Lesson 30 check: the auth pieces are the Angular 22 idioms — functions, signals, inject() — wired where the docs say.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { routeTable, webLayout } from '../../../../../scripts/lib/web-layout.mjs';
const webDir = process.argv[2];
const app = path.join(webDir, 'src', 'app');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
// Lesson 33+: files move from apps/ledger-web/src/app into libs/web/* — `read`/`exists` find them in either place.
const layout = webLayout(webDir);
const { read, exists } = layout;
const code = (s) => s.replace(/(^|\s)\/\*[\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/[^\n]*/g, '$1');

// 1. Files, named per the Angular style guide (no .component / .service suffixes).
for (const f of ['login-page.ts', 'login-page.html', 'auth-store.ts', 'auth-interceptor.ts', 'auth-guard.ts']) exists(path.join(app, 'auth', f)) ? ok(`auth/${f}`) : bad(`apps/ledger-web/src/app/auth/${f} missing`);
!['login.component.ts', 'auth.service.ts', 'auth.guard.ts', 'auth.interceptor.ts'].some((f) => exists(path.join(app, 'auth', f))) ? ok('no .component/.service/.guard/.interceptor suffixes (style guide: name by what it is, not its kind)') : bad('drop the .component/.service/.guard/.interceptor suffixes — the Angular style guide names files after the thing itself');

// 2. The store: a signal persisted in sessionStorage.
const store = code(read(path.join(app, 'auth', 'auth-store.ts')));
/export\s+class\s+AuthStore\b/.test(store) ? ok('class AuthStore') : bad('export class AuthStore');
/@Injectable\(\s*\{\s*providedIn:\s*['"]root['"]\s*\}\s*\)/.test(store) ? ok("AuthStore is providedIn: 'root'") : bad("decorate AuthStore with @Injectable({ providedIn: 'root' })");
/sessionStorage/.test(store) ? ok('token persisted in sessionStorage (survives a reload, dies with the tab — the trade-off the lesson discusses)') : bad('persist the token in sessionStorage so a page reload does not log the user out');
/\bsignal\s*(<[^>]*>)?\s*\(/.test(store) && /\bcomputed\s*\(/.test(store) ? ok('state is a signal; derived values are computed()') : bad('keep the token in a signal(...) and derive isAuthenticated / username with computed(...)');
/isAuthenticated\s*=/.test(store) ? ok('isAuthenticated') : bad('expose readonly isAuthenticated = computed(() => token() !== null)');
/\blogout\s*\(\s*\)/.test(store) ? ok('logout()') : bad('add logout(): clear the signal AND sessionStorage');

// 3. The interceptor: a function, registered with withInterceptors.
const icp = code(read(path.join(app, 'auth', 'auth-interceptor.ts')));
/export\s+const\s+authInterceptor\s*:\s*HttpInterceptorFn\b/.test(icp) ? ok('authInterceptor is a functional interceptor (HttpInterceptorFn)') : bad('export const authInterceptor: HttpInterceptorFn = (req, next) => { … } — a function, not an @Injectable class');
/inject\(\s*AuthStore\s*\)/.test(icp) ? ok('reads the token with inject(AuthStore) (interceptors run in an injection context)') : bad('get the store with inject(AuthStore) inside the interceptor body');
/\.clone\(/.test(icp) && /Bearer\s*\$\{/.test(icp) ? ok('clones the request with `Authorization: Bearer <token>` (HttpRequest is immutable)') : bad('req.clone({ headers: req.headers.set("Authorization", `Bearer ${token}`) }) — requests are immutable, clone them');
/catchError\s*\(/.test(icp) && /401/.test(icp) ? ok('handles 401 globally with catchError') : bad('pipe next(req) through catchError and react to status 401');
/logout\(\)/.test(icp) && /navigate(ByUrl)?\s*\(/.test(icp) && /\/login/.test(icp) ? ok('on 401: store.logout() + navigate to /login') : bad('on 401 clear the store (logout()) and router.navigate(["/login"], …)');
/throwError\s*\(/.test(icp) ? ok('re-throws so the caller still sees the error') : bad('return throwError(() => error) after handling — swallowing the error would make callers think the request succeeded');
const config = read(path.join(app, 'app.config.ts'));
/provideHttpClient\(\s*withInterceptors\(\s*\[[^\]]*\bauthInterceptor\b[^\]]*\]\s*\)\s*\)/.test(config) /* lesson 44 adds a second interceptor to the list */ ? ok('app.config.ts: provideHttpClient(withInterceptors([authInterceptor]))') : bad('register it: provideHttpClient(withInterceptors([authInterceptor])) in app.config.ts');

// 4. The guard: CanActivateFn returning a UrlTree with returnUrl.
const guard = code(read(path.join(app, 'auth', 'auth-guard.ts')));
/export\s+const\s+authGuard\s*:\s*CanActivateFn\b/.test(guard) ? ok('authGuard is a CanActivateFn') : bad('export const authGuard: CanActivateFn = (route, state) => { … }');
/createUrlTree\(\s*\[\s*['"]\/login['"]\s*\]/.test(guard) && /returnUrl/.test(guard) ? ok("redirects with router.createUrlTree(['/login'], { queryParams: { returnUrl } }) — a UrlTree, not a side-effect navigation") : bad("return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }) when there is no token");
/state\.url/.test(guard) ? ok('returnUrl comes from state.url (where the user wanted to go)') : bad('use state.url as the returnUrl');
// Lesson 34+ ("feature mode"): leaf routes live in feature libraries mounted with loadChildren; a guard on the mount
// protects every child (canActivate on a parent runs before any child activates; the L30 guard spec proves it on /transfer).
const table = routeTable(webDir);
if (table.featureMode) {
  const login = table.find('login');
  login ? ok("route 'login'") : bad("mount the auth feature at 'login' (its routes need { path: '', component: LoginPage })");
  login && !login.hasCanActivate ? ok('login is NOT guarded (or nobody could ever log in)') : login && bad('remove canActivate from the login route');
  const guardedLeaves = table.leaves.filter((l) => l.fullPath !== 'login' && !l.redirect);
  const open = guardedLeaves.filter((l) => !l.guarded);
  guardedLeaves.length >= 5 && open.length === 0 && !guardedLeaves.some((l) => l.unresolved) ? ok(`every other route (${guardedLeaves.length}) is behind canActivate: [authGuard] — on the route itself or on the shell route that mounts its feature`) : bad(`put canActivate: [authGuard] on every shell route except login (accounts, transfer and the ** wildcard); unguarded: ${open.map((l) => '/' + l.fullPath).join(', ') || '(could not read the feature routes)'}`);
} else {
const routes = code(read(path.join(app, 'app.routes.ts')));
const routeObjects = routes.match(/\{[^{}]*path:\s*['"][^'"]*['"][^{}]*(\{[^{}]*\}[^{}]*)*\}/g) ?? [];
const loginRoute = routeObjects.find((r) => /path:\s*['"]login['"]/.test(r));
loginRoute ? ok("route 'login'") : bad("add { path: 'login', component: LoginPage } to appRoutes");
loginRoute && !/canActivate/.test(loginRoute) ? ok('login is NOT guarded (or nobody could ever log in)') : loginRoute && bad('remove canActivate from the login route');
const guarded = routeObjects.filter((r) => !/path:\s*['"]login['"]/.test(r) && !/redirectTo/.test(r));
guarded.length >= 5 && guarded.every((r) => /canActivate:\s*\[\s*authGuard\s*\]/.test(r)) ? ok(`every other route (${guarded.length}) carries canActivate: [authGuard]`) : bad('put canActivate: [authGuard] on EVERY route except login (accounts, accounts/:id, transactions, transfer and the ** wildcard)');
}

// 5. The login page: a Signal Form over the generated AuthService.
const login = code(read(path.join(app, 'auth', 'login-page.ts')));
const loginHtml = read(path.join(app, 'auth', 'login-page.html'));
/export\s+class\s+LoginPage\b/.test(login) ? ok('class LoginPage') : bad('export class LoginPage');
/from\s+['"]@angular\/forms\/signals['"]/.test(login) && /\bform\s*\(/.test(login) && /\brequired\s*\(/.test(login) ? ok('Signal Form: form(model, schema) with required(...) from @angular/forms/signals') : bad("build the login form with form(this.model, (p) => { required(p.username); required(p.password); }) from '@angular/forms/signals'");
/AuthService/.test(login) && /from\s+['"]@ledger\/api-client['"]/.test(login) && /\.login\(\s*\{\s*loginRequest/.test(login) ? ok('calls the GENERATED AuthService.login({ loginRequest }) — no hand-written URL') : bad("inject(AuthService) from '@ledger/api-client' and call authService.login({ loginRequest: { username, password } })");
/inject\(\s*AuthStore\s*\)/.test(login) && /inject\(\s*Router\s*\)/.test(login) ? ok('stores the token and navigates (AuthStore + Router)') : bad('inject(AuthStore) to keep the token and inject(Router) to leave the page');
/returnUrl/.test(login) ? ok('honours returnUrl (query param → input via withComponentInputBinding)') : bad('read the returnUrl query param (input<string>() with withComponentInputBinding) and navigate there after login');
/type="password"/.test(loginHtml) ? ok('password field is type="password"') : bad('the password input must be type="password"');
/\[formRoot\]/.test(loginHtml) && /\[formField\]/.test(loginHtml) ? ok('[formRoot] + [formField] bindings') : bad('bind the <form> with [formRoot] and the inputs with [formField]');

// 6. The shell shows who is logged in and offers logout.
const shell = read(path.join(app, 'app.html')) + read(path.join(app, 'app.ts'));
/isAuthenticated\(\)/.test(shell) && /logout/.test(shell) ? ok('nav shows the user and a logout action when authenticated') : bad('in app.html show the username and a Log out button when auth.isAuthenticated()');

console.log(failures === 0 ? '\nChecked: a functional interceptor, a functional guard, a signal store and a Signal Form — auth the Angular 22 way.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
