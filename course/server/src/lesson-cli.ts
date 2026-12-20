/**
 * `npm run lesson -- <command> <NN>` — the learner commands of the course app from a terminal. Thin wrappers over the
 * same functions the helper server calls (repo.ts, compare.ts, lessons.ts, progress.ts); the app does not need to run.
 */
import { PATHS } from './config.js';
import { applySolutionFile } from './compare.js';
import { lessonHasTask, lessonMeta, orderedLessons, startBaseRef } from './curriculum.js';
import { getHint } from './lessons.js';
import { markStarted, recordApplied, recordHint, recordReveal, setCurrent } from './progress.js';
import { lessonFiles } from './lessons.js';
import { RepoError, applySolution, ensurePractice, practicePresent, referencePresent, resetLesson, setupStatus, solutionDiff, startLesson } from './repo.js';

const HELP: Record<string, string> = {
  '': `usage: npm run lesson -- <command> <NN> [options]

Commands (NN = lesson number, e.g. 17):
  init                create your practice repository (what the course app does on its first start)
  start NN            bring lesson NN's check files into practice/ and tag lesson-NN-start (your work is kept)
  hint NN [1|2|3]     print a hint; without a level, the next one you have not seen
  diff NN             print the answer key's diff for lesson NN (lesson-NN-start..lesson-NN-solution)
  apply NN [file]     copy the solution into practice/ (the whole lesson, or one file)   needs --yes
  reset NN            discard your changes since lesson-NN-start                         needs --yes

Related: npm run check -- NN (run the checks on your code) · npm run compare -- NN (file-by-file verdicts).
Add --help after a command for details.`,
  init: `usage: npm run lesson -- init

Creates the practice repository (practice/, or the folder LEDGER_PRACTICE_DIR names) the way the course app does on its
first start: the lesson-01-start files from the answer key, a fresh git history with one commit tagged lesson-01-start,
then npm install. Does nothing when the repository already exists.`,
  start: `usage: npm run lesson -- start <NN>

Copies lesson NN's course-owned check files (tests) into practice/, merges other start files without overwriting your
work (a conflicting file of yours is kept as .orig), commits, and tags lesson-NN-start. Safe to run twice.
When the step changes package.json you are told to run npm install in practice/; add --install to have it run.`,
  hint: `usage: npm run lesson -- hint <NN> [1|2|3]

Prints one hint. Hints get more specific from 1 to 3. Without a level you get the next one you have not revealed yet.
The level is recorded in your progress, exactly as in the course app.`,
  diff: `usage: npm run lesson -- diff <NN>

Prints the unified diff between lesson-NN-start and lesson-NN-solution in the answer key (package-lock.json excluded).
This shows solution code: it marks the lesson as "solution revealed" in your progress.`,
  apply: `usage: npm run lesson -- apply <NN> [file] --yes

Without a file: copies every file the solution changes into practice/ (overwriting yours) and commits.
With a file (path inside practice/): overwrites just that file; nothing is committed.
Both mark the lesson as "solution revealed". Nothing happens without --yes.
When the step changes package.json you are told to run npm install in practice/; add --install to have it run.`,
  reset: `usage: npm run lesson -- reset <NN> --yes

Runs git reset --hard lesson-NN-start && git clean -fd in practice/: every change since you started the lesson is
discarded, untracked files included. Commits before the lesson start are untouched. Nothing happens without --yes.`,
};

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('-')));
const [cmd = '', id = '', extra] = argv.filter((a) => !a.startsWith('-'));
const wantsHelp = flags.has('--help') || flags.has('-h');

function fail(message: string, code = 2): never { console.error(message); process.exit(code); }

/**
 * A lesson step that changes package.json / package-lock.json leaves node_modules behind. The safe default is to SAY so
 * (an install needs the network and a minute); `--install` runs it right away.
 */
async function npmInstallIfNeeded(needed: boolean | undefined): Promise<void> {
  if (!needed) return;
  if (flags.has('--install')) {
    console.log(`package.json changed — running npm install in ${PATHS.practice} …`);
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: PATHS.practice, stdio: 'inherit' });
    console.log(r.status === 0 ? 'npm install finished.' : `npm install exited with ${r.status}: run it yourself in ${PATHS.practice}`);
  } else {
    console.log(`\npackage.json changed: the installed packages no longer match it.\nRun this before building, testing or checking:   (cd "${PATHS.practice}" && npm install)\n(or repeat the command with --install to have it run for you)`);
  }
}

