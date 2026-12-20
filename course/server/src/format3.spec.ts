import { beforeAll, describe, expect, it } from 'vitest';
import { firstLessonId, lessonHasTask, orderedLessons } from './curriculum.js';
import { parkedHtml, readDeferred } from './lessons.js';
import { initMarkdown } from './markdown.js';

describe('format 3 on the server', () => {
  beforeAll(async () => { await initMarkdown(); });
  it('reads the deferral ledger and resolves the lesson it points at', () => {
    const later = orderedLessons()[2]!;
    const d = readDeferred({ deferred: [{ what: 'the `<relativePath/>` line', where: `lesson ${later.id}` }, { what: 'scopes', where: 'a later phase' }, { what: '', where: 'lesson 02' }, 'junk', { what: 'no where' }] });
    expect(d).toHaveLength(2);
    expect(d[0]).toMatchObject({ what: 'the `<relativePath/>` line', lesson: later.id, title: later.title });
    expect(d[1]).toMatchObject({ what: 'scopes', where: 'a later phase', lesson: undefined });
    expect(readDeferred({})).toEqual([]);
  });
  it('renders "Parked for later" with a link to the lesson and the tag shown as code, or nothing when the list is empty', () => {
    const later = orderedLessons()[2]!;
    const html = parkedHtml(readDeferred({ deferred: [{ what: 'the <parent> block', where: `lesson ${later.id}` }] }));
    expect(html).toContain('<aside class="parked"');
    expect(html).toContain('<code>&lt;parent&gt;</code>');
    expect(html).toContain(`<a href="/lesson/${later.id}" data-lesson="${later.id}">lesson ${later.id}</a>`);
    expect(parkedHtml([])).toBe('');
  });
  it('a new learner starts at the first lesson in reading order, and reading-only lessons are recognised', () => {
    const order = orderedLessons();
    expect(firstLessonId()).toBe(order[0]!.id);
    expect(lessonHasTask('sample')).toBe(true);
    expect(lessonHasTask('01')).toBe(true);
    expect(lessonHasTask('nope')).toBe(true);
  });
});
