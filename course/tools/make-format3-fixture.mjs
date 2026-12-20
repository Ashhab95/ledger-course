#!/usr/bin/env node
// Writes a small content root in the new lesson format (CLAUDE.md "INTUITION FIRST"): a reading-only lesson 00 and a
// format-3 lesson 01, so the app, the validator, render-check, pane-check and the PDF tool can be exercised on the
// format before real lessons exist in it.
//
//   node course/tools/make-format3-fixture.mjs --out <dir>
//   LEDGER_CONTENT_DIR=<dir> npm run server            (or: node course/tools/validate-content.mjs --content <dir>)
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const i = process.argv.indexOf('--out');
if (i < 0 || !process.argv[i + 1]) { console.error('usage: node course/tools/make-format3-fixture.mjs --out <dir>'); process.exit(2); }
const out = path.resolve(process.argv[i + 1]);
const real = path.join(ROOT, 'course', 'content');
const fig = (o) => '```diagram\n' + JSON.stringify(o, null, 2) + '\n```';
const tail = `
## Takeaways

1. A build tool turns a folder of source files into something that runs, the same way every time.
2. Maven stands beside the stack: it assembles the application and is gone when the application runs.
3. Everything this lesson named but did not explain is listed under "Parked for later", with the lesson that picks it up.

## Suggested reading

- [Maven — What is Maven?](https://maven.apache.org/what-is-maven.html): the two-page answer this lesson follows.
- [Spring Boot — Developing your first application](https://docs.spring.io/spring-boot/tutorial/first-application/index.html): the same first run, in the reference documentation's words.
`;
const fm = (id, slug, title, extra) => `---\nid: "${id}"\nslug: "${slug}"\ntitle: ${JSON.stringify(title)}\nphase: 1\nminutes: 30\nformat: 3\nconcepts:\n  - { name: "Maven — What is Maven?", url: "https://maven.apache.org/what-is-maven.html" }\n  - { name: "Spring Boot — First application", url: "https://docs.spring.io/spring-boot/tutorial/first-application/index.html" }\nprereqs: []\n${extra}---\n`;
const p = (...s) => s.join(' ');

const realCur = JSON.parse(readFileSync(path.join(real, 'curriculum.json'), 'utf8'));
const L = (id) => realCur.lessons[id] ?? { slug: `${id}-fixture`, title: `Lesson ${id}` };
const lesson00 = fm('00', L('00').slug, L('00').title, 'task: none\nfigures: 3\ndeferred:\n  - { what: "what a `pom.xml` says", where: "lesson 01" }\n  - { what: "how Spring decides which objects to create", where: "lesson 02" }\n') + `
${p('You are going to build one application, a small bank called Ledger, and by the end it will take a click in a browser all the way down to a database and back.', 'This first lesson builds nothing. It draws the map you will use for the rest of the course, so that every later lesson can say: you are here.')}

${fig({ type: 'map', view: 'stack', figure: '0.1', caption: 'What sits on what: your code runs on Spring Boot, which runs on Spring Framework, libraries and the JVM.', look: 'Look at Maven: it stands beside the stack. It builds the application and is not part of it when it runs.' })}

## A stack: each layer stands on the one below

${p('Think of a restaurant. The cook is what you came for, but the cook stands in a kitchen somebody else built, on a floor somebody else laid, in a building somebody else wired.', 'Software is stacked the same way. The part you write is thin, and it only works because of what is underneath it.', 'In Ledger the part you write is the bank: accounts, deposits and transfers. Under it sits Spring Boot, which starts the program and gives it a web server.', 'Under that sits Spring Framework, which creates the objects your code is made of and hands them to each other.', 'Under that sit libraries, ready-made code packed in files, and under everything sits the Java virtual machine, the program that actually runs Java.')}

${p('You do not need to know what any of these layers does in detail yet. You only need the order, because every lesson from here on teaches one layer and names its neighbours.')}

## The path of a click

${p('The stack says what stands on what. A second picture says what happens when someone uses the bank.', 'A person clicks Send in a browser. The click becomes a request that travels to the server, passes a guard, reaches the code that decides what to do, and ends at the database, where the money is recorded.', 'Then the answer travels back the same way.')}

${fig({ type: 'map', view: 'click-path', builtThrough: '00', figure: '0.2', caption: 'The path of one click through Ledger; today none of it is built, so every part is dashed.', look: 'Look at the browser: it is the only solid box, because it is the only part that exists before you write anything.' })}

${p('Every dashed box becomes solid in some later lesson. When a lesson starts, it shows this picture again with one box in crimson, and that box is the lesson.')}

## Where the files live

${p('The third picture is the folder you will work in. One folder holds three applications and the contract between them.')}

${fig({ type: 'map', view: 'workspace', figure: '0.3', caption: 'One repository holds the Angular application, the Spring application, a small Express service and the contract they share.', look: 'Look at the contract in the middle: two of the boxes are generated from it, so they can never disagree with each other.' })}

:::keyidea Three pictures, one application
The stack says what stands on what. The path says what happens to a click. The workspace says where the files are. They are three views of the same bank, and every lesson points at one of them.
:::
${tail}`;

