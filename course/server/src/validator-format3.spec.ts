import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PATHS } from './config.js';

/** Runs the content validator on a throw-away content root with a reading-only lesson 00 and a format-3 lesson 01. */
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ledger-f3-'));
const root = path.join(tmp, 'content');
const tool = path.join(PATHS.root, 'course', 'tools', 'validate-content.mjs');
interface Rep { id: string; status: string; errors: Array<{ rule: string; message: string }>; warnings: Array<{ rule: string; message: string }>; stats: Record<string, unknown> }
function run(): Rep[] {
  let out: string;
  try { out = execFileSync(process.execPath, [tool, '--content', root, '--skip-links', '--json', '--reference', path.join(tmp, 'no-reference')], { encoding: 'utf8', cwd: PATHS.root }); }
  catch (e) { out = (e as { stdout: string }).stdout; }
  const j = JSON.parse(out) as { lessons?: Rep[]; reports?: Rep[] };
  return (j.lessons ?? j.reports)!;
}
const errs = (r: Rep) => r.errors.map((e) => `[${e.rule}] ${e.message}`).join('\n');
const warns = (r: Rep) => r.warnings.map((e) => `[${e.rule}] ${e.message}`).join('\n');
const para = (n: number) => Array.from({ length: n }, (_, i) => `Sentence number ${i + 1} explains one small thing in plain words and then stops so the next one can build on it.`).join(' ');
const mapFig = (fig: string) => '```diagram\n' + JSON.stringify({ type: 'map', view: 'stack', highlight: 'maven', figure: fig, caption: 'Where this lesson sits on the map of Ledger.', look: 'Look at the crimson box: it stands beside the stack, not inside it.' }) + '\n```';
const tail = '\n## Takeaways\n\n1. First thing to keep.\n2. Second thing to keep.\n3. Third thing to keep.\n\n## Suggested reading\n\n- [Maven — Introduction](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html): the page this lesson follows.\n';
const fm = (id: string, slug: string, title: string, extra: string) => `---\nid: "${id}"\nslug: "${slug}"\ntitle: "${title}"\nphase: 1\nminutes: 30\nformat: 3\nconcepts:\n  - { name: "Maven — POM", url: "https://maven.apache.org/pom.html" }\n  - { name: "Spring Boot", url: "https://docs.spring.io/spring-boot/index.html" }\nprereqs: []\nfigures: 1\n${extra}---\n`;
const lesson00 = (extra = '', body = '') => fm('00', '00-the-map', 'The map', `task: none\n${extra}`) + `\n${para(8)}\n\n${mapFig('0.1')}\n\n## What you will build\n\n${para(20)}\n${body}${tail}`;
const lesson01 = (extra = '', body = '', opening = para(6)) => fm('01', '01-first-server', 'A running server', `files:\n  - "apps/ledger-api/pom.xml"\n${extra}`) + `\n${opening}\n\n${mapFig('1.1')}\n\n## What a build tool is\n\n${para(25)}\n${body}\n## Your task\n\n:::recipe Start the server\n1. Run the wrapper. It starts the server.\n:::\n${tail}`;
const write = (slug: string, md: string) => { mkdirSync(path.join(root, 'lessons', slug), { recursive: true }); writeFileSync(path.join(root, 'lessons', slug, 'lesson.md'), md); };

