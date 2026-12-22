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

describe('code wrapping, light contrast, inline markdown', () => {
  const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  it('moves each line\'s indentation into --ind and keeps the text', async () => {
    const html = render('```java\npublic class A {\n        return accounts.findAll().stream().map(AccountResponse::from).toList();\n}\n```\n');
    expect(html).toContain('style="--ind:8"');
    expect(html).toContain('style="--ind:0"');
    expect(html).toMatch(/\.<wbr>/);
    expect(html).toMatch(/\(<wbr>/);
    const m = /data-code="([^"]*)"/.exec(html)!;
    expect(m[1]).toContain('        return accounts.findAll()');
  });
  it('turns a right-edge comment into its own flex item and remembers its column', () => {
    const html = render('```ts\n  private readonly base = \'/api/accounts\';        // relative: no host\nconst x = 1; // not aligned\n```\n');
    expect(html).toMatch(/class="line has-cmt" style="--ind:2;--k:\d+"/);
    expect(html).toMatch(/<span class="cmt">.*relative: no host/);
    expect(html.match(/has-cmt/g)?.length).toBe(1);
  });
  it('splitHtmlAt re-opens the span it cuts through', async () => {
    const { splitHtmlAt } = await import('./markdown.js');
    expect(splitHtmlAt('<span style="a">abcd</span><span>ef</span>', 2)).toEqual(['<span style="a">ab</span>', '<span style="a">cd</span><span>ef</span>']);
    expect(splitHtmlAt('a&#x3C;b', 2)).toEqual(['a&#x3C;', 'b']);
  });
  it('light-theme token colours reach 4.5:1 on the code background, white and the diff tints', async () => {
    const { LIGHT_TOKEN_FIXES } = await import('./markdown.js');
    const html = render('```java\n// a comment\n@RestController\npublic class A { String s = "x"; int n = 42; }\n```\n\n```ts\nconst a: Account[] = await get<Account[]>(`/api/${id}`); // c\n```\n\n```xml\n<!-- c --><a b="c">d</a>\n```\n\n```yaml\nserver:\n  port: 8080 # c\n```\n');
    const colours = new Set([...html.matchAll(/--shiki-light:(#[0-9a-fA-F]{6})/g)].map((x) => x[1].toUpperCase()));
    expect(colours.size).toBeGreaterThan(3);
    for (const c of [...colours, ...Object.values(LIGHT_TOKEN_FIXES)]) {
      for (const bg of ['#F6F8FB', '#FFFFFF', '#E6F4EC', '#FDECEF']) expect(contrast(c, bg), `${c} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(html).not.toContain('#A0A1A7');
  });
  it('renders inline Markdown for quiz and hint strings', async () => {
    const { renderInline } = await import('./markdown.js');
    expect(renderInline('In `ngOnInit` someone writes **twice**')).toBe('In <code>ngOnInit</code> someone writes <strong>twice</strong>');
  });
});

describe('inline code wrapping and check output cleaning', () => {
  it('short inline code is left as <code> (CSS keeps it on one line); long code is marked as wrappable', () => {
    const html = render('Run `-Dgroups=lesson-13` and `./mvnw -q -pl ledger-app -am test -Dgroups=lesson-13 -Dsurefire.failIfNoSpecifiedTests=false`.\n');
    expect(html).toContain('<code>-Dgroups=lesson-13</code>');
    expect(html).toMatch(/<code class="wrap">\.\/mvnw -q/);
  });
  it('reduces a Node uncaught-exception dump to the lines a learner needs', async () => {
    const { cleanOutput } = await import('../../../scripts/check.mjs');
    const dump = ['[ERROR] The project dev.ledger:ledger-api:0.1.0-SNAPSHOT has 1 error', 'node:internal/errors:986', '  const err = new Error(message);', '              ^', '', 'Error: Command failed: ./mvnw -q help:evaluate -Dexpression=project.version', '    at genericNodeError (node:internal/errors:986:15)', '    at checkExecSyncError (node:child_process:916:11)', '    at file:///Users/x/Fall%2026/sb-angular/course/content/lessons/01-the-pom/checks/pom-structure.mjs:12:3 {', '  status: 1,', '  signal: null,', '  output: [ null, <Buffer >, <Buffer 5b> ],', '  pid: 4242,', '  stdout: <Buffer >,', '  stderr: <Buffer 5b 45>', '}', '', 'Node.js v24.22.2'].join('\n');
    const out = cleanOutput(dump);
    expect(out).toBe('[ERROR] The project dev.ledger:ledger-api:0.1.0-SNAPSHOT has 1 error\n\nCommand failed: ./mvnw -q help:evaluate -Dexpression=project.version');
    expect(cleanOutput('expected 21 but found 17\nsee file:///Users/x/Fall%2026/practice/pom.xml')).toBe('expected 21 but found 17\nsee /Users/x/Fall 26/practice/pom.xml');
  });
});

describe('tag-like words in quiz, hint and lesson text are shown, not swallowed (N5)', () => {
  const strip = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  it('lesson 01 question 1: both tags survive as inline code', async () => {
    const { renderInline } = await import('./markdown.js');
    const src = 'In apps/ledger-api/pom.xml you delete the empty <relativePath/> from the <parent> block that points at spring-boot-starter-parent.';
    const html = renderInline(src);
    expect(html).toContain('<code>&lt;relativePath/&gt;</code>');
    expect(html).toContain('<code>&lt;parent&gt;</code>');
    expect(strip(html)).toBe(src);
    expect(html.replace(/<\/?code[^>]*>/g, '')).not.toMatch(/<[a-zA-Z/]/); // no element other than <code> reaches the page
  });
  it('lesson 01 option and lesson 24 explanation', async () => {
    const { renderInline } = await import('./markdown.js');
    expect(strip(renderInline('The <parent> block in ledger-app/pom.xml: a child that names a parent is automatically built with it.'))).toBe('The <parent> block in ledger-app/pom.xml: a child that names a parent is automatically built with it.');
    expect(renderInline('Declaring the <plugin> with coordinates and version is what makes Maven resolve it.')).toContain('the <code>&lt;plugin&gt;</code> with');
  });
  it('lesson 01 hint 2: existing backticks keep working, a whole simple element is one code span, stray < and & are escaped', async () => {
    const { renderInline, quoteTags } = await import('./markdown.js');
    const src = '1) `cd apps/ledger-api && mvn wrapper:wrapper -Dmaven=3.9.15`, then `./mvnw -v` must say 3.9.15. 2) Create `pom.xml`: <parent> org.springframework.boot with an empty <relativePath/>; <packaging>pom</packaging>; if a < b && c > d.';
    const html = renderInline(src);
    expect(html).toContain('<code class="wrap">cd apps/ledger-api &amp;&amp; mvn wrapper:wrapper -Dmaven=3.9.15</code>');
    expect(html).toContain('<code>&lt;packaging&gt;pom&lt;/packaging&gt;</code>');
    expect(html).toContain('if a &lt; b &amp;&amp; c &gt; d.');
    expect(strip(html)).toBe(src.replace(/`/g, ''));
    expect(quoteTags('<properties><java.version>21</java.version></properties>; <modules><module>ledger-app</module></modules>.')).toBe('`<properties><java.version>21</java.version></properties>`; `<modules><module>ledger-app</module></modules>`.');
    expect(renderInline('x <properties><java.version>21</java.version></properties> y')).not.toContain('`');
    expect(quoteTags('keep `<a>` and quote <b> and </c> and <d e="f"/>')).toBe('keep `<a>` and quote `<b>` and `</c>` and `<d e="f"/>`');
  });
  it('every quiz.json and hints.json in the course renders with no text lost', async () => {
    const { renderInline } = await import('./markdown.js');
    const { readdirSync, readFileSync, existsSync } = await import('node:fs');
    const root = new URL('../../content/lessons/', import.meta.url);
    let strings = 0, tagged = 0;
    for (const d of readdirSync(root)) {
      for (const name of ['quiz.json', 'hints.json']) {
        const f = new URL(`${d}/${name}`, root);
        if (!existsSync(f)) continue;
        const collect = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(collect) : v && typeof v === 'object' ? Object.entries(v).filter(([k]) => ['question', 'text', 'explanation', 'options', 'hints'].includes(k) || /^\d+$/.test(k)).flatMap(([, x]) => collect(x)) : []);
        for (const s of collect(JSON.parse(readFileSync(f, 'utf8')))) {
          strings++;
          const html = renderInline(s);
          if (/<[A-Za-z/][^<>`]*>/.test(s.replace(/`[^`]*`/g, ''))) tagged++;
          // nothing but <code>, <strong>, <em>, <a>, <del> may be an element; everything else must have been escaped
          if (!s.includes('``')) expect(html.replace(/<code[^>]*>[\s\S]*?<\/code>/g, ''), `${d}/${name}: stray backtick in ${s.slice(0, 60)}`).not.toContain('`');
          expect(html.replace(/<\/?(code|strong|em|a|del|br)(\s[^>]*)?>/g, ''), `${d}/${name}: ${s.slice(0, 60)}`).not.toMatch(/<[A-Za-z/!]/);
        }
      }
    }
    expect(strings).toBeGreaterThan(500);
    // sanity only: the course really contains such strings (164 before the format-3 rewrite of the quizzes, 64 after it)
    expect(tagged).toBeGreaterThan(20);
  });
  it('lesson bodies: a tag written outside backticks (prose, heading, box title) is shown as code, never emitted as an element', () => {
    const html = render('## The <parent> block is not optional\n\nMaven reads <relativePath/> first and the <modules> list second.\n\n:::trap <packaging>pom</packaging> is not a default\nA <dependency> without a version.\n:::\n');
    expect(html).toContain('<code>&lt;parent&gt;</code>');
    expect(html).toContain('<code>&lt;relativePath/&gt;</code>');
    expect(html).toContain('<code>&lt;dependency&gt;</code>');
    expect(html).not.toMatch(/<(parent|relativePath|modules|packaging|dependency)\b/);
  });
});
