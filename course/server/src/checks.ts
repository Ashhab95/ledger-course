/** "Check my work": runs a lesson's checks.json through scripts/check.mjs and streams events over SSE. */
import type { Request, Response } from 'express';
import { existsSync } from 'node:fs';
import { PATHS, SAMPLE_ID } from './config.js';
import { type LessonMeta } from './curriculum.js';
import { lessonForChecks } from './lessons.js';
import { markPassed, recordCheck } from './progress.js';
import { practicePresent } from './repo.js';
import { runChecks } from '../../../scripts/check.mjs';

export interface CheckEvent {
  type: 'start' | 'result' | 'done' | 'error' | 'note';
  [k: string]: unknown;
}

const running = new Map<string, Promise<void>>();

export function sseHeaders(res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
}

export function sendEvent(res: Response, ev: CheckEvent): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`);
}

/** Where checks run: practice/ normally; for the development sample without a practice repo, the project root. */
export function checkRepoDir(meta: LessonMeta): string | undefined {
  if (practicePresent()) return PATHS.practice;
  if (meta.id === SAMPLE_ID) return PATHS.root;
  return undefined;
}

export async function streamChecks(req: Request, res: Response, meta: LessonMeta): Promise<void> {
  sseHeaders(res);
  const lesson = lessonForChecks(meta);
  if (!existsSync(`${meta.dir}/checks.json`) || lesson.checks.length === 0) {
    sendEvent(res, { type: 'error', message: `Lesson ${meta.id} has no checks yet.` });
    sendEvent(res, { type: 'done', lesson: meta.id, passed: 0, failed: 0, total: 0, results: [] });
    res.end();
    return;
  }
  const repoDir = checkRepoDir(meta);
  if (!repoDir) {
    sendEvent(res, { type: 'error', message: 'Your practice repository is not ready yet, so checks cannot run. Prepare it from the dashboard first.' });
    sendEvent(res, { type: 'done', lesson: meta.id, passed: 0, failed: lesson.checks.length, total: lesson.checks.length, results: [] });
    res.end();
    return;
  }
  if (running.has(meta.id)) {
    sendEvent(res, { type: 'error', message: 'Checks for this lesson are already running.' });
    res.end();
    return;
  }
  const only = typeof req.query['only'] === 'string' ? (req.query['only'] as string) : undefined;
  sendEvent(res, { type: 'note', repoDir, total: only ? 1 : lesson.checks.length, checks: lesson.checks.map((c) => ({ id: c.id, title: c.title })) });
  const keepAlive = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n'); }, 15000);
  const job = (async () => {
    try {
      const summary = await runChecks({ lesson, repoDir, only, onEvent: (e: CheckEvent) => sendEvent(res, e) });
      if (summary.total > 0 && summary.failed === 0 && !only) markPassed(meta.id, summary.passed, summary.total);
      else recordCheck(meta.id, summary.passed, summary.total);
    } catch (e) {
      sendEvent(res, { type: 'error', message: e instanceof Error ? e.message : String(e) });
      sendEvent(res, { type: 'done', lesson: meta.id, passed: 0, failed: 0, total: 0, results: [] });
    } finally {
      clearInterval(keepAlive);
      running.delete(meta.id);
      res.end();
    }
  })();
  running.set(meta.id, job);
  await job;
}
