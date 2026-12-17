/**
 * "Check my work against the solution" (CLAUDE.md "CHECK AGAINST THE SOLUTION").
 *   compareLesson()  — per-file verdicts between the learner's working tree and reference@lesson-NN-solution. No solution
 *                      code leaves this function.
 *   revealLesson()   — the same files with both versions and a readable diff (yours → solution).
 *   applySolutionFile() — copy ONE solution file into the learner's tree.
 * Every function takes the two repository directories explicitly so tests can run against throw-away fixtures.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { type DiffFile, parseUnifiedDiff } from './diff.js';
import { RepoError, changedFiles, git, isCheckFile, run, tagExists, tagSolution, tagStart } from './repo.js';

export interface Repos { reference: string; practice: string }
export type Verdict = 'matches' | 'differs' | 'missing' | 'extra' | 'should-not-exist';
export interface FileVerdict {
  path: string;
  verdict: Verdict;
  /** A more exact wording for this file than the verdict's general label (comment-only difference, deleted as in the solution). */
  detail?: string;
  /** How the answer key treats the file in this lesson: added / modified / deleted, or only listed in the lesson's `files`. */
  change: 'A' | 'M' | 'D' | 'listed' | 'yours';
}
export interface ChecksState { known: boolean; passed: number; total: number; allPass: boolean }
export interface CompareResult {
  lesson: string;
  files: FileVerdict[];
  counts: Record<Verdict, number>;
  checks: ChecksState;
  /** passes = checks pass and every file matches · alternative = checks pass, some files differ · not-yet = a check fails or files are missing · unknown = checks not run. */
  outcome: 'passes' | 'alternative' | 'not-yet' | 'unknown';
  summary: string;
  /** Human text for one verdict, given the check state (used by UI and CLI alike). */
  labels: Record<string, string>;
  /** Context a reader needs to interpret the verdicts (e.g. practice/ has moved on past this lesson). */
  note?: string;
}
export interface RevealFile extends FileVerdict { label: string; binary: boolean; yours?: string; solution?: string; diff?: DiffFile }
export interface RevealResult extends CompareResult { reveal: RevealFile[]; /** Subject of the answer key's solution commit. */ keyNote?: string }

const GENERATED = /(^|\/)(node_modules|target|dist|\.nx|\.angular|build|out-tsc|coverage)\/|(^|\/)package-lock\.json$|\.(class|jar|log)$|(^|\/)\.DS_Store$/;

/** Whitespace- and formatting-insensitive form: all whitespace removed (indentation, line breaks, alignment, blank lines). */
export function normalise(text: string): string {
  return text.replace(/\s+/g, '');
}

const C_LIKE = new Set(['.java', '.ts', '.mts', '.tsx', '.js', '.mjs', '.cjs', '.jsx', '.css', '.scss', '.kt', '.groovy', '.gradle', '.jsonc']);
const XML_LIKE = new Set(['.xml', '.html', '.htm', '.svg', '.md']);
const HASH_LIKE = new Set(['.yaml', '.yml', '.properties', '.sh', '.bash', '.zsh', '.toml', '.ini', '.conf', '.env', '.gitignore']);

/**
 * Remove comments so that a file typed from a listing "with the Javadoc omitted" can still match the solution.
 * String literals are kept intact (a URL's `//` or a `#` inside quotes is not a comment). Not a parser: good enough to
 * decide "these two files differ only in comments".
 */
export function stripComments(text: string, file: string): string {
  const ext = path.extname(file).toLowerCase() || path.basename(file).toLowerCase();
  if (C_LIKE.has(ext)) return text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str: string | undefined) => str ?? '');
  if (XML_LIKE.has(ext)) return text.replace(/<!--[\s\S]*?-->/g, '');
  if (ext === '.sql') return text.replace(/('(?:''|[^'])*')|\/\*[\s\S]*?\*\/|--[^\n]*/g, (m, str: string | undefined) => str ?? '');
  if (HASH_LIKE.has(ext)) return text.replace(/("(?:\\.|[^"\\\n])*"|'(?:[^'\n])*')|(^|[ \t])#[^\n]*/gm, (m, str: string | undefined, lead: string | undefined) => str ?? lead ?? '');
  return text;
}

