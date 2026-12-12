// Lesson 32 check: the cache key really contains the contract. Append a comment to ledger-api.yaml → the next
// `nx run ledger-api:validate` must MISS; restore the file → it must HIT again. The file is always restored.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const repoDir = process.argv[2];
const contract = path.join(repoDir, 'libs/api-contract/openapi/ledger-api.yaml');
const original = readFileSync(contract, 'utf8');
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => console.log(`  ✘ ${m}`);
const HIT = /read the output from the cache|\[local cache\]|existing outputs match the cache/i;
function validate() {
  const r = spawnSync('npx', ['nx', 'run', 'ledger-api:validate', '--output-style=static'], { cwd: repoDir, encoding: 'utf8', env: { ...process.env, NX_DAEMON: 'false', NO_COLOR: '1', FORCE_COLOR: '0' } });
  return { code: r.status, hit: HIT.test(r.stdout + r.stderr), out: r.stdout + r.stderr };
}
let restored = false;
const restore = () => { if (!restored) { writeFileSync(contract, original); restored = true; } };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { restore(); process.exit(130); });
process.on('exit', restore);

let failures = 0;
const warm = validate();
if (warm.code !== 0) { bad('nx run ledger-api:validate failed'); console.log(warm.out.split('\n').slice(-15).join('\n')); process.exit(1); }
const second = validate();
second.hit ? ok('unchanged workspace → cache hit') : (failures++, bad('a second run with nothing changed should be a cache hit — is "cache": true set on validate?'));
writeFileSync(contract, `${original}\n# cache probe ${Date.now()}\n`);
const changed = validate();
!changed.hit && changed.code === 0 ? ok('contract changed → cache MISS (Maven ran again)') : (failures++, bad('after editing libs/api-contract/openapi/ledger-api.yaml the task was still served from the cache — the contract is not among its inputs (implicitDependencies + "^production")'));
restore();
const back = validate();
back.hit ? ok('contract restored → the old hash is back → cache hit, nothing re-ran') : (failures++, bad('restoring the contract should produce the original hash and a cache hit'));
console.log(failures === 0 ? '\nChecked: the hash follows the contract across the Java/TypeScript border.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
