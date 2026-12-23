// Lesson 38 check: the rules bite. Drop a file into libs/web/ui that imports the generated client, lint web-ui and
// demand a module-boundary error; then a file into web-data-access that imports ui. Probe files are always removed.
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const repoDir = process.argv[2];
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => console.log(`  ✘ ${m}`);
const PROBES = [
  { project: 'web-ui', file: 'libs/web/ui/src/lib/zz-boundary-probe.ts', source: "import { Account } from '@ledger/api-client';\nexport type Probe = Account;\n", what: 'ui importing the generated client (@ledger/api-client)' },
  { project: 'web-data-access', file: 'libs/web/data-access/src/lib/zz-boundary-probe.ts', source: "import { MoneyPipe } from '@ledger/web/ui';\nexport const probe = MoneyPipe;\n", what: 'data-access importing ui (@ledger/web/ui)' },
];
const created = [];
const cleanup = () => { for (const f of created.splice(0)) rmSync(f, { force: true }); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { cleanup(); process.exit(130); });
process.on('exit', cleanup);
const lint = (project) => { const r = spawnSync('npx', ['nx', 'lint', project, '--skip-nx-cache', '--output-style=static'], { cwd: repoDir, encoding: 'utf8', env: { ...process.env, NX_DAEMON: 'false', NO_COLOR: '1', FORCE_COLOR: '0' } }); return { code: r.status, out: (r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, '') }; };

let failures = 0;
for (const probe of PROBES) {
  const abs = path.join(repoDir, probe.file);
  if (!existsSync(path.dirname(abs))) { failures++; bad(`${path.dirname(probe.file)} does not exist`); continue; }
  const clean = lint(probe.project);
  if (clean.code !== 0) { failures++; bad(`nx lint ${probe.project} must pass before the probe (fix the existing violations first)`); console.log(clean.out.split('\n').filter((l) => /error/.test(l)).slice(0, 8).join('\n')); continue; }
  writeFileSync(abs, probe.source); created.push(abs);
  const r = lint(probe.project);
  cleanup();
  const line = r.out.split('\n').find((l) => /@nx\/enforce-module-boundaries/.test(l) && /can only depend on libs tagged with/.test(l));
  if (r.code !== 0 && line) ok(`${probe.what} is rejected: ${line.trim().replace(/\s+/g, ' ')}`);
  else { failures++; bad(`${probe.what} was NOT rejected by @nx/enforce-module-boundaries — check the tags of ${probe.project} and its depConstraint`); }
}
console.log(failures === 0 ? '\nChecked: a forbidden import fails lint with the tag rule that forbids it.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
