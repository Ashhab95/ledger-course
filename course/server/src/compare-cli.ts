/** `npm run compare -- NN` — the "check against the solution" comparison as text (same code path as the UI). */
import { PATHS } from './config.js';
import { compareLesson, formatCompare } from './compare.js';
import { lessonMeta } from './curriculum.js';
import { lessonFiles } from './lessons.js';
import { lessonProgress, readProgress } from './progress.js';
import { RepoError } from './repo.js';

const arg = process.argv.slice(2).find((a) => /^\d{1,2}$/.test(a));
const meta = arg ? lessonMeta(arg) : undefined;
if (!meta) {
  console.error('usage: npm run compare -- <NN>     (lesson number, e.g. 17)\n\nCompares practice/ with the answer key at lesson-NN-solution, file by file, without showing solution code.');
  process.exit(2);
}
try {
  const lc = lessonProgress(readProgress(), meta.id).lastCheck;
  const r = await compareLesson(meta.id, { reference: PATHS.reference, practice: PATHS.practice }, { listed: lessonFiles(meta.id), checks: lc ? { passed: lc.passed, total: lc.total } : undefined });
  console.log(formatCompare(r));
  process.exit(r.outcome === 'passes' || r.outcome === 'alternative' ? 0 : 1);
} catch (e) {
  console.error(e instanceof RepoError ? `${e.message}${e.detail ? `\n${e.detail}` : ''}` : e);
  process.exit(2);
}
