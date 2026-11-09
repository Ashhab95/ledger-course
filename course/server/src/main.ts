/** Helper server entry point: `npx tsx course/server/src/main.ts` (normally started by scripts/start.mjs). */
import { mkdirSync } from 'node:fs';
import type { Server } from 'node:http';
import { HOST, IDE, PATHS, PORTS } from './config.js';
import { createApp } from './app.js';
import { startIde, stopIde } from './ide.js';
import { initMarkdown } from './markdown.js';
import { ensurePractice, practicePresent, referencePresent } from './repo.js';

async function main(): Promise<void> {
  mkdirSync(PATHS.state, { recursive: true });
  mkdirSync(PATHS.logs, { recursive: true });
  await initMarkdown();
  const app = createApp();
  const server: Server = await new Promise((resolve, reject) => {
    const s = app.listen(PORTS.server, HOST, () => resolve(s));
    s.on('error', reject);
  });
  console.log(`[course] helper server listening on http://${HOST}:${PORTS.server}`);

  // first-run practice creation (non-blocking; the UI polls /api/setup/status)
  if (!practicePresent()) {
    if (referencePresent()) {
      console.log('[course] practice/ missing — creating it from reference@lesson-01-start');
      void ensurePractice().then(() => { void startIde(PATHS.practice); });
    } else {
      console.log('[course] reference/ not present yet — lesson repo operations are disabled until it exists');
    }
  }

  if (!IDE.disabled) {
    void startIde(practicePresent() ? PATHS.practice : PATHS.root).then((st) => {
      if (st.ready) console.log(`[course] code-server ready on ${IDE.url} (folder: ${st.folder})`);
      else console.log(`[course] code-server not ready: ${st.lastError ?? 'unknown'}`);
    });
  }

  const shutdown = (signal: string) => {
    console.log(`\n[course] ${signal} — shutting down`);
    stopIde();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGHUP', () => shutdown('SIGHUP'));
  // parent (start.mjs) died → stdin closes when piped; exit cleanly
  if (process.env['LEDGER_PARENT_PIPE'] === '1') {
    process.stdin.resume();
    process.stdin.on('end', () => shutdown('parent-exit'));
    process.stdin.on('close', () => shutdown('parent-exit'));
  }
}

main().catch((e) => {
  console.error('[course] fatal:', e);
  process.exit(1);
});
