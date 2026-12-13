// Lesson 35 check: every project carries one type: and one scope: tag, and the root ESLint config turns those tags
// into rules (depConstraints) instead of the generated "anything may import anything".
// Global across lesson states: later lessons add projects (a Node service, e2e); they must be tagged too — any
// type:/scope: value is accepted as long as a constraint exists for it.
import { existsSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };

// 1. Tags, as Nx resolved them (project graph nodes).
let nodes = {};
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-graph-'));
try {
  const file = path.join(tmp, 'graph.json');
  execFileSync('npx', ['nx', 'graph', `--file=${file}`], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } });
  nodes = JSON.parse(readFileSync(file, 'utf8')).graph.nodes;
} catch (e) { bad(`nx graph --file failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); } finally { rmSync(tmp, { recursive: true, force: true }); }
const tagsOf = (name) => nodes[name]?.data?.tags ?? [];
const usedTypes = new Set(); const usedScopes = new Set();
for (const name of Object.keys(nodes).sort()) {
  const tags = tagsOf(name);
  // Lesson 36: @nx/maven infers a project per pom.xml and tags it "maven:<groupId>" / "maven:<packaging>". Such a project
  // has no project.json to put tags in and no TypeScript for ESLint to check, so it is reported, not graded.
  // (ledger-api has BOTH a pom.xml and a project.json — it is graded like every hand-declared project.)
  if (tags.some((t) => t.startsWith('maven:')) && !existsSync(path.join(repoDir, nodes[name].data.root, 'project.json'))) { console.log(`  ℹ ${name}: inferred by @nx/maven (${tags.join(', ')}) — no project.json, not graded`); continue; }
  const types = tags.filter((t) => t.startsWith('type:')); const scopes = tags.filter((t) => t.startsWith('scope:'));
  types.forEach((t) => usedTypes.add(t)); scopes.forEach((t) => usedScopes.add(t));
  types.length === 1 && scopes.length === 1 ? ok(`${name}: ${tags.join(', ')}`) : bad(`${name} needs exactly one type:* and one scope:* tag in its project.json (has ${JSON.stringify(tags)})`);
}
const EXPECT = { 'ledger-web': ['type:app', 'scope:web'], 'web-ui': ['type:ui', 'scope:web'], 'web-data-access': ['type:data-access', 'scope:web'], 'web-feature-accounts': ['type:feature', 'scope:web'], 'web-feature-auth': ['type:feature', 'scope:web'], 'api-client': ['type:client'], 'api-contract': ['type:contract', 'scope:shared'], 'ledger-api': ['type:api', 'scope:api'] };
for (const [name, want] of Object.entries(EXPECT)) want.every((t) => tagsOf(name).includes(t)) ? ok(`${name} is ${want.join(' + ')}`) : bad(`${name} should be tagged ${want.join(', ')}`);

// 2. The rule, as ESLint will load it.
let options = null;
try {
  const config = (await import(pathToFileURL(path.join(repoDir, 'eslint.config.mjs')).href)).default;
  for (const block of config) { const rule = block?.rules?.['@nx/enforce-module-boundaries']; if (Array.isArray(rule)) { options = rule[1] ?? {}; (rule[0] === 'error' || rule[0] === 2) ? ok('@nx/enforce-module-boundaries is an error') : bad('@nx/enforce-module-boundaries must be "error", not a warning'); } }
} catch (e) { bad(`eslint.config.mjs could not be loaded: ${e.message.split('\n')[0]}`); }
if (!options) bad('eslint.config.mjs: the @nx/enforce-module-boundaries rule is missing');
else {
  const cs = options.depConstraints ?? [];
  cs.length >= 5 ? ok(`${cs.length} depConstraints`) : bad(`write at least 5 depConstraints (found ${cs.length})`);
  !cs.some((c) => c.sourceTag === '*' && (c.onlyDependOnLibsWithTags ?? []).includes('*')) ? ok('the generated catch-all { sourceTag: "*", onlyDependOnLibsWithTags: ["*"] } is gone') : bad('remove the catch-all constraint { sourceTag: "*", onlyDependOnLibsWithTags: ["*"] } — it allows every import');
  !cs.some((c) => (c.onlyDependOnLibsWithTags ?? []).includes('*')) ? ok('no constraint allows "*"') : bad('do not allow "*" in onlyDependOnLibsWithTags — list the tags');
  const by = (tag) => cs.filter((c) => c.sourceTag === tag || (c.allSourceTags ?? []).includes(tag));
  for (const tag of [...usedTypes, ...usedScopes].sort()) by(tag).length > 0 ? ok(`constraint for ${tag}`) : bad(`no depConstraint has sourceTag "${tag}" — a tag without a rule constrains nothing`);
  const allowed = (tag) => new Set(by(tag).flatMap((c) => c.onlyDependOnLibsWithTags ?? ['<unrestricted>']));
  const ui = allowed('type:ui');
  ui.size === 1 && ui.has('type:ui') ? ok('type:ui may depend on type:ui only') : bad(`type:ui should only depend on type:ui (allows ${[...ui].join(', ') || 'nothing'})`);
  const da = allowed('type:data-access');
  da.has('type:client') && !da.has('type:ui') && !da.has('type:feature') && !da.has('type:app') ? ok('type:data-access may reach type:client, never ui/feature/app') : bad('type:data-access should depend on type:data-access and type:client only');
  const feature = allowed('type:feature');
  ['type:ui', 'type:data-access'].every((t) => feature.has(t)) && !feature.has('type:feature') && !feature.has('type:app') ? ok('type:feature may use ui and data-access, never another feature or the app') : bad('type:feature should depend on type:ui, type:data-access (and type:client) — not on type:feature or type:app');
  const app = allowed('type:app');
  app.has('type:feature') && !app.has('type:app') && !app.has('type:api') ? ok('type:app may mount features, never another app or the API project') : bad('type:app should list type:feature (plus ui/data-access/client) and must not allow type:app or type:api');
  const web = allowed('scope:web'); const api = allowed('scope:api');
  !web.has('scope:api') && !api.has('scope:web') && web.has('scope:shared') && api.has('scope:shared') ? ok('scope:web and scope:api never import each other; both may use scope:shared') : bad('scope:web → [scope:web, scope:shared] and scope:api → [scope:api, scope:shared]');
}
console.log(failures === 0 ? '\nChecked: tags on every project, and rules for every tag.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