beforeAll(() => {
  mkdirSync(path.join(root, '_shared'), { recursive: true });
  cpSync(PATHS.map, path.join(root, '_shared', 'map.json'));
  writeFileSync(path.join(root, 'curriculum.json'), JSON.stringify({ title: 'Fixture', phases: [{ id: 1, slug: 'p1', title: 'Phase one', lessons: ['00', '01', '02'] }], lessons: { '00': { slug: '00-the-map', title: 'The map', code: false }, '01': { slug: '01-first-server', title: 'A running server' }, '02': { slug: '02-later', title: 'Later' } } }));
  // quiz, hints and checks borrowed from a real lesson (ids renumbered): the fixture is about lesson.md
  const donor = readdirSync(PATHS.lessons).map((d) => path.join(PATHS.lessons, d)).find((d) => { try { return JSON.parse(readFileSync(path.join(d, 'quiz.json'), 'utf8')).length >= 3 && readFileSync(path.join(d, 'hints.json'), 'utf8').length > 10; } catch { return false; } })!;
  const quiz = JSON.parse(readFileSync(path.join(donor, 'quiz.json'), 'utf8')) as Array<{ id: string }>;
  for (const [id, slug] of [['00', '00-the-map'], ['01', '01-first-server']] as const) {
    mkdirSync(path.join(root, 'lessons', slug), { recursive: true });
    writeFileSync(path.join(root, 'lessons', slug, 'quiz.json'), JSON.stringify(quiz.map((q, i) => ({ ...q, id: `${id}-q${i + 1}` }))));
  }
  cpSync(path.join(donor, 'hints.json'), path.join(root, 'lessons', '01-first-server', 'hints.json'));
  writeFileSync(path.join(root, 'lessons', '01-first-server', 'checks.json'), JSON.stringify({ checks: [{ id: 'runs', title: 'The server answers', cwd: '.', cmd: 'true', timeoutSec: 10 }] }));
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('validator, format 3 (intuition first)', () => {
  it('accepts a reading-only lesson 00 (task: none, no hints, no checks) and a format-3 lesson with a task', () => {
    write('00-the-map', lesson00());
    write('01-first-server', lesson01('deferred:\n  - { what: "the `<relativePath/>` line", where: "lesson 02" }\n'));
    const [r00, r01, r02] = run();
    expect(errs(r00!)).toBe('');
    expect(errs(r01!)).toBe('');
    expect(r00!.stats['style']).toBe('format 3');
    expect(r00!.stats['task']).toBe('none');
    expect(r01!.stats['deferred']).toBe(1);
    expect(r02!.status).toBe('not-written');
    expect(warns(r01!)).not.toMatch(/word count|figure/); // no word window, no figure quota
  });
  it('rejects question cards and an answers panel, and still requires Takeaways, Suggested reading and the task recipe', () => {
    write('01-first-server', lesson01('', '\n:::questions\n1. **A.** q?\n2. **B.** q?\n3. **C.** q?\n:::\n\n:::answers\n1. a\n2. b\n3. c\n:::\n').replace('## Takeaways', '## Summary').replace(':::recipe Start the server\n1. Run the wrapper. It starts the server.\n:::\n', 'Just run it.\n'));
    const r = run()[1]!;
    expect(errs(r)).toMatch(/:::questions is not part of format 3/);
    expect(errs(r)).toMatch(/:::answers is not part of format 3/);
    expect(errs(r)).toMatch(/exactly one "## Takeaways" section is required; found 0/);
    expect(errs(r)).toMatch(/needs exactly one :::recipe/);
    write('01-first-server', lesson01().replace(/## Suggested reading[\s\S]*$/, ''));
    expect(errs(run()[1]!)).toMatch(/exactly one "## Suggested reading" section is required/);
  });
  it('a lesson that declares task: none may not carry a task, and one with a task needs "## Your task"', () => {
    write('00-the-map', lesson00('', '\n## Your task\n\n:::recipe Do it\n1. Step.\n:::\n'));
    expect(errs(run()[0]!)).toMatch(/declares task: none but has a "## Your task" section/);
    write('00-the-map', lesson00());
    write('01-first-server', lesson01().replace(/## Your task[\s\S]*?:::\n/, ''));
    expect(errs(run()[1]!)).toMatch(/exactly one "## Your task" section is required \(or declare task: none/);
  });
  it('the deferral ledger must point at a real, LATER lesson', () => {
    write('01-first-server', lesson01('deferred:\n  - { what: "flag -pl", where: "lesson 00" }\n  - { what: "the wrapper", where: "lesson 77" }\n  - { what: "scopes", where: "later" }\n  - { what: "this", where: "lesson 01" }\n  - { where: "lesson 02" }\n'));
    const e = errs(run()[1]!);
    expect(e).toMatch(/deferred\[0\] \("flag -pl"\): lesson 00 comes BEFORE this lesson/);
    expect(e).toMatch(/deferred\[1\] \("the wrapper"\): lesson 77 is not in curriculum\.json/);
    expect(e).toMatch(/deferred\[2\] \("scopes"\): where must name ONE lesson as "lesson NN"/);
    expect(e).toMatch(/deferred\[3\] \("this"\): parked to this same lesson/);
    expect(e).toMatch(/deferred\[4\]: needs what/);
  });
  it('density lint warns (does not fail) on a paragraph with more than two new terms and on a sentence that explains three flags', () => {
    const dense = '\nThe **reactor** reads `pom.xml`, resolves the **effective POM**, checks `settings.xml` and then runs the **lifecycle**.\n\nHere `-q` silences the log, `-B` turns off colours and `-N` stops Maven from descending into modules.\n\nRun `./mvnw -q -B -N validate` to check the project.\n';
    write('01-first-server', lesson01('', dense));
    const r = run()[1]!;
    expect(errs(r)).toBe('');
    expect(warns(r)).toMatch(/\[density\] line \d+: 5 new terms in one paragraph .*reactor · pom\.xml · effective POM · settings\.xml · lifecycle/);
    expect(warns(r)).toMatch(/\[density\] line \d+: one sentence explains 3 command flags \(-q -B -N\)/);
    expect(warns(r).match(/one sentence explains/g)).toHaveLength(1); // the whole command in one code span is not an explanation
  });
  it('the opening must be a lead paragraph, the map is expected before the first section, and figures keep their rules', () => {
    write('01-first-server', lesson01('', '', '## Straight into a heading'));
    expect(errs(run()[1]!)).toMatch(/opens with a short lead paragraph/);
    write('01-first-server', lesson01().replace(/```diagram[\s\S]*?```/, '').replace('figures: 1', 'figures: 0'));
    expect(warns(run()[1]!)).toMatch(/no map figure/);
    write('01-first-server', lesson01().replace('"figure":"1.1"', '"figure":"7.1"').replace('"highlight":"maven"', '"highlight":"tomcat"'));
    const e = errs(run()[1]!);
    expect(e).toMatch(/figure numbers must start with the lesson number \(1\.M\); found 7\.1/);
    expect(e).toMatch(/highlight "tomcat" is not a part of the "stack" view/);
  });
  it('warns above 6,500 words (consider splitting) and fails below the sanity floor', () => {
    write('01-first-server', lesson01('', `\n${Array.from({ length: 12 }, () => para(32)).join('\n\n')}\n`));
    const long = run()[1]!;
    expect(errs(long)).toBe('');
    expect(warns(long)).toMatch(/is above 6500: consider splitting/);
    write('01-first-server', lesson01().replace(para(25), 'Short.').replace(para(6), 'Lead.'));
    expect(errs(run()[1]!)).toMatch(/below the sanity floor of 400/);
  });
  it('counts "## Your task" separately: a long recipe never triggers the split warning', () => {
    // under 6,500 words of explanation and a long task: over 6,500 together, under it without the task
    const steps = Array.from({ length: 40 }, (_, i) => `${i + 1}. ${para(3)}`).join('\n');
    write('01-first-server', lesson01('', `\n${Array.from({ length: 8 }, () => para(32)).join('\n\n')}\n`).replace('1. Run the wrapper. It starts the server.', steps));
    const r = run()[1]!;
    expect(errs(r)).toBe('');
    expect(Number(r.stats['taskWords'])).toBeGreaterThan(1500);
    expect(Number(r.stats['words'])).toBeLessThan(6500);
    expect(Number(r.stats['totalWords'])).toBe(Number(r.stats['words']) + Number(r.stats['taskWords']));
    expect(Number(r.stats['totalWords'])).toBeGreaterThan(6500);
    expect(warns(r)).not.toMatch(/consider splitting/);
  });
  it('accepts where: "lookup" in the deferral ledger (a detail no lesson comes back to) and still rejects other text', () => {
    write('01-first-server', lesson01('deferred:\n  - { what: "the generator option list", where: "lookup" }\n  - { what: "the `<relativePath/>` line", where: "lesson 02" }\n'));
    const ok = run()[1]!;
    expect(errs(ok)).toBe('');
    expect(ok.stats['deferred']).toBe(2);
    expect(ok.stats['deferredLookup']).toBe(1);
    write('01-first-server', lesson01('deferred:\n  - { what: "the generator option list", where: "some day" }\n'));
    expect(errs(run()[1]!)).toMatch(/where must name ONE lesson as "lesson NN", or be "lookup"/);
  });
  it('a code fence indented under a list item (recipe step 10 and up) is code, not prose', () => {
    // step 10's content starts at column 4, so its fence is indented four spaces
    const code = ['    ```java', '    @RestController', '    public class AccountController {', '        private final AccountService accountService;', '        private final OverviewMapper overviewMapper;', '        private final RatesClient ratesClient;', '    }', '    ```'].join('\n');
    const steps = Array.from({ length: 9 }, (_, i) => `${i + 1}. Do the small step number ${i + 1}.`).join('\n') + `\n10. Paste the class.\n\n${code}\n\n11. Run the check.`;
    write('01-first-server', lesson01().replace('1. Run the wrapper. It starts the server.', steps));
    const r = run()[1]!;
    expect(errs(r)).toBe('');
    expect(warns(r)).not.toMatch(/density|new terms/);
    expect(Number(r.stats['codeFences'])).toBe(1);
    const plain = lesson01().replace('1. Run the wrapper. It starts the server.', Array.from({ length: 9 }, (_, i) => `${i + 1}. Do the small step number ${i + 1}.`).join('\n') + '\n10. Paste the class.\n\n11. Run the check.');
    write('01-first-server', plain);
    expect(run()[1]!.stats['taskWords']).toBe(r.stats['taskWords']); // the code added no words
  });
});
