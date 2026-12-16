/**
 * Quiz option order. quiz.json lists the correct option first in most lessons, so the options are shown in a random
 * order: a permutation per question, fixed for one attempt and drawn again on retry. `order[q][d]` is the ORIGINAL index
 * of the option displayed at position d; answers are sent to the server (and results read back) by original index, so
 * every option keeps its own explanation.
 */
export type OptionOrder = Record<string, number[]>;

/** Fisher–Yates shuffle of 0..n-1. `rng` returns a number in [0, 1). */
export function permutation(n: number, rng: () => number = Math.random): number[] {
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/**
 * One permutation per question. With several questions, a draw in which EVERY question keeps its first option first is
 * redrawn (up to 20 times): the whole point is that the position stops giving the answer away.
 */
export function shuffleOptions(questions: Array<{ id: string; options: unknown[] }>, rng: () => number = Math.random): OptionOrder {
  let order: OptionOrder = {};
  for (let attempt = 0; attempt < 20; attempt++) {
    order = Object.fromEntries(questions.map((q) => [q.id, permutation(q.options.length, rng)]));
    const multi = questions.filter((q) => q.options.length > 1);
    if (multi.length < 2 || multi.some((q) => order[q.id][0] !== 0)) break;
  }
  return order;
}

/** Display position → original option index (identity when the question has no stored order). */
export function originalIndex(order: OptionOrder, questionId: string, displayed: number): number {
  return order[questionId]?.[displayed] ?? displayed;
}
