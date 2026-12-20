/** Express 5 app: JSON API (ARCHITECTURE.md §2.2), SSE check streams, dev diagram page, static course UI. */
import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { IDE, PATHS, PORTS, SAMPLE_ID } from './config.js';
import { streamChecks } from './checks.js';
import { type LessonMeta, curriculum, lessonAvailable, firstLessonId, lessonHasTask, lessonMeta, normalizeId, orderedLessons, readJson, startBaseRef } from './curriculum.js';
import { ensureMap } from './map.js';
import { parsePrintOptions, printBookHtml, printInputs, printLessonHtml } from './print.js';
import { devDiagramsHtml } from './dev-diagrams.js';
import { parseUnifiedDiff } from './diff.js';
import { applySolutionFile, compareLesson, revealLesson } from './compare.js';
import { clearHighlights, highlightSummary, readHighlights, writeHighlights } from './highlights.js';
import { ideStatus, openInIde, openFileUrl, resolvePracticePath, setIdeFontSize, setIdeTheme, startIde } from './ide.js';
import { DEFAULT_SETTINGS, SETTING_RANGES, readSettings, resetSettings, writeSettings } from './settings.js';
import { getHint, getLesson, gradeQuiz, hasChecks, lessonFiles } from './lessons.js';
import { markRead, lessonDone, lessonProgress, markStarted, readProgress, recordApplied, recordHint, recordQuiz, recordReveal, setCurrent } from './progress.js';
import { RepoError, applySolution, ensurePractice, movedOnTo, practicePresent, referencePresent, resetLesson, setupStatus, solutionDiff, startLesson, tagExists, tagStart } from './repo.js';
import type { BoxesSpec, NodeState } from '../../diagrams/src/index.js';

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req, res, next)).catch(next);

/** A reading-only lesson has no answer key: nothing to start, compare, reveal, apply or reset. */
export const NO_TASK = (id: string) => `Lesson ${id} is a reading lesson with no task: there is nothing to start, check against the solution, reveal or reset. Read it, then mark it as read.`;
function refuseNoTask(meta: LessonMeta, res: Response): boolean {
  if (lessonHasTask(meta.id)) return false;
  res.status(409).json({ error: 'no-task', message: NO_TASK(meta.id) });
  return true;
}

function requireLesson(req: Request, res: Response) {
  const meta = lessonMeta(String(req.params['id']));
  if (!meta) { res.status(404).json({ error: 'unknown-lesson', message: `Unknown lesson "${req.params['id']}"` }); return undefined; }
  return meta;
}

/** Status of each Ledger-map node from progress: built (all lessons passed) / active (some progress) / muted. */
export function ledgerMapWithState(): BoxesSpec {
  // the same shared map the lessons draw from (its "architecture" view)
  const view = ensureMap()?.views['architecture'];
  const map: BoxesSpec = { type: 'boxes', figure: '0.1', caption: view?.caption ?? '', look: view?.look ?? 'Look at the map.', width: view?.width, height: view?.height, legend: view?.legend, groups: view?.groups, edges: view?.edges, notes: view?.notes, nodes: view?.nodes ?? [] };
  const progress = readProgress();
  const current = progress.currentLesson;
  const currentPassed = lessonProgress(progress, current).status === 'passed';
  let currentAssigned = false; // at most ONE accent per figure
  map.nodes = map.nodes.map((n) => {
    const lessons = n.lessons ?? [];
    const statuses = lessons.map((id) => lessonProgress(progress, id).status);
    let state: NodeState = 'muted';
    // a part is built once every lesson that builds it is done: passed, or brought in with Apply solution
    if (lessons.length && lessons.every((id) => lessonDone(lessonProgress(progress, id)))) state = 'built';
    else if (statuses.some((s) => s !== 'not-started')) state = 'active';
    if (!currentAssigned && !currentPassed && state !== 'built' && lessons.includes(current)) {
      state = 'current';
      currentAssigned = true;
    }
    return { ...n, state };
  });
  return map;
}

