import { beforeAll, describe, expect, it } from 'vitest';
import { extractSection } from './lessons.js';
import { initMarkdown, renderMarkdown, splitSolution } from './markdown.js';

beforeAll(async () => { await initMarkdown(); });
const render = (md: string, lessonNo = 17) => renderMarkdown(md, { lessonNo }).html;

describe(':::questions and :::answers', () => {
  const md = `:::questions
1. **A million times slower.** Why can \`total()\` return at once?
2. **Same machine, refused.** Who blocks the request?
3. **Something answers.** Who sent the 502?

*Guess first. The first answer is a value that has not arrived yet.*
:::
`;
  it('renders three question cards with number, title and an italic teaser', () => {
    const html = render(md);
    expect(html.match(/class="qcard"/g)?.length).toBe(3);
    expect(html).toContain('<p class="qcard__n">Question 2</p>');
    expect(html).toContain('<p class="qcard__title">Same machine, refused</p>');
    expect(html).toContain('<code>total()</code>');
    expect(html).toMatch(/questions__teaser"><p><em>Guess first/);
  });
  it('renders the answers panel with three numbered answers and the moral', () => {
    const html = render(':::answers\n1. One.\n2. Two.\n3. Three.\n\n*Spin when the wait is short.*\n:::\n');
    expect(html).toContain('What the app told us');
    expect(html.match(/<li>/g)?.length).toBe(3);
    expect(html).toMatch(/answers__moral"><p><em>Spin/);
  });
});

describe('titled boxes', () => {
  it('Key concept · Title, with inline code in the title', () => {
    const html = render(':::keyidea One door to `/api`\nBody.\n:::\n');
    expect(html).toContain('callout--keyidea');
    expect(html).toContain('<span class="callout__kind">Key concept</span><span class="callout__title">One door to <code>/api</code></span>');
  });
  it('auto-numbers worked examples and your turns per lesson, independently', () => {
    const html = render(':::worked A\nx\n:::\n\n:::yourturn B\nq\n---\ns\n:::\n\n:::worked C\ny\n:::\n\n:::yourturn D\nq\n\n---\n\ns\n:::\n');
    expect(html).toContain('Worked example 17.1</span><span class="callout__title">A');
    expect(html).toContain('Worked example 17.2</span><span class="callout__title">C');
    expect(html).toContain('Your turn 17.1</span><span class="callout__title">B');
    expect(html).toContain('Your turn 17.2</span><span class="callout__title">D');
  });
  it(':::trap renders "Common trap: Title"; :::gotcha is an alias with or without a title', () => {
    expect(render(':::trap a zombie is not a stuck process\nBody.\n:::\n')).toContain('<p class="callout__trap-title">Common trap: <span>a zombie is not a stuck process</span></p>');
    const g = render(':::gotcha\nBody.\n:::\n\n:::gotcha one printf is not one write\nBody.\n:::\n');
    expect(g.match(/callout--trap/g)?.length).toBe(2);
    expect(g).toContain('<p class="callout__trap-title">Common trap</p>');
    expect(g).toContain('Common trap: <span>one printf is not one write</span>');
  });
  it(':::tryit marks the "Predict first." and "Where to look." leads', () => {
    const html = render(':::tryit Ask port 8080 directly\nRun it. **Predict first.** What prints? **Where to look.** The Network tab.\n:::\n');
    expect(html).toContain('Try it on the running app</span><span class="callout__title">Ask port 8080 directly');
    expect(html).toContain('<strong class="lead">Predict first.</strong>');
    expect(html).toContain('<strong class="lead">Where to look.</strong>');
  });
  it('keeps the older callouts working, including the :::docs source link', () => {
    const html = render(':::intuition\na\n:::\n\n:::jargon\nb\n:::\n\n:::definition\nc\n:::\n\n:::recipe\n1. d\n:::\n\n:::docs https://angular.dev/guide/http\n"quote"\n:::\n');
    for (const k of ['intuition', 'jargon', 'definition', 'recipe', 'docs']) expect(html).toContain(`callout--${k}`);
    expect(html).toContain('href="https://angular.dev/guide/http"');
    expect(html).toContain('From the docs');
  });
});

describe(':::yourturn solutions', () => {
  it('splits at the first --- line even with no blank line before it (never a setext heading)', () => {
    const html = render(':::yourturn Both directions\nWrite the calls.\n---\nThe answer is `dup2`.\n:::\n');
    expect(html).not.toMatch(/<h2/);
    expect(html).toContain('<p>Write the calls.</p>');
    expect(html).toMatch(/<details class="solution"><summary>.*Show solution.*<\/summary><div class="solution__body"><p>The answer is <code>dup2<\/code>\.<\/p>/s);
    expect(html).not.toContain('<details class="solution" open');
  });
  it('supports code fences, tables and lists in both parts, and ignores --- inside a fence', () => {
    const md = [':::yourturn Mixed', 'Given:', '', '```yaml', '---', 'server:', '  port: 8080', '```', '', '| a | b |', '|---|---|', '| 1 | 2 |', '', '- (a) first', '- (b) second', '---', '1. step one', '2. step two', '', '```ts', 'const x = 1;', '```', '', '| call | result |', '|---|---|', '| open | 3 |', ':::', ''].join('\n');
    const html = render(md);
    const [q, sol] = html.split('<details class="solution">');
    expect(q).toContain('port');
    expect(q).toContain('<table>');
    expect(q).toContain('<li>(a) first</li>');
    expect(sol).toContain('<ol>');
    expect(sol).toContain('code-block');
    expect(sol).toContain('<table>');
    expect(sol.match(/<table>/g)?.length).toBe(1);
  });
  it('renders without a disclosure when there is no separator', () => {
    expect(render(':::yourturn No solution yet\nQuestion only.\n:::\n')).not.toContain('<details');
  });
  it('splitSolution is fence-aware', () => {
    expect(splitSolution('q\n```\n---\n```\n---\ns')).toEqual({ question: 'q\n```\n---\n```', solution: 's' });
    expect(splitSolution('q only')).toEqual({ question: 'q only' });
  });
});

describe('sections, takeaways, reading, code blocks', () => {
  it('numbers sections N.M and sub-sections N.M.K', () => {
    const html = render('## The data lives elsewhere\n\n### A detail\n\n## Nothing is sent\n');
    expect(html).toContain('<span class="sec-no">17.1</span> The data lives elsewhere');
    expect(html).toContain('<span class="sec-no">17.1.1</span> A detail');
    expect(html).toContain('<span class="sec-no">17.2</span> Nothing is sent');
  });
  it('marks the Takeaways list and the Suggested reading list', () => {
    const html = render('## Takeaways\n\n1. One.\n2. Two.\n3. Three.\n\n## Suggested reading\n\n- [HTTP](https://angular.dev/guide/http): why.\n');
    expect(html).toContain('<ol class="takeaways">');
    expect(html).toContain('<ul class="reading">');
  });
  it('still renders an old-style opener', () => {
    const html = render('## The one thing to remember\n\nA POM is a recipe card.\n\n:::keyidea\n**One sentence.**\n:::\n', 1);
    expect(html).toContain('The one thing to remember');
    expect(html).toContain('<span class="callout__kind">Key concept</span></div>');
  });
  it('renders bash/console fences as terminal blocks and names the file in the header bar', () => {
    const html = render('```bash\n$ ls | wc -l\n3\n```\n\n```ts accounts-api.ts\nconst a = 1;\nconst b = 2;\n```\n');
    expect(html).toContain('code-block code-block--terminal');
    expect(html).toContain('<span class="code-block__title">accounts-api.ts</span>');
    expect(html).not.toMatch(/<\/span>\n<span class="line">/);
  });
  it('extracts the "Your task" section without the section number or the answers panel', () => {
    const html = render('## Why\n\ntext\n\n## Your task\n\n:::recipe\n1. Do it.\n:::\n\n:::answers\n1. a\n2. b\n3. c\n:::\n\n## Takeaways\n\n1. x\n');
    const task = extractSection(html, /^(your[- ]task|the task)\b/i)!;
    expect(task).toContain('callout--recipe');
    expect(task).not.toContain('answers');
  });
});
