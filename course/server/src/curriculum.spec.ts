import { describe, expect, it } from 'vitest';
import { firstLessonId, lessonHasTask, EMPTY_TREE, neighbours, orderedLessons, previousInOrder, startBaseRef } from './curriculum.js';

describe('curriculum order (flattened phase arrays)', () => {
  it('walks the phases in order, and the numbers follow the reading order', () => {
    const ids = orderedLessons().map((l) => l.id);
    expect(ids.length).toBeGreaterThanOrEqual(42);
    // renumbered on 2026-12-22: lesson NN is the NNth lesson read (00 first), so nobody meets "49" between 02 and 03
    expect(ids).toEqual(ids.map((_, i) => String(i).padStart(2, '0')));
  });
  it('computes the start delta base from the previous lesson in order', () => {
    const ids = orderedLessons().map((l) => l.id);
    // the first lesson WITH a task starts from nothing; a reading-only lesson before it (lesson 00) has no tags to start from
    const withTask = ids.filter((id) => lessonHasTask(id));
    expect(startBaseRef(withTask[0]!)).toBe(EMPTY_TREE);
    expect(startBaseRef(withTask[1]!)).toBe(`lesson-${withTask[0]}-solution`);
    if (ids.includes('00')) { expect(lessonHasTask('00')).toBe(false); expect(firstLessonId()).toBe(ids[0]); }
    expect(startBaseRef('02')).toBe('lesson-01-solution');
    // lesson 10 is the Maven lab (its tags sit on the maven-lab branch, cut from lesson-09-solution)
    expect(startBaseRef('10')).toBe('lesson-09-solution');
    expect(startBaseRef('11')).toBe('lesson-10-solution');
    expect(previousInOrder('11')?.id).toBe('10');
  });
  it('the order comes from the phase arrays, so a lesson builds on the one before it in the list', () => {
    const ids = orderedLessons().map((l) => l.id);
    for (let i = 2; i < ids.length; i++) {
      const id = ids[i]!, before = ids[i - 1]!;
      expect(previousInOrder(id)?.id).toBe(before);
      expect(neighbours(before).next?.id).toBe(id);
      if (lessonHasTask(before)) expect(startBaseRef(id)).toBe(`lesson-${before}-solution`);
    }
  });
  it('prev/next follow the same order', () => {
    const ids = orderedLessons().map((l) => l.id);
    expect(neighbours('09').next?.id).toBe('10');
    expect(neighbours('10').prev?.id).toBe('09');
    expect(neighbours('10').next?.id).toBe('11');
    expect(neighbours(ids[0]).prev).toBeUndefined();
    expect(neighbours(ids[ids.length - 1]).next).toBeUndefined();
  });
});
