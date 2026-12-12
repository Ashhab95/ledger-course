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
