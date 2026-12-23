// Lesson 47 check: where each value of the effective POM comes from (help:effective-pom -Dverbose annotates every line).
import { execFileSync } from 'node:child_process';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const mvn = (...args) => execFileSync('./mvnw', ['-B', '-ntp', '-N', ...args], { cwd: apiDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
let out = '';
try { out = mvn('help:effective-pom', '-Dverbose'); } catch (e) { bad(`help:effective-pom failed: ${String(e.stdout ?? e.message).split('\n').filter((l) => /ERROR|FATAL/.test(l)).slice(0, 3).join(' | ')}`); }
const origin = (re) => (out.split('\n').find((l) => re.test(l)) ?? '').match(/<!--\s*([^,]+),/)?.[1]?.trim();
for (const [what, re, want] of [
  ['<java.version>', /<java\.version>21<\/java\.version>/, /^dev\.ledger-platform:ledger-parent:/],
  ['<maven.install.skip>', /<maven\.install\.skip>true<\/maven\.install\.skip>/, /^dev\.ledger-platform:ledger-parent:/],
  ['<openapi-generator.version>', /<openapi-generator\.version>/, /^dev\.ledger-platform:ledger-parent:/],
  ['<maven.compiler.release>', /<maven\.compiler\.release>/, /^org\.springframework\.boot:spring-boot-starter-parent:/],
  ['<springdoc.version>', /<springdoc\.version>/, /^dev\.ledger:ledger-api:/],
]) { const o = origin(re); o && want.test(o) ? ok(`${what} comes from ${o}`) : bad(`${what} should come from ${want.source.replace(/[\\^]/g, '')}… (found ${o ?? 'nothing'})`); }
/requireJavaVersion/.test(out) && /requireMavenVersion/.test(out) ? ok('both enforcer rules are in the effective POM (inherited execution)') : bad('the effective POM should contain the inherited enforcer rules requireJavaVersion and requireMavenVersion');
try {
  const chain = [mvn('-q', 'help:evaluate', '-Dexpression=project.parent.artifactId', '-DforceStdout'), mvn('-q', 'help:evaluate', '-Dexpression=project.parent.parent.artifactId', '-DforceStdout'), mvn('-q', 'help:evaluate', '-Dexpression=project.parent.parent.parent.artifactId', '-DforceStdout')].map((s) => s.trim());
  chain.join(' → ') === 'ledger-parent → spring-boot-starter-parent → spring-boot-dependencies' ? ok(`parent chain: ledger-api → ${chain.join(' → ')}`) : bad(`parent chain should be ledger-parent → spring-boot-starter-parent → spring-boot-dependencies (found ${chain.join(' → ')})`);
} catch (e) { bad('could not evaluate the parent chain'); }
console.log(failures === 0 ? '\nChecked: every inherited value names the POM it came from.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