export function progressSummary() {
  const cur = curriculum();
  const progress = readProgress();
  const all = orderedLessons();
  const byId = (id: string) => lessonProgress(progress, id);
  const phases = cur.phases.map((p) => {
    const lessons = p.lessons.map((id) => {
      const meta = all.find((l) => l.id === id);
      const lp = byId(id);
      return { id, title: cur.lessons[id]?.title ?? id, slug: cur.lessons[id]?.slug ?? id, status: lp.status, hasTask: lessonHasTask(id), read: !!lp.readAt, revealed: !!lp.revealedAt, applied: !!lp.appliedAt && lp.status !== 'passed', available: meta ? lessonAvailable(meta) : false, quiz: lp.quiz ? { score: lp.quiz.score, total: lp.quiz.total } : undefined };
    });
    const passed = lessons.filter((l) => l.status === 'passed').length;
    const appliedHere = lessons.filter((l) => l.applied).length;
    return { id: p.id, slug: p.slug, title: p.title, lessons, passed, applied: appliedHere, total: lessons.length, percent: lessons.length ? Math.round((passed / lessons.length) * 100) : 0, percentDone: lessons.length ? Math.round(((passed + appliedHere) / lessons.length) * 100) : 0 };
  });
  const total = all.length;
  const passed = all.filter((l) => byId(l.id).status === 'passed').length;
  // "solution applied" lessons are done but not passed: counted on their own, never as passed and never as in progress
  const applied = all.filter((l) => byId(l.id).status !== 'passed' && !!byId(l.id).appliedAt).length;
  const started = all.filter((l) => byId(l.id).status === 'started' && !byId(l.id).appliedAt).length;
  // a reading-only lesson that was read is passed, but there was nothing to solve
  const unaided = all.filter((l) => byId(l.id).status === 'passed' && !byId(l.id).revealedAt && !byId(l.id).readAt).length;
  // "Continue" = current lesson if not passed, else the first lesson that is not passed
  // "Continue" = the lesson being worked on if it is not done, else the first lesson that is neither passed nor applied
  const current = progress.currentLesson && !lessonDone(byId(progress.currentLesson)) ? progress.currentLesson : all.find((l) => !lessonDone(byId(l.id)))?.id ?? all.at(-1)?.id ?? firstLessonId();
  const currentMeta = all.find((l) => l.id === current);
  return {
    title: cur.title,
    total,
    passed,
    applied,
    started,
    unaided,
    revealed: all.filter((l) => !!byId(l.id).revealedAt).length,
    percent: total ? Math.round((passed / total) * 100) : 0,
    /** Passed or solution applied: how far the app has been built, whoever wrote the code. */
    percentDone: total ? Math.round(((passed + applied) / total) * 100) : 0,
    currentLesson: current,
    currentTitle: currentMeta?.title ?? '',
    firstRunDone: !!progress.firstRunDone,
    phases,
    map: ledgerMapWithState(),
    updatedAt: progress.updatedAt,
  };
}

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  // ---------------------------------------------------------------- curriculum + progress
  app.get('/api/curriculum', wrap((_req, res) => {
    const cur = curriculum();
    const progress = readProgress();
    const phases = cur.phases.map((p) => ({
      ...p,
      lessons: p.lessons.map((id) => {
        const meta = lessonMeta(id);
        const lp = lessonProgress(progress, id);
        return { id, title: cur.lessons[id]?.title ?? id, slug: cur.lessons[id]?.slug ?? id, status: lp.status, revealed: !!lp.revealedAt, applied: !!lp.appliedAt && lp.status !== 'passed', available: meta ? lessonAvailable(meta) : false, hasChecks: meta ? hasChecks(meta) : false };
      }),
    }));
    res.json({ title: cur.title, phases, currentLesson: progress.currentLesson, firstRunDone: !!progress.firstRunDone, sample: lessonAvailable(lessonMeta(SAMPLE_ID)!) });
  }));

  app.get('/api/progress', wrap((_req, res) => res.json(progressSummary())));

  app.get('/api/map', wrap((_req, res) => res.json(ledgerMapWithState())));

  app.get('/api/setup/status', wrap((_req, res) => res.json(setupStatus())));
  app.post('/api/setup/prepare', wrap(async (_req, res) => {
    void ensurePractice();
    await new Promise((r) => setTimeout(r, 50));
    res.json(setupStatus());
  }));

  app.get('/api/repo/status', wrap(async (_req, res) => {
    const ref = referencePresent();
    const prac = practicePresent();
    res.json({ referencePresent: ref, practicePresent: prac, practicePath: PATHS.practice, referencePath: PATHS.reference });
  }));

  // ---------------------------------------------------------------- lessons
  app.get('/api/lessons/:id', wrap((req, res) => {
    const lesson = getLesson(String(req.params['id']));
    if (!lesson) return res.status(404).json({ error: 'unknown-lesson', message: `Unknown lesson "${req.params['id']}"` });
    if (lesson.id !== SAMPLE_ID && req.query['track'] !== '0') setCurrent(lesson.id);
    const practiceStarted = practicePresent();
    res.json({ ...lesson, practicePresent: practiceStarted, referencePresent: referencePresent() });
  }));

  app.post('/api/lessons/:id/start', wrap(async (req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (refuseNoTask(meta, res)) return;
    if (meta.id === SAMPLE_ID) {
      markStarted(meta.id);
      return res.json({ lesson: meta.id, base: 'sample', added: [], patched: [], overwritten: [], checkFiles: [], deleted: [], alreadyStarted: true, sample: true });
    }
    const r = await startLesson(meta.id, startBaseRef(meta.id));
    markStarted(meta.id);
    setCurrent(meta.id);
    res.json(r);
  }));

  // a reading-only lesson is done when it has been read
  app.post('/api/lessons/:id/read', wrap((req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (lessonHasTask(meta.id)) return res.status(409).json({ error: 'has-task', message: `Lesson ${meta.id} has a task: it is done when its checks pass, not when it is marked as read.` });
    markRead(meta.id);
    res.json({ lesson: meta.id, read: true });
  }));

  app.get('/api/lessons/:id/check', wrap(async (req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    await streamChecks(req, res, meta);
  }));

  app.get('/api/lessons/:id/hints/:level', wrap((req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    const level = Math.max(1, Math.min(3, Number(req.params['level']) || 1));
    const hint = getHint(meta, level);
    if (!hint) return res.status(404).json({ error: 'no-hint', message: `No hint ${level} for lesson ${meta.id}` });
    recordHint(meta.id, level);
    res.json(hint);
  }));

  app.get('/api/lessons/:id/diff', wrap(async (req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (refuseNoTask(meta, res)) return;
    if (meta.id === SAMPLE_ID) {
      const raw = readFileSync(path.join(PATHS.sample, 'sample.diff'), 'utf8');
      return res.json({ lesson: meta.id, raw, files: parseUnifiedDiff(raw), sample: true });
    }
    const raw = await solutionDiff(meta.id);
    res.json({ lesson: meta.id, raw, files: parseUnifiedDiff(raw), from: tagStart(meta.id), to: `lesson-${meta.id}-solution` });
  }));

  app.post('/api/lessons/:id/solution/apply', wrap(async (req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (refuseNoTask(meta, res)) return;
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'confirm-required', message: 'Pass { "confirm": true } to overwrite your files with the solution.' });
    if (meta.id === SAMPLE_ID) return res.json({ lesson: meta.id, files: [], deleted: [], sample: true });
    const applied = await applySolution(meta.id);
    recordApplied(meta.id);
    res.json(applied);
  }));

  // ---------------------------------------------------------------- check against the solution
  const repos = () => ({ reference: PATHS.reference, practice: PATHS.practice });
  const compareOpts = async (id: string) => {
    const lc = lessonProgress(readProgress(), id).lastCheck;
    return { listed: lessonFiles(id), checks: lc ? { passed: lc.passed, total: lc.total } : undefined, movedOnTo: await movedOnTo(id), startBase: startBaseRef(id) };
  };
  app.get('/api/lessons/:id/compare', wrap(async (req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (refuseNoTask(meta, res)) return;
    if (meta.id === SAMPLE_ID) return res.status(409).json({ error: 'sample', message: 'The development sample has no answer key to compare with.' });
    const r = await compareLesson(meta.id, repos(), await compareOpts(meta.id));
    res.json({ ...r, revealed: !!lessonProgress(readProgress(), meta.id).revealedAt });
  }));
  app.post('/api/lessons/:id/reveal', wrap(async (req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (refuseNoTask(meta, res)) return;
    if (meta.id === SAMPLE_ID) return res.status(409).json({ error: 'sample', message: 'The development sample has no answer key to reveal.' });
    const already = !!lessonProgress(readProgress(), meta.id).revealedAt;
    if (!already && req.body?.confirm !== true) return res.status(400).json({ error: 'confirm-required', message: 'Pass { "confirm": true } to reveal the solution; the lesson will no longer count as solved unaided.' });
    const r = await revealLesson(meta.id, repos(), await compareOpts(meta.id));
    recordReveal(meta.id);
    res.json({ ...r, revealed: true });
  }));
  app.post('/api/lessons/:id/solution/apply-file', wrap(async (req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (refuseNoTask(meta, res)) return;
    if (req.body?.confirm !== true || typeof req.body?.path !== 'string') return res.status(400).json({ error: 'confirm-required', message: 'Pass { "confirm": true, "path": "<file>" } to overwrite that file with the solution.' });
    if (meta.id === SAMPLE_ID) return res.status(409).json({ error: 'sample', message: 'The development sample has no answer key.' });
    const r = await applySolutionFile(meta.id, repos(), req.body.path as string, await compareOpts(meta.id));
    recordReveal(meta.id);
    res.json(r);
  }));

  app.post('/api/lessons/:id/reset', wrap(async (req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (refuseNoTask(meta, res)) return;
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'confirm-required', message: 'Pass { "confirm": true } to discard your changes since the lesson start.' });
    if (meta.id === SAMPLE_ID) return res.json({ lesson: meta.id, head: 'sample', sample: true });
    res.json(await resetLesson(meta.id));
  }));

  app.post('/api/quiz/:id', wrap((req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    const answers = (req.body?.answers ?? {}) as Record<string, number>;
    const graded = gradeQuiz(meta, answers);
    recordQuiz(meta.id, { score: graded.score, total: graded.total, answers, at: new Date().toISOString() });
    res.json(graded);
  }));

  // ---------------------------------------------------------------- highlights and notes
  app.get('/api/highlights', wrap((_req, res) => res.json({ lessons: highlightSummary() })));
  app.get('/api/lessons/:id/highlights', wrap((req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    res.json({ lesson: meta.id, highlights: readHighlights(meta.id) });
  }));
  app.put('/api/lessons/:id/highlights', wrap((req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (!Array.isArray(req.body?.highlights)) return res.status(400).json({ error: 'bad-request', message: 'Send { "highlights": [...] }.' });
    res.json({ lesson: meta.id, highlights: writeHighlights(meta.id, req.body.highlights) });
  }));
  app.delete('/api/lessons/:id/highlights', wrap((req, res) => {
    const meta = requireLesson(req, res); if (!meta) return;
    if (req.query['confirm'] !== 'true') return res.status(400).json({ error: 'confirm-required', message: 'Add ?confirm=true to delete every highlight and note of this lesson.' });
    clearHighlights(meta.id);
    res.json({ lesson: meta.id, highlights: [] });
  }));

  // ---------------------------------------------------------------- reader settings
  app.get('/api/settings', wrap((_req, res) => res.json({ settings: readSettings(), defaults: DEFAULT_SETTINGS, ranges: SETTING_RANGES })));
  app.put('/api/settings', wrap((req, res) => {
    const settings = writeSettings(req.body ?? {});
    setIdeFontSize(settings.ideFontSize);
    res.json({ settings, defaults: DEFAULT_SETTINGS, ranges: SETTING_RANGES });
  }));
  app.post('/api/settings/reset', wrap((_req, res) => {
    const settings = resetSettings();
    setIdeFontSize(settings.ideFontSize);
    res.json({ settings, defaults: DEFAULT_SETTINGS, ranges: SETTING_RANGES });
  }));

  // ---------------------------------------------------------------- IDE
  app.get('/api/ide/status', wrap((_req, res) => res.json(ideStatus())));
  app.post('/api/ide/start', wrap(async (_req, res) => res.json(await startIde(practicePresent() ? PATHS.practice : PATHS.root))));
  app.post('/api/ide/open', wrap(async (req, res) => {
    const file = String(req.body?.path ?? '');
    const line = typeof req.body?.line === 'number' ? (req.body.line as number) : undefined;
    if (!file) return res.status(400).json({ error: 'bad-request', message: 'path is required' });
    const abs = resolvePracticePath(file);
    const exists = abs ? existsSync(abs) : false;
    const r = await openInIde(file, line);
    res.json({ ...r, exists, url: abs ? openFileUrl(abs, line) : r.url });
  }));

  app.post('/api/ide/theme', wrap((req, res) => {
    const theme = req.body?.theme === 'light' ? 'light' : 'dark';
    res.json({ ok: setIdeTheme(theme), theme });
  }));
  app.post('/api/ide/open-desktop', wrap(async (_req, res) => {
    const { execFile } = await import('node:child_process');
    const dir = practicePresent() ? PATHS.practice : PATHS.root;
    await new Promise<void>((resolve) => execFile('open', ['-a', 'Visual Studio Code', dir], (err) => {
      if (err) res.json({ ok: false, message: `Could not open Visual Studio Code: ${err.message}` });
      else res.json({ ok: true, dir });
      resolve();
    }));
  }));

  // ---------------------------------------------------------------- dev helpers
  // print layout (course/tools/pdf.mjs turns these pages into the PDFs under pdf/)
  app.get('/print/lesson/:id', wrap((req, res) => {
    const html = printLessonHtml(String(req.params['id']), parsePrintOptions(req.query as Record<string, unknown>));
    if (!html) { res.status(404).type('text/plain').send('No such lesson, or it is not written yet.'); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(html);
  }));
  app.get('/print/book', wrap((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(printBookHtml(parsePrintOptions(req.query as Record<string, unknown>), { date: typeof req.query['date'] === 'string' ? req.query['date'] : undefined, commit: typeof req.query['commit'] === 'string' ? req.query['commit'] : undefined }));
  }));
  app.get('/api/print/lessons', wrap((_req, res) => {
    res.json({ title: curriculum().title, lessons: orderedLessons().map((m) => ({ id: m.id, slug: m.slug, title: m.title, phase: m.phase, order: m.index + 1, available: lessonAvailable(m), dir: m.dir })), inputs: printInputs() });
  }));

  app.get('/dev/diagrams', wrap((req, res) => {
    const theme = req.query['theme'] === 'light' ? 'light' : 'dark';
    const lesson = typeof req.query['lesson'] === 'string' ? normalizeId(req.query['lesson']) : undefined;
    const w = Number(req.query['w']);
    res.type('html').send(devDiagramsHtml(lesson, theme, Number.isFinite(w) && w >= 300 && w <= 1600 ? w : undefined));
  }));
  app.get('/dev/palette.css', (_req, res) => res.type('css').send(readFileSync(PATHS.diagramsCss, 'utf8')));
  app.get('/api/health', (_req, res) => res.json({ ok: true, port: PORTS.server, ide: IDE.url, uiBuilt: existsSync(path.join(PATHS.uiDist, 'index.html')) }));

  // ---------------------------------------------------------------- static UI (SPA fallback)
  const index = path.join(PATHS.uiDist, 'index.html');
  app.use(express.static(PATHS.uiDist, { index: false, maxAge: '1h', setHeaders: (res, p) => { if (p.endsWith('index.html')) res.setHeader('Cache-Control', 'no-store'); } }));
  app.get(/^\/(?!api\/|dev\/).*/, (_req, res) => {
    if (existsSync(index)) {
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(index);
    }
    res.status(503).type('html').send(`<!doctype html><meta charset="utf-8"><title>Ledger course</title>
<body style="font:15px/1.6 system-ui;background:#000;color:#f5f5f7;padding:48px;max-width:60ch;margin:auto">
<h1 style="font-size:20px">The course UI has not been built yet</h1>
<p>Run <code>npm start</code> from the project root — it builds <code>course/ui</code> on first run — or build it by hand:</p>
<pre style="border:1px solid #262626;padding:12px;border-radius:6px">cd course/ui &amp;&amp; npm install &amp;&amp; npx ng build</pre>
<p>The API is up: <a style="color:#8ab4f8" href="/api/health">/api/health</a> · <a style="color:#8ab4f8" href="/dev/diagrams">/dev/diagrams</a></p></body>`);
  });

  // ---------------------------------------------------------------- errors
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof RepoError) {
      const status = err.kind === 'busy' ? 409 : err.kind === 'bad-request' ? 400 : err.kind === 'git-failed' ? 500 : 409;
      return res.status(status).json({ error: err.kind, message: err.message, detail: err.detail });
    }
    const message = err instanceof Error ? err.message : String(err);
    console.error('[course] error:', err);
    res.status(500).json({ error: 'internal', message });
  });

  return app;
}

export { tagExists };