/** "[ledger-app] pom.xml (new)" → "pom.xml" (same rule as course/tools/validate-content.mjs). */
export function normaliseFileEntry(s: string): string {
  let e = s.trim().replace(/^\[[^\]]*\]\s*/, '');
  const paren = e.indexOf(' (');
  if (paren > 0) e = e.slice(0, paren);
  return e.replace(/\s*\[[^\]]*\]\s*$/, '').replace(/^\.\//, '').replace(/^\/+/, '').trim();
}

function resolveListed(entries: string[], tree: string[]): string[] {
  const set = new Set(tree);
  const out: string[] = [];
  for (const raw of entries) {
    const e = normaliseFileEntry(String(raw));
    if (!e) continue;
    if (set.has(e)) { out.push(e); continue; }
    if (e.includes('*')) {
      const re = new RegExp(`(^|/)${e.split('**').map((part) => part.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}$`);
      out.push(...tree.filter((p) => re.test(p)));
      continue;
    }
    const suffix = tree.filter((p) => p.endsWith(`/${e}`));
    if (suffix.length === 1) out.push(suffix[0]);
  }
  return out;
}

async function ignoredByGit(repo: string, files: string[]): Promise<Set<string>> {
  if (!files.length || !existsSync(path.join(repo, '.git'))) return new Set();
  const r = await run('git', ['check-ignore', '--stdin'], repo, { input: files.join('\n') + '\n' });
  return new Set(r.stdout.split('\n').map((s) => s.trim()).filter(Boolean));
}

async function requireRepos(repos: Repos, nn: string): Promise<void> {
  if (!existsSync(path.join(repos.reference, '.git'))) throw new RepoError('reference-missing', 'The reference repository (answer key) is not present, so there is nothing to compare with.');
  if (!existsSync(repos.practice)) throw new RepoError('practice-missing', 'Your practice repository has not been created yet.');
  for (const t of [tagStart(nn), tagSolution(nn)]) {
    if (!(await tagExists(repos.reference, t))) throw new RepoError('tag-missing', `Tag ${t} does not exist in the answer key yet.`);
  }
}

async function showText(repo: string, ref: string, file: string): Promise<string | undefined> {
  const r = await git(['show', `${ref}:${file}`], repo, { allowFail: true });
  return r.code === 0 ? r.stdout : undefined;
}

const isBinary = (s: string | undefined) => !!s && s.includes('\u0000');

interface Internal { result: CompareResult; yours: Map<string, string | undefined>; solution: Map<string, string | undefined> }

export interface CompareOptions {
  listed?: string[];
  checks?: { passed: number; total: number };
  /** Later lesson already started in practice/ (course order), if any. */
  movedOnTo?: string;
  /** The ref the lesson's START delta is taken from (previous lesson's solution, or the empty tree for lesson 01). */
  startBase?: string;
}

/**
 * Which test/spec files does the COURSE deliver for this lesson (so the learner never writes them)? Those that the start
 * delta brings in. Without a known base, every check file already present at the start tag counts.
 */
async function courseOwned(nn: string, repos: Repos, startBase?: string): Promise<Set<string>> {
  if (startBase) {
    const r = await git(['diff', '--name-only', '--no-renames', startBase, tagStart(nn)], repos.reference, { allowFail: true });
    if (r.code === 0) return new Set(r.stdout.split('\n').map((s) => s.trim()).filter((p) => p && isCheckFile(p)));
  }
  const tree = (await git(['ls-tree', '-r', '--name-only', tagStart(nn)], repos.reference, { allowFail: true })).stdout.split('\n').map((s) => s.trim());
  return new Set(tree.filter((p) => p && isCheckFile(p)));
}