const lesson01 = fm('01', L('01').slug, L('01').title, 'figures: 2\nfiles:\n  - "apps/ledger-api/pom.xml"\ndeferred:\n  - { what: "the `<parent>` block and `<relativePath/>`", where: "lesson 02" }\n  - { what: "what `-q` and the other flags of `./mvnw` do", where: "lesson 02" }\n') + `
${p('So far Ledger is a map and an empty folder. This lesson gets a web server running in that folder and answering a request, before explaining how any of it works.', 'What you add today is the build tool, Maven, which is the box beside the stack.')}

${fig({ type: 'map', view: 'stack', highlight: 'maven', builtThrough: '01', figure: '1.1', caption: 'This lesson adds Maven, the tool beside the stack that assembles the application.', look: 'Look at the dashed layers: Maven is about to fetch and assemble them, and none of them is yours yet.' })}

## What a build tool is

${p('A Java program is not one file. It is your files, plus hundreds of files other people wrote, plus the steps that turn all of it into something that runs.', 'You could do those steps by hand: download each file, put it in the right folder, run the compiler with the right list. You would do it differently every time, and so would everyone else on the team.', 'A **build tool** is a program that does those steps for you, the same way every time, from a description you write once.')}

${p('If you have used Python you have met this idea in pieces. A `pyproject.toml` describes the project and `pip` fetches what it needs. Maven is both of those in one tool, for Java.')}

:::keyidea A build tool reads a description and does the same steps every time
You describe the project once. The tool fetches what the project needs, compiles it, tests it and packs it, and it does so identically on every machine.
:::

## Run it first

${p('Before any anatomy, watch it work. The command below starts the server. Treat the whole line as the way to start Ledger, the way `public static void main(String[] args)` was the way to start your first Java program; lesson 02 comes back to each part of it.')}

\`\`\`bash
./mvnw -q -pl ledger-app spring-boot:run
\`\`\`

${p('When the log stops scrolling, the server is listening. Ask it something from a second terminal.')}

\`\`\`terminal
$ curl -s localhost:8080/api/health
{"status":"UP"}
\`\`\`

${fig({ type: 'boxes', figure: '1.2', width: 470, caption: 'One command starts the server; one request proves it is running.', look: 'Look at the arrow back: the answer came from a program you did not write a line of yet.', legend: [{ role: 'build', label: 'build tool' }, { role: 'backend', label: 'the running server' }], nodes: [{ id: 'you', label: 'your terminal', role: 'neutral', x: 10, y: 20, w: 110, h: 40 }, { id: 'mvn', label: 'Maven', role: 'build', x: 185, y: 20, w: 100, h: 40 }, { id: 'app', label: 'Ledger server', role: 'backend', x: 355, y: 20, w: 110, h: 40 }], edges: [{ from: 'you', to: 'mvn', label: 'run' }, { from: 'mvn', to: 'app', label: 'starts' }] })}

:::yourturn Who answered?
The reply \`{"status":"UP"}\` came back from port 8080. Which box of Figure 1.1 produced it: Maven, Spring Boot, or your code?
---
Spring Boot. Maven assembled and started the program and then only waited; the program that listens on port 8080 and answers is the Spring Boot application. Your code is not involved yet, because you have not written any.
:::

:::tryit Stop it and ask again
**Predict first.** Press Ctrl+C in the first terminal, then repeat the \`curl\` command. What will it print?

**Where to look.** The second terminal: \`curl\` reports that it could not connect, because nothing is listening on port 8080 any more.
:::

## Your task

:::recipe Get the server running
1. In \`apps/ledger-api\`, run \`./mvnw -q -pl ledger-app spring-boot:run\`. It starts the server.
2. In a second terminal, run \`curl -s localhost:8080/api/health\`. It asks the server whether it is up.
3. Press **Check my work** in the course app.
:::
${tail}`;

mkdirSync(path.join(out, '_shared'), { recursive: true });
cpSync(path.join(real, '_shared', 'map.json'), path.join(out, '_shared', 'map.json'));
// the real curriculum (so the map's lesson numbers and the reading order are the real ones); only lessons 00 and 01 are written here
const cur = JSON.parse(readFileSync(path.join(real, 'curriculum.json'), 'utf8'));
for (const id of ['00', '01']) if (!cur.lessons[id]) { console.error(`curriculum.json has no lesson ${id} yet`); process.exit(1); }
cur.lessons['00'].code = false;
writeFileSync(path.join(out, 'curriculum.json'), JSON.stringify(cur, null, 2));
const donorDir = readdirSync(path.join(real, 'lessons')).map((d) => path.join(real, 'lessons', d)).find((d) => { try { return JSON.parse(readFileSync(path.join(d, 'quiz.json'), 'utf8')).length >= 3 && readFileSync(path.join(d, 'hints.json'), 'utf8').length > 10; } catch { return false; } });
const quiz = JSON.parse(readFileSync(path.join(donorDir, 'quiz.json'), 'utf8'));
for (const [id, slug, md] of [['00', L('00').slug, lesson00], ['01', L('01').slug, lesson01]]) {
  const dir = path.join(out, 'lessons', slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'lesson.md'), md);
  if (id === '01') {
    writeFileSync(path.join(dir, 'quiz.json'), JSON.stringify(quiz.map((q, n) => ({ ...q, id: `${id}-q${n + 1}` })), null, 2));
    cpSync(path.join(donorDir, 'hints.json'), path.join(dir, 'hints.json'));
    writeFileSync(path.join(dir, 'checks.json'), JSON.stringify({ checks: [{ id: 'always', title: 'The fixture check passes', cwd: '.', cmd: 'true', timeoutSec: 10 }] }, null, 2));
  }
}
console.log(`Format-3 fixture written to ${out}\n  validate:  node course/tools/validate-content.mjs --content "${out}" --skip-links\n  serve:     LEDGER_CONTENT_DIR="${out}" LEDGER_PORT=4320 npm run server`);
