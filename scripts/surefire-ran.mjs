#!/usr/bin/env node
// Guard against `-Dgroups=lesson-NN` passing vacuously: assert that Surefire actually executed >= MIN tests in this run.
//   node scripts/surefire-ran.mjs <reactorDir> [minTests=1] [maxAgeSeconds=900]
import { readdirSync, statSync, readFileSync } from 'node:fs';
import path from 'node:path';
const root = path.resolve(process.argv[2] ?? '.');
const min = Number(process.argv[3] ?? 1);
const maxAge = Number(process.argv[4] ?? 900) * 1000;
const now = Date.now();
let total = 0, files = 0;
function walk(dir) {
  for (const e of readdirSync(dir)) {
    const p = path.join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) { if (e !== 'node_modules' && e !== '.git') walk(p); }
    else if (/surefire-reports[\\/]TEST-.*\.xml$/.test(p) && now - st.mtimeMs < maxAge) {
      const m = readFileSync(p, 'utf8').match(/<testsuite[^>]*\btests="(\d+)"/);
      if (m) { total += Number(m[1]); files++; }
    }
  }
}
walk(root);
if (total >= min) { console.log(`Checked: ${total} test(s) in ${files} class(es) ran in this invocation.`); process.exit(0); }
console.log(`✘ Expected at least ${min} test(s) to run for this lesson's tag, but Surefire reports show ${total}. Is the test class present and tagged?`);
process.exit(1);
