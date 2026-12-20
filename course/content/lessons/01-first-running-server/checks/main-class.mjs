// Lesson 01 check: the smallest Spring Boot application is one class.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const file = path.join(apiDir, 'ledger-app/src/main/java/dev/ledger/LedgerApplication.java');
if (!existsSync(file)) { bad('ledger-app/src/main/java/dev/ledger/LedgerApplication.java does not exist yet — the folders after src/main/java must match the package (dev.ledger)'); process.exit(1); }
const src = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/^\s*package\s+dev\.ledger\s*;/m.test(src) ? ok('package dev.ledger') : bad('the first line must be "package dev.ledger;"');
/@SpringBootApplication\b/.test(src) ? ok('@SpringBootApplication on the class') : bad('annotate the class with @SpringBootApplication');
/public\s+static\s+void\s+main\s*\(\s*String(\[\]\s+\w+|\s*\.\.\.\s*\w+|\s+\w+\[\])\s*\)/.test(src) ? ok('a public static void main(String[] args)') : bad('the class needs a public static void main(String[] args) method');
/SpringApplication\s*\.\s*run\s*\(\s*LedgerApplication\.class/.test(src) ? ok('main calls SpringApplication.run(LedgerApplication.class, args)') : bad('main must call SpringApplication.run(LedgerApplication.class, args)');
console.log(failures === 0 ? '\nChecked: one class, one annotation, one line in main.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
