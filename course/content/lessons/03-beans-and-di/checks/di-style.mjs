// Lesson 03 check: the shape of the code, not just its behaviour.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };

function walk(dir, out = []) {
  if (!statSync(dir, { throwIfNoEntry: false })) return out;
  for (const e of readdirSync(dir)) {
    const p = path.join(dir, e);
    if (statSync(p).isDirectory()) { if (e !== 'target' && e !== 'test') walk(p, out); }
    else if (p.endsWith('.java') && p.includes(`${path.sep}main${path.sep}`)) out.push(p);
  }
  return out;
}
const files = walk(apiDir);
const byName = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`));
const read = (f) => readFileSync(f, 'utf8');

for (const n of ['Account', 'AccountRepository', 'AccountService', 'LedgerConfig', 'ReferenceGenerator']) {
  byName(n) ? ok(`${n}.java exists`) : bad(`${n}.java is missing under src/main/java`);
}
// InMemoryAccountRepository (replaced by Spring Data in lesson 09) and DemoDataLoader (replaced by Flyway seeds in lesson 10)
// are required only while they exist: this script also runs against every later lesson's solution.
const laterLessonFiles = ['InMemoryAccountRepository', 'DemoDataLoader'];
const stillInMemory = !!byName('InMemoryAccountRepository');
// Say "replaced" only when the later lesson's replacement is really there; at lesson 03 a missing file is simply not written yet
// (this script does not fail on it: the lesson's Spring test does).
const note = (m) => console.log(`  – ${m}`);
const hasSpringData = files.some((f) => /extends\s+(Jpa|Crud|List)\w*Repository/.test(read(f)));
const hasFlyway = !!statSync(path.join(apiDir, 'ledger-core', 'src', 'main', 'resources', 'db', 'migration'), { throwIfNoEntry: false }) || !!statSync(path.join(apiDir, 'ledger-app', 'src', 'main', 'resources', 'db', 'migration'), { throwIfNoEntry: false });
if (stillInMemory) ok('InMemoryAccountRepository.java exists (lesson 03–08 state)');
else if (hasSpringData) ok('InMemoryAccountRepository already replaced by a Spring Data repository (lesson 09+ state)');
else note('InMemoryAccountRepository.java is not written yet (the test for this lesson needs it)');
if (byName('DemoDataLoader')) ok('DemoDataLoader.java exists');
else if (hasFlyway) ok('DemoDataLoader already replaced by Flyway seed migrations (lesson 10+ state)');
else note('DemoDataLoader.java is not written yet (the test for this lesson needs it)');
const svc = byName('AccountService');
if (svc) {
  const s = read(svc);
  /@Service/.test(s) ? ok('AccountService is annotated @Service') : bad('AccountService should be annotated @Service');
  !/@Autowired/.test(s) ? ok('AccountService uses constructor injection (no @Autowired anywhere)') : bad('AccountService should not use @Autowired — inject through the constructor');
  /private\s+final\s+AccountRepository/.test(s) ? ok('AccountService keeps its AccountRepository in a private final field') : bad('AccountService should hold a `private final AccountRepository` field assigned in the constructor');
  /private\s+final\s+Clock/.test(s) ? ok('AccountService receives the Clock bean (so time is injectable in tests)') : bad('AccountService should receive a `Clock` through its constructor');
}
const repo = byName('InMemoryAccountRepository');
if (repo) {
  const s = read(repo);
  /@Repository/.test(s) ? ok('InMemoryAccountRepository is annotated @Repository') : bad('InMemoryAccountRepository should be annotated @Repository');
  /implements\s+AccountRepository/.test(s) ? ok('InMemoryAccountRepository implements the AccountRepository interface') : bad('InMemoryAccountRepository should implement AccountRepository');
}
const cfg = byName('LedgerConfig');
if (cfg) {
  const s = read(cfg);
  /@Configuration/.test(s) && /@Bean/.test(s) && /Clock/.test(s) ? ok('LedgerConfig declares the Clock @Bean in a @Configuration class') : bad('LedgerConfig should be a @Configuration class with a @Bean method returning Clock');
}
const gen = byName('ReferenceGenerator');
if (gen) {
  const s = read(gen);
  /@Scope\(\s*"prototype"\s*\)/.test(s) || /@Scope\([^)]*SCOPE_PROTOTYPE/.test(s) ? ok('ReferenceGenerator is prototype-scoped (a new instance per lookup)') : bad('ReferenceGenerator should be annotated @Scope("prototype")');
  /@PostConstruct/.test(s) ? ok('ReferenceGenerator has a @PostConstruct lifecycle hook') : bad('ReferenceGenerator should log from a @PostConstruct method so the lifecycle is observable');
}
const allMain = files.map(read).join('\n');
!/@Autowired\s*\n\s*(private|protected|public)?\s*[A-Z]\w*\s+\w+\s*;/.test(allMain) ? ok('no field injection anywhere in main sources') : bad('field injection detected (@Autowired on a field) — use constructor injection');

console.log(failures === 0 ? '\nChecked: components are wired the Spring way (constructor injection, stereotypes, @Bean for third-party types).' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
