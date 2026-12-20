/** `npm run compare -- NN [--run-checks]` — the "check against the solution" comparison as text (same code path as the UI). */
import { PATHS } from './config.js';
import { compareLesson, formatCompare } from './compare.js';
import { lessonHasTask, lessonMeta, startBaseRef } from './curriculum.js';
import { lessonFiles, lessonForChecks } from './lessons.js';
import { lessonProgress, markPassed, readProgress, recordCheck } from './progress.js';
import { RepoError, movedOnTo } from './repo.js';
import { runChecks } from '../../../scripts/check.mjs';

const USAGE = `usage: npm run compare -- <NN> [--run-checks]

Compares practice/ with the answer key at lesson-NN-solution, file by file, without showing solution code.
A file that differs is "a valid alternative" only if the lesson's checks pass. By default this command uses the LAST
RECORDED check result (from Check my work in the course app, or from an earlier --run-checks); with --run-checks it
runs the lesson's checks on practice/ first and records the result.`;

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); process.exit(0); }
const arg = args.find((a) => /^\d{1,2}$/.test(a));
const meta = arg ? lessonMeta(arg) : undefined;
if (!meta) { console.error(USAGE); process.exit(2); }
if (!lessonHasTask(meta.id)) { console.log(`Lesson ${meta.id} is a reading lesson with no task: there is no solution to compare your work with.`); process.exit(0); }
try {
  const fresh = args.includes('--run-checks');
  if (fresh) {
    console.log(`Running lesson ${meta.id}'s checks on practice/ …`);
    const summary = await runChecks({ lesson: lessonForChecks(meta), repoDir: PATHS.practice, onEvent: (e: { type: string; status?: string; title?: string }) => { if (e.type === 'result') console.log(`  ${e.status === 'pass' ? '✔' : '✘'} ${e.title}`); } });
    if (summary.total > 0 && summary.failed === 0) markPassed(meta.id, summary.passed, summary.total); else recordCheck(meta.id, summary.passed, summary.total);
    console.log('');
  }
  const lc = lessonProgress(readProgress(), meta.id).lastCheck;
  const r = await compareLesson(meta.id, { reference: PATHS.reference, practice: PATHS.practice }, { listed: lessonFiles(meta.id), checks: lc ? { passed: lc.passed, total: lc.total } : undefined, movedOnTo: await movedOnTo(meta.id), startBase: startBaseRef(meta.id) });
  console.log(formatCompare(r, lc?.at, fresh));
  process.exit(r.outcome === 'passes' || r.outcome === 'alternative' ? 0 : 1);
} catch (e) {
  console.error(e instanceof RepoError ? `${e.message}${e.detail ? `\n${e.detail}` : ''}` : e);
  process.exit(2);
}
