// Shared by the Angular lessons' structural checks (course/content/lessons/NN-*/checks/*.mjs).
//
// Lessons 15–31 keep every frontend file under apps/ledger-web/src/app/<feature>/. From lesson 33 the same files
// move, name unchanged, into libraries under libs/web/*/src/lib/. Check scripts are global across lesson states,
// so they ask for a file by its ORIGINAL app path and this helper finds it wherever it lives now:
//   1. the app path itself, if it (still) exists, plus
//   2. every file with the same basename under libs/web/*/src.
// When more than one file matches (e.g. two libraries each own an `account.ts`), read() returns them concatenated:
// a "must contain" assertion is satisfied by any of them, a "must not contain" assertion has to hold for all.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e === 'generated') continue;
    const p = path.join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

/** @param {string} webDir absolute path of apps/ledger-web */
export function webLayout(webDir) {
  const workspaceRoot = path.resolve(webDir, '..', '..');
  const app = path.join(webDir, 'src', 'app');
  const libsWeb = path.join(workspaceRoot, 'libs', 'web');
  const libRoots = existsSync(libsWeb)
    ? readdirSync(libsWeb).map((d) => path.join(libsWeb, d)).filter((d) => existsSync(path.join(d, 'project.json')))
    : [];
  const libFiles = libRoots.flatMap((d) => walk(path.join(d, 'src')));
  /** Every location of the file originally at `appPath` (absolute, under apps/ledger-web). */
  const find = (appPath) => {
    const hits = existsSync(appPath) ? [appPath] : [];
    const base = path.basename(appPath);
    return [...new Set([...hits, ...libFiles.filter((f) => path.basename(f) === base)])];
  };
  return {
    workspaceRoot,
    app,
    /** true from lesson 33 on: at least one library exists under libs/web */
    libMode: libRoots.length > 0,
    /** names of the libs/web/* folders that are Nx projects, e.g. ['data-access', 'ui'] */
    libs: libRoots.map((d) => path.basename(d)),
    libDir: (name) => path.join(libsWeb, name),
    find,
    exists: (appPath) => find(appPath).length > 0,
    read: (appPath) => find(appPath).map((f) => readFileSync(f, 'utf8')).join('\n'),
    /** every source file of the web frontend: the app shell plus all libs/web/* libraries */
    files: () => [...walk(app), ...libFiles],
    /** the Nx project (name + root) that owns an absolute file path, from the nearest project.json */
    projectOf: (file) => {
      for (let dir = path.dirname(file); dir.startsWith(workspaceRoot); dir = path.dirname(dir)) {
        const pj = path.join(dir, 'project.json');
        if (existsSync(pj)) return { name: JSON.parse(readFileSync(pj, 'utf8')).name, root: dir };
        if (dir === workspaceRoot) break;
      }
      return null;
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Route tables. Lessons 18–33 declare every route in apps/ledger-web/src/app/app.routes.ts. From lesson 34 the
// shell only mounts feature libraries (`{ path: 'accounts', loadChildren: () => import('@ledger/web/feature-accounts')
// .then((m) => m.accountsRoutes) }`) and the leaf routes live in the library's `*.routes.ts`. `routeTable()` flattens
// both shapes into one list of leaf routes, so a check can ask "is /accounts/:id lazy and guarded?" in either world.
// ---------------------------------------------------------------------------------------------------------------
const stripComments = (s) => s.replace(/(^|\s)\/\*[\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/[^\n]*/g, '$1');

/** The top-level `{ … }` object literals of the array assigned to `export const <name>` (any name when omitted). */
function routeObjects(source, exportName) {
  const src = stripComments(source);
  const decl = new RegExp(`export\\s+const\\s+${exportName ?? '\\w+'}\\s*(?::\\s*[\\w\\[\\]<>]+)?\\s*=\\s*\\[`).exec(src);
  if (!decl) return [];
  const out = [];
  let depth = 0, start = -1, brackets = 1;
  for (let i = decl.index + decl[0].length; i < src.length && brackets > 0; i++) {
    const c = src[i];
    if (c === '[') brackets++;
    else if (c === ']') brackets--;
    else if (c === '{') { if (depth === 0 && brackets === 1) start = i; depth++; }
    else if (c === '}') { depth--; if (depth === 0 && brackets === 1 && start >= 0) { out.push(src.slice(start, i + 1)); start = -1; } }
  }
  return out;
}

function describeRoute(obj) {
  const pathMatch = /path:\s*(['"])([^'"]*)\1/.exec(obj);
  const lazyChildren = /loadChildren:\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]\s*\)\s*\.then\(\s*\(?\s*(\w+)\s*\)?\s*=>\s*\2\.(\w+)/.exec(obj);
  const lazyComponent = /loadComponent:\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]\s*\)(?:\s*\.then\(\s*\(?\s*(\w+)\s*\)?\s*=>\s*\2\.(\w+))?/.exec(obj);
  return {
    text: obj,
    path: pathMatch ? pathMatch[2] : null,
    redirect: /redirectTo\s*:/.test(obj),
    guarded: /canActivate:\s*\[\s*authGuard\s*\]/.test(obj),
    hasCanActivate: /canActivate/.test(obj),
    component: /[^a-zA-Z]component:\s*(\w+)/.exec(obj)?.[1] ?? lazyComponent?.[3] ?? null,
    loadComponent: lazyComponent ? lazyComponent[1] : null,
    loadChildren: lazyChildren ? { from: lazyChildren[1], exportName: lazyChildren[3] } : null,
  };
}

/**
 * @param {string} webDir absolute path of apps/ledger-web
 * @returns {{ featureMode: boolean, appSource: string, top: object[], leaves: object[], find: (fullPath: string) => object | undefined }}
 *   leaves: { fullPath, component, lazy, guarded, hasCanActivate, redirect, where: 'app' | <alias>, mount?, text }
 */
export function routeTable(webDir) {
  const workspaceRoot = path.resolve(webDir, '..', '..');
  const appRoutesFile = path.join(webDir, 'src', 'app', 'app.routes.ts');
  const appSource = existsSync(appRoutesFile) ? readFileSync(appRoutesFile, 'utf8') : '';
  const top = routeObjects(appSource).map(describeRoute).filter((r) => r.path !== null);
  let paths = {};
  try { paths = JSON.parse(readFileSync(path.join(workspaceRoot, 'tsconfig.base.json'), 'utf8')).compilerOptions?.paths ?? {}; } catch { /* no aliases yet */ }
  const leaves = [];
  for (const r of top) {
    if (!r.loadChildren) {
      leaves.push({ fullPath: r.path, component: r.component, lazy: Boolean(r.loadComponent), loadComponent: r.loadComponent, guarded: r.guarded, hasCanActivate: r.hasCanActivate, redirect: r.redirect, where: 'app', text: r.text });
      continue;
    }
    const entry = paths[r.loadChildren.from]?.[0];
    const libSrc = entry ? path.dirname(path.join(workspaceRoot, entry)) : null;
    const routeFiles = libSrc ? walk(libSrc).filter((f) => /routes\.ts$/.test(f)) : [];
    const children = routeFiles.flatMap((f) => routeObjects(readFileSync(f, 'utf8'), r.loadChildren.exportName)).map(describeRoute).filter((c) => c.path !== null);
    for (const c of children) {
      leaves.push({
        fullPath: [r.path, c.path].filter((s) => s !== '').join('/'),
        component: c.component, lazy: true, loadComponent: c.loadComponent,
        guarded: r.guarded || c.guarded, hasCanActivate: r.hasCanActivate || c.hasCanActivate, redirect: c.redirect,
        where: r.loadChildren.from, mount: r, text: c.text,
      });
    }
    if (children.length === 0) leaves.push({ fullPath: r.path, component: null, lazy: true, guarded: r.guarded, hasCanActivate: r.hasCanActivate, redirect: false, where: r.loadChildren.from, mount: r, unresolved: true, text: r.text });
  }
  return { featureMode: top.some((r) => r.loadChildren), appSource, top, leaves, find: (fullPath) => leaves.find((l) => l.fullPath === fullPath) };
}
