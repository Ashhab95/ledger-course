#!/usr/bin/env node
// Keeps the numbers and the lesson list in README.md and ARCHITECTURE.md equal to the real curriculum, so that adding,
// splitting or moving a lesson never leaves a stale "44 lessons" behind.
//
//   node scripts/sync-docs.mjs           rewrite the generated parts in place
//   node scripts/sync-docs.mjs --check   exit 1 (and say what differs) when a file is out of date; writes nothing
//
// What is generated (everything else in those files is hand-written and left alone):
//   <!--n:NAME-->value<!--/n-->                       one number or id, inline (the comments are invisible in rendered Markdown)
//   <!-- lessons:start --> … <!-- lessons:end -->     the "Lesson order" tables, one per phase
// Names: lessons · phases · tasks (lessons with something to build) · reading (lessons without) · tags (two per task
// lesson) · minutes · hours · first · last (ids in reading order) · lastTask (the lesson whose solution is the finished app)
// · outOfOrder (the sentence listing lessons whose number is not their place).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const cur = JSON.parse(readFileSync(path.join(ROOT, 'course', 'content', 'curriculum.json'), 'utf8'));
const order = cur.phases.flatMap((p) => p.lessons);

function frontmatter(id) {
  const file = path.join(ROOT, 'course', 'content', 'lessons', cur.lessons[id]?.slug ?? '', 'lesson.md');
  if (!existsSync(file)) return {};
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
  const field = (k) => new RegExp(`^${k}:\\s*["']?(.*?)["']?\\s*$`, 'm').exec(fm)?.[1];
  return { minutes: Number(field('minutes')) || 0, task: field('task'), title: field('title') };
}
const info = Object.fromEntries(order.map((id) => {
  const fm = frontmatter(id), entry = cur.lessons[id] ?? {};
  return [id, { title: entry.title ?? fm.title ?? id, minutes: fm.minutes ?? 0, hasTask: !(entry.code === false || entry.task === 'none' || fm.task === 'none') }];
}));
const tasks = order.filter((id) => info[id].hasTask);
const minutes = order.reduce((n, id) => n + info[id].minutes, 0);

// lessons whose number is not their place: the lesson before them in reading order has a different number than id-1
const moved = order.filter((id, i) => i > 0 && Number(order[i - 1]) !== Number(id) - 1 && Number(id) > Number(order[i - 1]) + 1 || (i > 0 && Number(id) < Number(order[i - 1])))
  .filter((id) => { const i = order.indexOf(id); return order.slice(0, i).some((x) => Number(x) > Number(id)) || order.slice(i + 1).some((x) => Number(x) < Number(id)); });
// of those, the ones that were INSERTED (a higher number sitting among lower ones)
const inserted = order.filter((id, i) => order.slice(i + 1).some((x) => Number(x) < Number(id)));
const runs = [];
for (const id of inserted) { const i = order.indexOf(id); const last = runs.at(-1); if (last && order.indexOf(last.at(-1)) === i - 1) last.push(id); else runs.push([id]); }
const list = (xs) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
const outOfOrder = runs.length
  ? list(runs.map((r) => `${r.length > 1 ? `lessons ${r[0]}–${r.at(-1)}` : `lesson ${r[0]}`} after ${order[order.indexOf(r[0]) - 1]}`))
  : 'none at the moment';

const values = {
  lessons: order.length, phases: cur.phases.length, tasks: tasks.length, reading: order.length - tasks.length, tags: tasks.length * 2,
  minutes: minutes.toLocaleString('en-US'), hours: Math.round(minutes / 60), first: order[0], last: order.at(-1), lastTask: tasks.at(-1), outOfOrder,
};
void moved;

const cell = (s) => String(s).replace(/\|/g, '\\|');
const tables = cur.phases.map((p) =>
  `**Phase ${p.id}. ${p.title}**\n\n| # | Lesson | Min |\n|---|---|---|\n` +
  p.lessons.map((id) => `| ${id} | ${cell(info[id].title)}${info[id].hasTask ? '' : ' *(reading only: nothing to build)*'} | ${info[id].minutes || '—'} |`).join('\n')).join('\n\n');

let stale = 0;
for (const name of ['README.md', 'GUIDE.md', 'ARCHITECTURE.md']) {
  const file = path.join(ROOT, name);
  const before = readFileSync(file, 'utf8');
  let after = before.replace(/<!--n:([A-Za-z]+)-->[\s\S]*?<!--\/n-->/g, (all, key) => {
    if (!(key in values)) { console.error(`${name}: unknown generated value "${key}" (known: ${Object.keys(values).join(', ')})`); stale++; return all; }
    return `<!--n:${key}-->${values[key]}<!--/n-->`;
  });
  after = after.replace(/<!-- lessons:start -->[\s\S]*?<!-- lessons:end -->/, `<!-- lessons:start -->\n${tables}\n<!-- lessons:end -->`);
  if (after === before) { console.log(`✔ ${name} matches curriculum.json (${order.length} lessons, ${cur.phases.length} phases)`); continue; }
  if (CHECK) { stale++; console.error(`✘ ${name} is out of date with course/content/curriculum.json — run: node scripts/sync-docs.mjs`); }
  else { writeFileSync(file, after); console.log(`updated ${name}`); }
}
process.exit(stale ? 1 : 0);
