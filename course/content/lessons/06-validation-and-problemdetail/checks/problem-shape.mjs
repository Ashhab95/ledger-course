// Lesson 06 check: validation and error handling are wired the Spring MVC way.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
function walk(dir, out = []) { for (const e of readdirSync(dir)) { const p = path.join(dir, e); if (statSync(p).isDirectory()) { if (!['target','node_modules'].includes(e)) walk(p, out); } else out.push(p); } return out; }
const files = walk(apiDir);
const mainJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`));
const read = (f) => readFileSync(f, 'utf8');

// Lesson 25 onwards: the controller implements a generated interface and the hand-written DTOs are gone.
const contractMode = /<artifactId>ledger-contract<\/artifactId>/.test(readFileSync(path.join(apiDir, 'ledger-app', 'pom.xml'), 'utf8'));
if (contractMode) console.log('  ℹ contract mode (lesson 25+): generated interfaces/models replace the hand-written annotations and DTOs');

const pom = read(path.join(apiDir, 'ledger-app/pom.xml'));
/<artifactId>spring-boot-starter-validation<\/artifactId>/.test(pom) ? ok('spring-boot-starter-validation is on the classpath (Hibernate Validator)') : bad('add spring-boot-starter-validation to ledger-app — Bean Validation annotations do nothing without a validator');

const req = mainJava('OpenAccountRequest');
if (contractMode) ok('OpenAccountRequest is generated from the contract (its pattern/minimum rules are checked by lesson 25)');
else if (req) {
  const s = read(req);
  /@NotBlank/.test(s) ? ok('OpenAccountRequest.ownerName is @NotBlank') : bad('annotate ownerName with @NotBlank');
  /@DecimalMin\(/.test(s) ? ok('OpenAccountRequest.openingBalance has a @DecimalMin bound') : bad('annotate openingBalance with @DecimalMin("0.00")');
} else bad('OpenAccountRequest.java missing');

const ctrl = mainJava('AccountController');
if (contractMode) ok('@Valid @RequestBody comes from the generated interface method');
else ctrl && /@Valid\s+@RequestBody|@RequestBody\s+@Valid/.test(read(ctrl)) ? ok('controller validates the body with @Valid') : bad('put @Valid next to @RequestBody on the POST handler — annotations on the record alone are not enforced');

const handler = mainJava('ApiExceptionHandler');
if (handler) {
  const s = read(handler);
  /@RestControllerAdvice/.test(s) ? ok('ApiExceptionHandler is a @RestControllerAdvice') : bad('annotate ApiExceptionHandler with @RestControllerAdvice');
  /extends\s+ResponseEntityExceptionHandler/.test(s) ? ok('…and extends ResponseEntityExceptionHandler (framework exceptions become ProblemDetail too)') : bad('make ApiExceptionHandler extend ResponseEntityExceptionHandler');
  /@ExceptionHandler\(\s*AccountNotFoundException\.class\s*\)/.test(s) ? ok('maps AccountNotFoundException explicitly') : bad('add an @ExceptionHandler(AccountNotFoundException.class) method returning a ProblemDetail');
  /ProblemDetail/.test(s) ? ok('builds ProblemDetail bodies') : bad('return ProblemDetail (RFC 9457) bodies, not ad-hoc maps');
} else bad('ApiExceptionHandler.java missing (expected in dev.ledger.web)');

const yamlPath = path.join(apiDir, 'ledger-app/src/main/resources/application.yaml');
const yaml = existsSync(yamlPath) ? read(yamlPath) : '';
/problemdetails:\s*\n\s*enabled:\s*true/.test(yaml) ? ok('spring.mvc.problemdetails.enabled is true') : bad('set spring.mvc.problemdetails.enabled: true in application.yaml');

console.log(failures === 0 ? '\nChecked: validation + ProblemDetail wiring is complete.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
