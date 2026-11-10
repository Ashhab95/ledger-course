// Lesson 04 check: REST conventions and the Boot 4 test-module split.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = path.join(dir, e);
    if (statSync(p).isDirectory()) { if (!['target', 'node_modules'].includes(e)) walk(p, out); }
    else out.push(p);
  }
  return out;
}
const files = walk(apiDir);
const java = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`));
const read = (f) => readFileSync(f, 'utf8');

// Lesson 25 onwards: the controller implements a generated interface and the hand-written DTOs are gone.
const contractMode = /<artifactId>ledger-contract<\/artifactId>/.test(readFileSync(path.join(apiDir, 'ledger-app', 'pom.xml'), 'utf8'));
if (contractMode) console.log('  ℹ contract mode (lesson 25+): generated interfaces/models replace the hand-written annotations and DTOs');

const ctrl = java('AccountController');
if (!ctrl) bad('AccountController.java is missing');
else {
  const s = read(ctrl);
  /@RestController/.test(s) ? ok('AccountController is a @RestController (every method returns a body, not a view name)') : bad('AccountController should be annotated @RestController');
  if (contractMode) {
    /implements\s+AccountsApi/.test(s) ? ok('AccountController implements the generated AccountsApi (mappings come from the interface)') : bad('AccountController should implement AccountsApi');
    /ResponseEntity\s*\.\s*created\(/.test(s) ? ok('POST answers 201 Created with a Location header (ResponseEntity.created)') : bad('POST should return ResponseEntity.created(location).body(...) — 201, not 200');
    /dev\.ledger\.api\.model\.Account/.test(s) ? ok('handlers return the generated dev.ledger.api.model.Account, not the entity') : bad('return the generated API model, not the JPA entity');
  } else {
  /@RequestMapping\(\s*"\/api\/accounts"\s*\)/.test(s) ? ok('class-level @RequestMapping("/api/accounts")') : bad('put @RequestMapping("/api/accounts") on the class so the methods only add the suffix');
  /@GetMapping\(\s*"\/\{id\}"\s*\)/.test(s) ? ok('GET /api/accounts/{id} uses a path variable') : bad('expected @GetMapping("/{id}") with @PathVariable Long id');
  /@PostMapping/.test(s) && /@RequestBody/.test(s) ? ok('POST reads the JSON body with @RequestBody') : bad('expected a @PostMapping handler taking @RequestBody OpenAccountRequest');
  /ResponseEntity\s*\.\s*created\(/.test(s) ? ok('POST answers 201 Created with a Location header (ResponseEntity.created)') : bad('POST should return ResponseEntity.created(location).body(...) — 201, not 200');
  !/\bAccount\b\s+\w+\s*\(\s*@PathVariable/.test(s) && /AccountResponse/.test(s) ? ok('handlers return AccountResponse DTOs, not the domain Account') : bad('return AccountResponse records from handlers instead of exposing the Account class');
  }
}
if (!contractMode) for (const n of ['AccountResponse', 'OpenAccountRequest']) {
  const f = java(n);
  if (!f) { bad(`${n}.java is missing`); continue; }
  new RegExp(`record\\s+${n}\\s*\\(`).test(read(f)) ? ok(`${n} is a Java record`) : bad(`${n} should be a record — immutable, no boilerplate, Jackson 3 serialises it directly`);
}
const pom = read(path.join(apiDir, 'ledger-app', 'pom.xml'));
/<artifactId>spring-boot-starter-webmvc-test<\/artifactId>/.test(pom) ? ok('ledger-app depends on spring-boot-starter-webmvc-test (Boot 4: @WebMvcTest moved into its own module)') : bad('add org.springframework.boot:spring-boot-starter-webmvc-test (test scope) — in Boot 4, @WebMvcTest lives in spring-boot-webmvc-test');

console.log(failures === 0 ? '\nChecked: REST shape and Boot 4 test module are in place.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
