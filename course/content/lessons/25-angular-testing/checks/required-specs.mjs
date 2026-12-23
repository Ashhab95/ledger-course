// Lesson 25 check (1/3): the learner's spec files exist and contain the required `it(...)` titles, un-skipped.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { webLayout } from '../../../../../scripts/lib/web-layout.mjs';

const repoDir = process.argv[2];
const requiredFile = process.argv[3];
const required = JSON.parse(readFileSync(requiredFile, 'utf8'));
// Lesson 36+: the specs move with their code into libs/web/* (same file name) — look there too.
const layout = webLayout(path.join(repoDir, 'apps', 'ledger-web'));
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

for (const [relPath, titles] of Object.entries(required)) {
  const found = layout.find(path.join(repoDir, relPath));
  if (found.length === 0) { bad(`${relPath} is missing — create it next to the code it tests`); continue; }
  if (found.length > 1) { bad(`${path.basename(relPath)} exists ${found.length} times (${found.map((p) => path.relative(repoDir, p)).join(', ')}) — keep one, next to the code it tests`); continue; }
  const src = readFileSync(found[0], 'utf8');
  ok(`${path.relative(repoDir, found[0])} exists`);
  for (const title of titles) {
    const t = escapeRegExp(title);
    // it('title' | it("title" | it(`title` | test(...) — and not it.skip / xit / it.todo
    const present = new RegExp(`\\b(it|test)\\s*\\(\\s*(['"\`])${t}\\2`).test(src);
    const skipped = new RegExp(`\\b(xit|xtest|(it|test)\\.(skip|todo))\\s*\\(\\s*(['"\`])${t}\\4`).test(src);
    if (present && !skipped) ok(`  it('${title}')`);
    else if (skipped) bad(`  it('${title}') is skipped — un-skip it`);
    else bad(`  missing it('${title}') in ${path.basename(relPath)} (copy the title exactly)`);
  }
  const expects = (src.match(/\bexpect\s*\(/g) ?? []).length;
  expects >= titles.length ? ok(`  ${expects} expect(...) calls`) : bad(`  only ${expects} expect(...) call(s) for ${titles.length} tests — every test needs at least one assertion`);
  /from\s+['"]@angular\/core\/testing['"]/.test(src) ? ok('  uses TestBed from @angular/core/testing') : bad('  import { TestBed } from \'@angular/core/testing\' — these are Angular specs, not plain unit tests');
}

console.log(failures === 0 ? '\nChecked: all required specs are present with the expected titles.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
