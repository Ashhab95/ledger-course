/**
 * Which edition of the course app this is. The read-only edition is the static site built by scripts/export-static.mjs
 * (GitHub Pages): lessons, figures, quizzes and highlights work in the browser alone; everything that needs the helper
 * server on the reader's machine (checks, the answer key, the embedded IDE) is left out. The export script sets the flag
 * in index.html before the app boots.
 */
export const READ_ONLY: boolean = (globalThis as { LEDGER_READ_ONLY?: boolean }).LEDGER_READ_ONLY === true;
export const REPO_URL = 'https://github.com/Ashhab95/ledger-course';
