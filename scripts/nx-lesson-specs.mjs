#!/usr/bin/env node
// Run ONE lesson's course-owned Vitest specs (`*.lesson-NN.spec.ts`) wherever they live.
//
//   node $LEDGER_ROOT/scripts/nx-lesson-specs.mjs NN        (cwd = the workspace: reference/ or practice/)
//
// Until lesson 32 every spec sits in apps/ledger-web, so this is `npx nx test ledger-web --include='**/*.lesson-NN.spec.ts'`.
// From lesson 33 the specs move with their code into libs/web/*; the script finds the projects that own them and runs
// `npx nx run-many -t test --projects=<those> --include='**/*.lesson-NN.spec.ts'`. It fails when no spec file exists or
// when a spec file is not inside any Nx project (so a spec can never be skipped silently).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const nn = String(process.argv[2] ?? '').padStart(2, '0');
if (!/^\d\d$/.test(nn)) { console.error('usage: nx-lesson-specs.mjs NN'); process.exit(2); }
const root = process.cwd();
const suffix = `.lesson-${nn}.spec.ts`;
const SKIP = new Set(['node_modules', 'dist', 'target', '.nx', '.angular', 'generated']);
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    if (SKIP.has(e)) continue;
    const p = path.join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out); else if (e.endsWith(suffix)) out.push(p);
  }
  return out;
}
const specs = [...walk(path.join(root, 'apps')), ...walk(path.join(root, 'libs'))];
if (specs.length === 0) { console.error(`No *${suffix} file found under apps/ or libs/ — start the lesson first.`); process.exit(1); }
const projects = new Set();
const orphans = [];
for (const spec of specs) {
  let owner = null;
  for (let dir = path.dirname(spec); dir.length >= root.length; dir = path.dirname(dir)) {
    const pj = path.join(dir, 'project.json');
    if (existsSync(pj)) { owner = JSON.parse(readFileSync(pj, 'utf8')).name; break; }
    if (dir === root) break;
  }
  owner ? projects.add(owner) : orphans.push(path.relative(root, spec));
}
if (orphans.length) {
  console.error(`These spec files are not inside any Nx project (no project.json above them), so nothing would run them:\n  ${orphans.join('\n  ')}`);
  process.exit(1);
}
const args = ['nx', 'run-many', '-t', 'test', `--projects=${[...projects].join(',')}`, `--include=**/*${suffix}`, '--output-style=static'];
console.log(`> npx ${args.join(' ')}`);
const r = spawnSync('npx', args, { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
