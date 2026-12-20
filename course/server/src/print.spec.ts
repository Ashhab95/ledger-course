import { beforeAll, describe, expect, it } from 'vitest';
import { initMarkdown } from './markdown.js';
import { lessonAvailable, orderedLessons } from './curriculum.js';
import { PRINT_PAGE, parsePrintOptions, printBookHtml, printLessonHtml } from './print.js';

/** Lessons are being renamed and rewritten: test against a lesson that is written and has a quiz. */
const written = () => orderedLessons().filter((l) => lessonAvailable(l));

describe('print layout (the source of the lesson PDFs)', () => {
  beforeAll(async () => { await initMarkdown(); });
  it('parses options with safe defaults', () => {
    expect(parsePrintOptions({})).toEqual({ theme: 'light', solutions: 'end' });
    expect(parsePrintOptions({ theme: 'dark', solutions: 'inline' })).toEqual({ theme: 'dark', solutions: 'inline' });
    expect(parsePrintOptions({ theme: 'sepia', solutions: 'x' })).toEqual({ theme: 'light', solutions: 'end' });
  });
  it('renders a written lesson as a standalone page: header, body, quiz, answer key, no app shell and no hints', () => {
    const id = written()[0]!.id;
    const html = printLessonHtml(id, { theme: 'dark', solutions: 'end' })!;
    expect(html).toContain('<html lang="en" data-theme="dark" data-print data-solutions="end">');
    expect(html).toContain(`class="phead__no" aria-hidden="true">${id}<`);
    expect(html).toContain('class="psection psolutions"');
    expect(html).toContain(`Check your understanding · lesson ${id}`);
    expect(html).toContain(`Answer key · lesson ${id}`);
    expect(html).toContain('pkey__why'); // every option's explanation
    expect(html).toContain(`@page lesson-${id}`);
    expect(html).toMatch(/@page \{ size: A4; margin: 20mm 15mm 20mm; background: #000000;/);
    expect(html).toContain('@top-left-corner { content: ""; background: #000000;'); // margins painted black edge to edge
    expect(html).not.toMatch(/<app-root|<script src=|Reveal hint/);
    expect(html).not.toContain('@import');
    expect(PRINT_PAGE.contentWidthPx).toBe(680);
  });
  it('light pages are white, and solutions can be left out', () => {
    const html = printLessonHtml(written()[0]!.id, { theme: 'light', solutions: 'none' })!;
    expect(html).toContain('background: #ffffff;');
    expect(html).not.toContain('class="psection psolutions"');
  });
  it('returns nothing for an unknown lesson', () => {
    expect(printLessonHtml('99', { theme: 'light', solutions: 'end' })).toBeUndefined();
  });
  it('the book has a cover, contents by phase and every written lesson once', () => {
    const html = printBookHtml({ theme: 'light', solutions: 'end' }, { date: '2026-12-17', commit: 'abc1234' });
    expect(html).toContain('class="pfront pcover"');
    expect(html).toContain('class="pfront ptoc"');
    expect(html).toContain('course commit abc1234');
    const ids = [...html.matchAll(/<article class="plesson[^"]*" data-lesson="(\d+)"/g)].map((m) => m[1]);
    expect(ids.length).toBe(written().length);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(written().map((l) => l.id)); // reading order, not numeric order
  });
});