if (!cmd || !(cmd in HELP)) { if (cmd) console.error(`Unknown command "${cmd}".\n`); console.log(HELP['']); process.exit(cmd || !wantsHelp ? (cmd ? 2 : wantsHelp ? 0 : 2) : 0); }
if (wantsHelp) { console.log(HELP[cmd]); process.exit(0); }
if (cmd === 'init') {
  if (practicePresent()) { console.log(`Your practice repository already exists at ${PATHS.practice}. Nothing to do.`); process.exit(0); }
  if (!referencePresent()) fail(`The answer key is not present at ${PATHS.reference}, so the practice repository cannot be created.`, 1);
  console.log(`Creating your practice repository at ${PATHS.practice} …`);
  let lastStep = '';
  const show = () => { const step = setupStatus().step; if (step && step !== lastStep) { lastStep = step; console.log(`  → ${step}`); } };
  const timer = setInterval(show, 500);
  await ensurePractice();
  clearInterval(timer); show();
  const st = setupStatus();
  if (st.state !== 'ready') fail(`Could not create the practice repository: ${st.error ?? st.state}`, 1);
  console.log(`Done. Next: npm run lesson -- start ${orderedLessons().find((l) => lessonHasTask(l.id))?.id ?? '01'}`);
  process.exit(0);
}
const meta = /^\d{1,2}$/.test(id) ? lessonMeta(id) : undefined;
if (!meta) fail(`${HELP[cmd]}\n\n${id ? `"${id}" is not a lesson number.` : 'Give the lesson number.'}`);
const nn = meta.id;
if (!lessonHasTask(nn)) {
  // a reading-only lesson ("the map"): no tags in the answer key, nothing to build
  if (cmd === 'hint') console.log(`Lesson ${nn} is a reading lesson: it has no task and no hints.`);
  else console.log(`Lesson ${nn} is a reading lesson with no task, so there is nothing to ${cmd}.\nRead it in the course app (npm start) and press "Mark as read"; the first lesson with a task is the next one.`);
  process.exit(0);
}
if (!practicePresent() && cmd !== 'hint' && cmd !== 'diff') {
  fail(`Your practice repository does not exist yet (${PATHS.practice}).\nCreate it first:  npm run lesson -- init\n(the course app does the same on its first start: npm start)`, 1);
}

try {
  switch (cmd) {
    case 'start': {
      const r = await startLesson(nn, startBaseRef(nn));
      markStarted(nn); setCurrent(nn);
      const n = r.added.length + r.patched.length + r.overwritten.length + (r.checkFiles?.length ?? 0);
      console.log(r.alreadyStarted ? `Lesson ${nn} was already started (tag lesson-${nn}-start exists in practice/).` : `Lesson ${nn} started: ${n} file${n === 1 ? '' : 's'} brought into practice/${r.overwritten.length ? `, ${r.overwritten.length} of yours replaced (your version kept as .orig)` : ''}${r.deleted.length ? `, ${r.deleted.length} removed` : ''}; tagged lesson-${nn}-start.`);
      for (const f of [...(r.checkFiles ?? []), ...r.added, ...r.patched]) console.log(`  + ${f}`);
      for (const f of r.overwritten) console.log(`  ~ ${f}  (replaced; yours is ${f}.orig)`);
      for (const f of r.deleted) console.log(`  - ${f}  (removed: this lesson's starting point no longer has it; it is still in git history)`);
      await npmInstallIfNeeded(r.needsInstall);
      break;
    }
    case 'hint': {
      const { lessonProgress, readProgress } = await import('./progress.js');
      const used = lessonProgress(readProgress(), nn).hintsUsed ?? 0;
      const level = extra ? Number(extra) : Math.min(3, used + 1);
      if (![1, 2, 3].includes(level)) fail(HELP['hint']);
      const h = getHint(meta, level);
      if (!h) fail(`Lesson ${nn} has no hint ${level}.`, 1);
      recordHint(nn, level);
      console.log(`Hint ${h.level} of ${h.total} — lesson ${nn}\n\n${h.text}\n${h.level < h.total ? `\nNext: npm run lesson -- hint ${nn} ${h.level + 1}` : ''}`);
      break;
    }
    case 'diff': {
      const raw = await solutionDiff(nn);
      recordReveal(nn);
      process.stdout.write(raw.endsWith('\n') ? raw : `${raw}\n`);
      break;
    }
    case 'apply': {
      if (!flags.has('--yes') && !flags.has('-y')) fail(`${HELP['apply']}\n\nNothing was changed (add --yes).`);
      if (extra) {
        const r = await applySolutionFile(nn, { reference: PATHS.reference, practice: PATHS.practice }, extra, { listed: lessonFiles(nn), startBase: startBaseRef(nn) });
        recordReveal(nn);
        console.log(r.action === 'deleted' ? `${r.path} removed from practice/, as in the solution.` : `${r.path} in practice/ now matches lesson-${nn}-solution (not committed).`);
        await npmInstallIfNeeded(r.needsInstall);
      } else {
        const r = await applySolution(nn);
        recordApplied(nn);
        console.log(`Solution of lesson ${nn} applied: ${r.files.length} file${r.files.length === 1 ? '' : 's'} written${r.deleted.length ? `, ${r.deleted.length} removed` : ''}; commit ${r.commit}.\nThe lesson is recorded as "solution applied" (done, not passed). Run: npm run check -- ${nn}  to see the checks pass on it.`);
        await npmInstallIfNeeded(r.needsInstall);
      }
      break;
    }
    case 'reset': {
      if (!flags.has('--yes') && !flags.has('-y')) fail(`${HELP['reset']}\n\nNothing was changed (add --yes).`);
      const r = await resetLesson(nn);
      console.log(`practice/ reset to lesson-${nn}-start (${r.head}); untracked files removed.`);
      break;
    }
  }
  process.exit(0);
} catch (e) {
  fail(e instanceof RepoError ? `${e.message}${e.detail ? `\n${e.detail}` : ''}` : String(e instanceof Error ? e.message : e), 1);
}
