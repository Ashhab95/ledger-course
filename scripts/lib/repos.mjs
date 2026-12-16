// Where the two repositories live. ONE place, used by scripts/check.mjs and by the helper server / CLIs
// (course/server/src/config.ts), so `npm run check`, `npm run lesson` and `npm run compare` always mean the same folders.
//
//   LEDGER_PRACTICE_DIR   the learner repo   (default: <course root>/practice)
//   LEDGER_REFERENCE_DIR  the answer key     (default: <course root>/reference)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function practiceDir() {
  return process.env.LEDGER_PRACTICE_DIR ? path.resolve(process.env.LEDGER_PRACTICE_DIR) : path.join(ROOT, 'practice');
}

export function referenceDir() {
  return process.env.LEDGER_REFERENCE_DIR ? path.resolve(process.env.LEDGER_REFERENCE_DIR) : path.join(ROOT, 'reference');
}

/** True when the learner repo has been created (a git repository or, at least, an unpacked workspace). */
export function practiceExists() {
  const dir = practiceDir();
  return existsSync(path.join(dir, '.git')) || existsSync(path.join(dir, 'package.json'));
}

/** "practice" | "reference" | a path  →  absolute directory. */
export function resolveRepo(repo) {
  if (repo === 'practice') return practiceDir();
  if (repo === 'reference') return referenceDir();
  return path.resolve(repo);
}
