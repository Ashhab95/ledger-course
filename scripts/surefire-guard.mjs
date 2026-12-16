#!/usr/bin/env node
// Guard for reactor-wide tag-filtered test runs (`./mvnw test -Dgroups=lesson-NN`).
//   node scripts/surefire-guard.mjs <reactorDir>
// Surefire fails the WHOLE build with "groups/excludedGroups require TestNG, JUnit48+ or JUnit 5 … on project test
// classpath" when it runs in a module that has no JUnit dependency — and it does run there as soon as the module has a
// target/test-classes folder, which IDEs (the embedded one included) create on their own. A module without tests must
// therefore switch Surefire off in its own POM (lesson 24 does this for ledger-contract). This guard turns the cryptic
// Maven error into an instruction; it changes nothing and deletes nothing.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const parentPom = path.join(root, 'pom.xml');
if (!existsSync(parentPom)) process.exit(0);
const modules = [...strip(readFileSync(parentPom, 'utf8')).matchAll(/<module>\s*([^<\s]+)\s*<\/module>/g)].map((m) => m[1]);
const problems = [];
for (const module of modules) {
  const file = path.join(root, module, 'pom.xml');
  if (!existsSync(file)) continue;
  const pom = strip(readFileSync(file, 'utf8'));
  const hasJUnit = /<artifactId>(spring-boot-starter-test|junit-jupiter[\w-]*|junit)<\/artifactId>/.test(pom);
  const surefire = pom.match(/<plugin>(?:(?!<\/plugin>)[\s\S])*<artifactId>maven-surefire-plugin<\/artifactId>[\s\S]*?<\/plugin>/)?.[0] ?? '';
  const skipsTests = /<skipTests>\s*true\s*<\/skipTests>/.test(surefire) || /<maven\.test\.skip>\s*true\s*<\/maven\.test\.skip>/.test(pom);
  if (!hasJUnit && !skipsTests) problems.push(module);
}
if (problems.length === 0) process.exit(0);
for (const module of problems) {
  console.log(`  ✘ ${module}/pom.xml has no test dependency and does not switch Surefire off. As soon as ${module}/target/test-classes exists
    (your IDE creates it), this check's "./mvnw test -Dgroups=…" fails in ${module} with
    "groups/excludedGroups require TestNG, JUnit48+ or JUnit 5 … on project test classpath".
    Add this to <build><plugins> in ${module}/pom.xml (lesson 24, Common trap "No test classes is not the same as no tests to run"):

      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-surefire-plugin</artifactId>
        <configuration>
          <skipTests>true</skipTests>
        </configuration>
      </plugin>
`);
}
process.exit(1);