async function compareInternal(nn: string, repos: Repos, opts: CompareOptions = {}): Promise<Internal> {
  await requireRepos(repos, nn);
  const sol = tagSolution(nn);
  const tree = (await git(['ls-tree', '-r', '--name-only', sol], repos.reference)).stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  const delta = await changedFiles(repos.reference, tagStart(nn), sol);
  const change = new Map<string, FileVerdict['change']>();
  for (const f of delta) change.set(f.path, f.status);
  const listed = new Set(resolveListed(opts.listed ?? [], tree));
  for (const p of listed) if (!change.has(p)) change.set(p, 'listed');

  // Never generated or git-ignored files. A test/spec file is left out only when the COURSE delivers it for this lesson
  // (it arrives with the start delta) and the lesson does not list it among the files the learner works on: tests the
  // learner is told to write (lesson 22's specs, a test application.yaml, a check file "you finish yourself") ARE compared.
  const owned = await courseOwned(nn, repos, opts.startBase);
  const comparable = (p: string) => !GENERATED.test(p) && (!isCheckFile(p) || listed.has(p) || !owned.has(p));
  let paths = [...change.keys()].filter(comparable);
  const ignored = await ignoredByGit(repos.practice, paths);
  paths = paths.filter((p) => !ignored.has(p)).sort();

  const yours = new Map<string, string | undefined>();
  const solution = new Map<string, string | undefined>();
  const files: FileVerdict[] = [];
  for (const p of paths) {
    const abs = path.join(repos.practice, p);
    const mine = existsSync(abs) ? readFileSync(abs, 'utf8') : undefined;
    const theirs = change.get(p) === 'D' ? undefined : await showText(repos.reference, sol, p);
    yours.set(p, mine); solution.set(p, theirs);
    let verdict: Verdict;
    let detail: string | undefined;
    if (theirs === undefined) { verdict = mine === undefined ? 'matches' : 'should-not-exist'; if (mine === undefined) detail = 'deleted, as in the solution'; }
    else if (mine === undefined) verdict = 'missing';
    else if (normalise(mine) === normalise(theirs)) verdict = 'matches';
    else if (normalise(stripComments(mine, p)) === normalise(stripComments(theirs, p))) { verdict = 'matches'; detail = 'matches the solution apart from comments'; }
    else verdict = 'differs';
    files.push({ path: p, verdict, change: change.get(p)!, ...(detail ? { detail } : {}) });
  }

  // Files the learner added that the solution does not have ("extra"). Only meaningful while practice/ is still AT this
  // lesson: once a later lesson has started, the tree holds later lessons' files, so the comparison is restricted to the
  // lesson's own files (its `files` + its solution delta).
  if (!opts.movedOnTo && existsSync(path.join(repos.practice, '.git'))) {
    const known = new Set(paths);
    const mineChanged = new Set<string>();
    const st = await git(['status', '--porcelain', '--untracked-files=all', '--no-renames'], repos.practice, { allowFail: true });
    for (const line of st.stdout.split('\n')) { const f = line.slice(3).trim().replace(/^"|"$/g, ''); if (f && !line.startsWith(' D') && !line.startsWith('D ')) mineChanged.add(f); }
    if (await tagExists(repos.practice, tagStart(nn))) {
      const d = await git(['diff', '--name-only', '--diff-filter=AM', tagStart(nn), 'HEAD'], repos.practice, { allowFail: true });
      for (const f of d.stdout.split('\n').map((s) => s.trim()).filter(Boolean)) mineChanged.add(f);
    }
    const inSolution = new Set(tree);
    const extras = [...mineChanged].filter((f) => !known.has(f) && !change.has(f) && !inSolution.has(f) && !owned.has(f) && !isCheckFile(f) && !GENERATED.test(f) && existsSync(path.join(repos.practice, f))).sort();
    for (const f of extras) {
      files.push({ path: f, verdict: 'extra', change: 'yours' });
      yours.set(f, readFileSync(path.join(repos.practice, f), 'utf8'));
      solution.set(f, undefined);
    }
  }

  const counts: Record<Verdict, number> = { matches: 0, differs: 0, missing: 0, extra: 0, 'should-not-exist': 0 };
  for (const f of files) counts[f.verdict]++;
  const c = opts.checks;
  const checks: ChecksState = c && c.total > 0 ? { known: true, passed: c.passed, total: c.total, allPass: c.passed === c.total } : { known: false, passed: 0, total: 0, allPass: false };
  const off = counts.differs + counts.missing + counts['should-not-exist'];
  let outcome: CompareResult['outcome'];
  let summary: string;
  const comparableCount = files.length - counts.extra;
  if (comparableCount === 0) {
    // nothing to compare: never claim "every file matches"
    outcome = !checks.known ? 'unknown' : checks.allPass ? 'passes' : 'not-yet';
    const only = 'This lesson is judged by its checks only: its solution changes no file that can be compared with yours.';
    summary = !checks.known ? `${only} Run the checks.` : checks.allPass ? `Your work passes: all ${checks.total} checks pass. ${only}` : `Not yet: ${checks.total - checks.passed} of ${checks.total} checks fail. ${only}`;
  } else if (!checks.known) {
    outcome = 'unknown';
    summary = off === 0 ? 'Every file matches the solution. Run the checks to confirm.' : `${off} of ${files.length - counts.extra} files are not the same as the solution yet. Run the checks: a different file can still be right.`;
  } else if (checks.allPass && off === 0) {
    outcome = 'passes';
    summary = `Your work passes: all ${checks.total} checks pass and every file matches the solution.`;
  } else if (checks.allPass) {
    outcome = 'alternative';
    summary = `Your work passes: all ${checks.total} checks pass. ${counts.differs + counts['should-not-exist']} file(s) differ from the solution${counts.missing ? ` and ${counts.missing} are missing` : ''} — a valid alternative.`;
  } else {
    outcome = 'not-yet';
    const parts = [`${checks.total - checks.passed} of ${checks.total} checks fail`];
    if (counts.missing) parts.push(`${counts.missing} file(s) are missing`);
    if (counts.differs) parts.push(`${counts.differs} file(s) differ from the solution`);
    if (counts['should-not-exist']) parts.push(`${counts['should-not-exist']} file(s) should have been removed`);
    summary = `Not yet: ${parts.join(', ')}.`;
  }
  const labels: Record<string, string> = {
    matches: 'matches the solution',
    differs: !checks.known ? 'differs from the solution (checks not run yet)' : checks.allPass ? 'differs, but the checks pass (a valid alternative)' : 'differs, and a check fails',
    missing: 'missing',
    extra: 'extra file (yours; the solution does not have it)',
    'should-not-exist': 'still exists (the solution deletes it)',
  };
  const note = opts.movedOnTo ? `practice/ has moved on to lesson ${opts.movedOnTo}. Only lesson ${nn}'s own files are compared (the ones its solution adds or changes), and they are compared as they are TODAY: a difference may simply be a later lesson's change to the same file.` : undefined;
  return { result: { lesson: nn, files, counts, checks, outcome, summary, labels, ...(note ? { note } : {}) }, yours, solution };
}

