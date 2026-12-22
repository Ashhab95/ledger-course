import { describe, expect, it } from 'vitest';
import { firstLessonId, lessonHasTask, EMPTY_TREE, neighbours, orderedLessons, previousInOrder, startBaseRef } from './curriculum.js';

describe('curriculum order (flattened phase arrays, not lesson numbers)', () => {
  it('walks the phases in order', () => {
    const ids = orderedLessons().map((l) => l.id);
    expect(ids.length).toBeGreaterThanOrEqual(42);
    // phase 1 ends with 08 → 43, phase 7 ends with 39 → 44 (curriculum.json as of 2026-11-09)
    const i08 = ids.indexOf('08');
    if (ids.includes('43')) expect(ids[i08 + 1]).toBe('43');
    if (ids.includes('44')) expect(ids[ids.indexOf('39') + 1]).toBe('44');
  });
  it('computes the start delta base from the previous lesson in order', () => {
    const ids = orderedLessons().map((l) => l.id);
    // the first lesson WITH a task starts from nothing; a reading-only lesson before it (lesson 00) has no tags to start from
    const withTask = ids.filter((id) => lessonHasTask(id));
    expect(startBaseRef(withTask[0]!)).toBe(EMPTY_TREE);
    expect(startBaseRef(withTask[1]!)).toBe(`lesson-${withTask[0]}-solution`);
    if (ids.includes('00')) { expect(lessonHasTask('00')).toBe(false); expect(firstLessonId()).toBe(ids[0]); }
    expect(startBaseRef('02')).toBe('lesson-01-solution');
    if (ids.includes('43')) {
      expect(startBaseRef('43')).toBe('lesson-08-solution');
      expect(startBaseRef('09')).toBe('lesson-43-solution');
      expect(previousInOrder('09')?.id).toBe('43');
    }
    if (ids.includes('44')) {
      expect(startBaseRef('44')).toBe('lesson-39-solution');
      expect(startBaseRef('40')).toBe('lesson-44-solution');
    }
  });
  it('lessons inserted later (49 after 02, 50 after 11, 51 after 46) start from the lesson before them in READING order', () => {
    const ids = orderedLessons().map((l) => l.id);
    // [inserted lesson, the lesson it follows]: each is checked only once curriculum.json really lists the pair that way
    for (const [id, after] of [['49', '02'], ['50', '11'], ['51', '46']] as const) {
      if (!ids.includes(id) || ids[ids.indexOf(after) + 1] !== id) continue;
      const next = ids[ids.indexOf(id) + 1];
      expect(previousInOrder(id)?.id).toBe(after);
      expect(neighbours(after).next?.id).toBe(id);
      expect(startBaseRef(id)).toBe(`lesson-${after}-solution`);
      if (next) {
        expect(neighbours(id).next?.id).toBe(next);
        expect(neighbours(next).prev?.id).toBe(id);
        expect(startBaseRef(next)).toBe(`lesson-${id}-solution`); // the lesson after it builds on IT, not on the lower number
      }
    }
    // nothing in the order relies on ids being ascending
    expect(ids).not.toEqual([...ids].sort());
  });
  it('prev/next follow the same order', () => {
    const ids = orderedLessons().map((l) => l.id);
    if (ids.includes('43')) {
      expect(neighbours('08').next?.id).toBe('43');
      expect(neighbours('43').prev?.id).toBe('08');
      expect(neighbours('43').next?.id).toBe('09');
    }
    expect(neighbours(ids[0]).prev).toBeUndefined();
    expect(neighbours(ids[ids.length - 1]).next).toBeUndefined();
  });
});