export async function compareLesson(nn: string, repos: Repos, opts: CompareOptions = {}): Promise<CompareResult> {
  return (await compareInternal(nn, repos, opts)).result;
}

/** Unified diff "yours → solution" for one file, produced by git itself so it reads like every other diff in the course. */
async function diffOne(file: string, mine: string | undefined, theirs: string | undefined): Promise<DiffFile | undefined> {
  if (mine === theirs) return undefined;
  const dir = mkdtempSync(path.join(tmpdir(), 'ledger-compare-'));
  try {
    const put = (side: string, text: string | undefined) => {
      if (text === undefined) return '/dev/null';
      const p = path.join(dir, side, file);
      mkdirSync(path.dirname(p), { recursive: true });
      writeFileSync(p, text);
      return path.join(side, file);
    };
    const a = put('yours', mine), b = put('solution', theirs);
    const r = await run('git', ['diff', '--no-index', '--no-color', '--no-ext-diff', '-U3', '--', a, b], dir);
    const raw = r.stdout.replace(/([ab])\/(yours|solution)\//g, '$1/');
    return parseUnifiedDiff(raw)[0];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function revealLesson(nn: string, repos: Repos, opts: CompareOptions = {}): Promise<RevealResult> {
  const { result, yours, solution } = await compareInternal(nn, repos, opts);
  const reveal: RevealFile[] = [];
  for (const f of result.files) {
    const mine = yours.get(f.path), theirs = solution.get(f.path);
    const binary = isBinary(mine) || isBinary(theirs);
    reveal.push({ ...f, label: f.detail ?? result.labels[f.verdict], binary, yours: binary ? undefined : mine, solution: binary ? undefined : theirs, diff: binary || f.verdict === 'extra' ? undefined : await diffOne(f.path, mine, theirs) });
  }
  const keyNote = (await git(['log', '-1', '--format=%s', tagSolution(nn)], repos.reference, { allowFail: true })).stdout.trim() || undefined;
  return { ...result, reveal, keyNote };
}

/** Copy one solution file into the learner's tree (or delete it when the solution deletes it). Nothing is committed. */
export async function applySolutionFile(nn: string, repos: Repos, file: string, opts: CompareOptions = {}): Promise<{ lesson: string; path: string; action: 'written' | 'deleted'; needsInstall?: boolean }> {
  await requireRepos(repos, nn);
  const rel = path.normalize(file).replace(/\\/g, '/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new RepoError('bad-request', `"${file}" is not a path inside the practice repository.`);
  const delta = await changedFiles(repos.reference, tagStart(nn), tagSolution(nn));
  const entry = delta.find((f) => f.path === rel);
  const dest = path.join(repos.practice, rel);
  if (entry?.status === 'D') {
    if (existsSync(dest)) unlinkSync(dest);
    return { lesson: nn, path: rel, action: 'deleted' };
  }
  const r = await git(['show', `${tagSolution(nn)}:${rel}`], repos.reference, { allowFail: true });
  if (r.code !== 0) throw new RepoError('bad-request', `${rel} is not part of the lesson ${nn} solution.`);
  if (isCheckFile(rel)) {
    // same rule as the comparison: only tests the course delivers for this lesson (and the lesson does not list) are off limits
    const tree = (await git(['ls-tree', '-r', '--name-only', tagSolution(nn)], repos.reference)).stdout.split('\n').map((s) => s.trim()).filter(Boolean);
    const listed = new Set(resolveListed(opts.listed ?? [], tree));
    if (!listed.has(rel) && (await courseOwned(nn, repos, opts.startBase)).has(rel)) throw new RepoError('bad-request', `${rel} is a course-owned check file; it is refreshed when you start the lesson.`);
  }
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, r.stdout);
  return { lesson: nn, path: rel, action: 'written', needsInstall: /(^|\/)package(-lock)?\.json$/.test(rel) };
}

/** Plain-text report for `npm run compare -- NN`. */
export function formatCompare(r: CompareResult, checkedAt?: string, fresh = false): string {
  const icon: Record<Verdict, string> = { matches: '=', differs: '~', missing: '-', extra: '+', 'should-not-exist': 'x' };
  const lines = [`Lesson ${r.lesson} — your practice/ compared with the answer key at lesson-${r.lesson}-solution`, ''];
  lines.push(r.checks.known && fresh
    ? `Checks: ${r.checks.passed}/${r.checks.total} passed — run just now.`
    : r.checks.known
    ? `Checks: ${r.checks.passed}/${r.checks.total} passed — this is the LAST RECORDED run${checkedAt ? ` (${checkedAt.replace('T', ' ').slice(0, 16)} UTC)` : ''}, not a fresh one.\n        Re-run them now with: npm run compare -- ${r.lesson} --run-checks`
    : `Checks: no recorded run yet, so a file that differs cannot be judged. Run: npm run compare -- ${r.lesson} --run-checks`);
  lines.push('');
  const w = Math.max(...r.files.map((f) => f.path.length), 10);
  for (const f of r.files) lines.push(`  ${icon[f.verdict]} ${f.path.padEnd(w)}  ${f.detail ?? r.labels[f.verdict]}`);
  if (r.note) lines.push('', `Note: ${r.note}`);
  if (!r.files.length) lines.push('  (no file of this lesson can be compared: it is judged by its checks only)');
  lines.push('', r.summary, 'Solution code is not shown here. Reveal it in the course app (Check my work → Reveal solution).');
  return lines.join('\n');
}
