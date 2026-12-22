---
id: "15"
slug: "15-components-and-templates"
title: "Standalone components and templates"
phase: 3
minutes: 110
format: 3
concepts:
  - { name: "Angular — What is Angular?", url: "https://angular.dev/overview" }
  - { name: "Angular — Components (essentials)", url: "https://angular.dev/essentials/components" }
  - { name: "Angular — Anatomy of a component", url: "https://angular.dev/guide/components" }
  - { name: "Angular — Accepting data with input properties", url: "https://angular.dev/guide/components/inputs" }
  - { name: "Angular — Binding dynamic text, properties and attributes", url: "https://angular.dev/guide/templates/binding" }
  - { name: "Angular — Control flow (@if, @for, track)", url: "https://angular.dev/guide/templates/control-flow" }
  - { name: "TypeScript — TypeScript for the new programmer", url: "https://www.typescriptlang.org/docs/handbook/typescript-from-scratch.html" }
files:
  - "apps/ledger-web/src/app/accounts/account.ts"
  - "apps/ledger-web/src/app/accounts/account-card.ts"
  - "apps/ledger-web/src/app/accounts/account-card.html"
  - "apps/ledger-web/src/app/accounts/account-card.css"
  - "apps/ledger-web/src/app/accounts/account-list.ts"
  - "apps/ledger-web/src/app/accounts/account-list.html"
  - "apps/ledger-web/src/app/app.ts"
  - "apps/ledger-web/src/app/app.html"
  - "apps/ledger-web/src/styles.css"
prereqs: ["14"]
figures: 10
deferred:
  - { what: "signals: why an input is read by calling it, what `computed` really does, and what makes the screen redraw when data changes", where: "lesson 16" }
  - { what: "`app.config.ts` and the providers listed in it", where: "lesson 16" }
  - { what: "clicks and other events: how a card tells its parent it was chosen", where: "lesson 16" }
  - { what: "`:host` and how a component's styles stay inside it", where: "lesson 16" }
  - { what: "`project.json`: how Nx knows what `serve`, `build` and `test` mean for `ledger-web`", where: "lesson 17" }
  - { what: "fetching the real accounts from the server instead of a hard-coded list", where: "lesson 17" }
  - { what: "`app.routes.ts`, `<router-outlet>`, and why every address on port 4200 answers with the same page", where: "lesson 18" }
  - { what: "test files: `TestBed`, the fixture, `whenStable`, and writing your own specs", where: "lesson 22" }
  - { what: "Nx itself: projects, tasks, and its cache", where: "lesson 32" }
---

Fourteen lessons built everything behind the glass. Ledger's server lists accounts, takes deposits, moves 40.00 from Alice to Bob even when forty transfers collide, and pages through the history, and every bit of it is visible only to `curl`, as JSON on port 8080. The lobby counter, the part Alice actually sees, has been a name on the map since lesson 00. This lesson builds it. At the end, a page in your browser shows one card per account with the owner's name and balance, and a "Low balance" badge on Carol's card. The accounts come from a list typed into the page for now; lesson 17 connects the counter to window 8080.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "angular",
  "builtThrough": "15",
  "figure": "15.1",
  "caption": "Phase 3 starts at the top of the click path: after this lesson the Angular app in the browser, the lobby counter, is real.",
  "look": "Look at the arrow under the crimson box. It is still dashed: the counter you build today does not yet send a single slip to the server. Lesson 17 makes that arrow solid."
}
```

Figure 15.1 is lesson 00's second standing picture, the path of one click. Phases 1 and 2 built every box from the security check down. This lesson and the next five build the box at the top. Everything you write in phase 3 runs inside Alice's browser, on her computer, not on the server.

## Run it first: the counter as it stands

Your copy of Ledger already contains a frontend. When the workspace was created, a tool generated a starter Angular application in `apps/ledger-web`, and nobody has touched it since. Start it before reading anything about it.

Press **Start lesson** in the Build tab, so the files this lesson adds arrive in `practice/`. Then, in a terminal in `practice/`:

```bash
npx nx serve ledger-web
```

Treat the whole line as "start the frontend", the way lesson 01's Maven command meant "start the server". Two words in it are worth one sentence each:

- `npx` runs a tool that is installed inside this folder rather than on the whole machine, the way Python can run a tool that lives inside your virtual environment. The tools sit in a folder called `node_modules`, which npm (lesson 00's pip for JavaScript) filled when the course was set up.
- Nx, the tool lesson 00 named, looks after the several projects in this folder. The words after it ask Nx to run the "serve" job of the project called `ledger-web`. How Nx knows what that job is waits for lesson 17, and Nx itself for lesson 32.

After a second or two the terminal stops scrolling and prints, among other lines:

```terminal
Application bundle generation complete. [0.796 seconds]
Watch mode enabled. Watching for file changes...
  ➜  Local:   http://localhost:4200/
```

Open `http://localhost:4200/` in your browser. You see a page that says **Welcome ledger-web**, with links to Nx's documentation. It is the generator's placeholder, and replacing it is this lesson's task.

What you started is a **development server**: a program that holds port 4200, prepares the frontend's files, and hands them to any browser that asks. It is the counter's own door, 4200, next to the server's window 8080. Like lesson 01's server it keeps running until you press Ctrl+C, and it watches the files: save a change and it rebuilds and tells the browser to update.

:::tryit Change the counter while it runs
**Predict first.** Keep the development server running. Open `apps/ledger-web/src/app/app.html`, which holds two lines, and replace its whole content with:

```html
<main class="shell">
  <h1>Ledger</h1>
</main>
```

Save. Before you look at the browser: will you need to reload the page? Will the terminal say anything?

**Where to look.** The browser updates by itself and shows one heading, "Ledger". The terminal printed these lines (the warning in yellow):

```terminal
Changes detected. Rebuilding...
▲ [WARNING] NG8113: NxWelcome is not used within the template of App
Component update sent to client(s).
```

Keep that warning in mind; the section "Panels inside panels" explains it, and step 7 of the task makes it go away. Leave the new template as it is: the task builds on it.
:::

So there is a program in your browser, built from files in `apps/ledger-web`, that redraws itself when a file changes. The next sections say what that program is, what it is made of, and what the browser received to run it.

## What the browser downloads: a single-page application

Start from what you already know about web pages. A page is written in **HTML**, a text format of nested tags (the line you just typed, with h1 in angle brackets, is a heading) that the browser turns into what you see. Its companion, **CSS**, says how those elements look: colours, spacing, borders. In the simplest kind of website, the server sends a complete HTML page for every address: ask for the account list and the server builds the list as HTML and sends it; click an account and the server builds a whole new page. If you have used Flask with Jinja templates, that is how Flask works.

Ledger's frontend does not work like that. Ask the development server for its page with `curl`, which prints exactly what came back, and look at the part between `<body>` and `</body>`:

```terminal
$ curl localhost:4200/
…
  <body>
    <ledger-root></ledger-root>
  <script src="main.js" type="module"></script></body>
</html>
```

The page is empty. Its body holds one tag the browser has never heard of, `<ledger-root>`, and one instruction: fetch the program `main.js` and run it.

**JavaScript** is the one programming language every browser can run, and that file is a JavaScript program. When it runs, it builds everything you saw (the heading, later the cards) inside `<ledger-root>`, and from then on it changes the page in place. The browser never fetches another HTML page.

That is a **single-page application**: one nearly empty HTML page plus a JavaScript program that draws the whole interface inside the browser and redraws it as things change. In the branch picture, Alice walks into the lobby and receives an empty counter frame and a set of building instructions; the counter assembles itself in front of her and rearranges itself as she works, without anyone carrying in a new counter. From lesson 17 on, the only things that travel to the server are slips: requests for data, answered in JSON, exactly the requests you sent with `curl` in phases 1 and 2.

```diagram
{
  "figure": "15.2",
  "type": "sequence",
  "width": 500,
  "caption": "A single-page application arrives in two downloads, an empty page and a program, and after that the program draws everything inside the browser.",
  "look": "Look at step 4, the crimson one: drawing the page happens inside the browser, with no request at all. The development server's whole job ends with its second reply.",
  "legend": [
    { "role": "neutral", "label": "the browser" },
    { "role": "frontend", "label": "the Angular app" },
    { "role": "build", "label": "development server" },
    { "line": "dashed", "label": "a reply" }
  ],
  "actors": [
    { "id": "br", "label": "Browser", "role": "neutral" },
    { "id": "app", "label": "Angular app", "sub": "main.js, running", "role": "frontend" },
    { "id": "dev", "label": "Dev server", "sub": "port 4200", "role": "build" }
  ],
  "messages": [
    { "from": "br", "to": "dev", "label": "GET /", "mono": true, "step": 1 },
    { "from": "dev", "to": "br", "label": "index.html: empty", "style": "dashed" },
    { "from": "br", "to": "dev", "label": "GET main.js", "mono": true, "step": 2 },
    { "from": "dev", "to": "br", "label": "the program", "style": "dashed" },
    { "from": "br", "to": "app", "label": "run it", "step": 3 },
    { "from": "app", "to": "app", "label": "draw the page", "step": 4, "style": "accent" }
  ],
  "notes": [{ "over": ["br", "app"], "after": 5, "text": "lesson 17: the app asks :8080 for data" }]
}
```

You can see the same split in what a real build produces. When the frontend is built for release (the task runs this once), the output folder holds four files: `index.html` of 891 bytes, `main-GY5JOHL7.js` of 201 kB, a stylesheet of 253 bytes, and the little icon in the browser tab. The whole counter is that one 201 kB program. (The letters in the file name change with every build; they exist so that a browser never reuses an old copy.)

:::keyidea The counter is a program that runs in the browser
Ledger's frontend is a single-page application: the browser downloads an almost empty HTML page and one JavaScript program, and that program draws and redraws the whole interface on Alice's computer. The server is asked only for data. Everything on the screen is decided in the browser, which is why lesson 00 kept every rule that protects money behind the glass.
:::

## What Angular is

Lesson 00 put two layers on the browser side: your components on top of Angular, on top of the browser. Here is why the middle layer exists.

Suppose you wrote the counter in plain JavaScript. The browser gives you a way to find an element on the page and change it: create a `<div>`, set its text to "Alice", put it inside the list. That works for one card. Now Alice's balance changes. Your code must find her card, find the balance inside it, change the text, and decide whether the "Low balance" badge should now appear or disappear, and if so create it or remove it. Every change of data needs hand-written code that changes the page to match, and every place where you forget leaves the screen showing something that is no longer true. With three cards it is tedious; with a history table, two forms and a total it is where most of the bugs live.

**Angular** removes that work. You describe, once, what a card looks like for any account: a heading with the owner, the balance next to it, and the badge only if the balance is below 10. Angular draws the cards from that description, and when the data changes it works out which parts of the page must change and changes exactly those. In the branch picture, you no longer rebuild the counter by hand each time a number changes; you hand over the design of each panel, and the counter keeps itself in step with the data.

Angular is a framework in exactly lesson 00's sense (Figure 0.4): it calls your code, not the other way round. You never call "draw the card"; you write the card, and Angular decides when to create it, when to redraw it and when to remove it, the way Spring decides when to call a controller.

```diagram
{
  "figure": "15.3",
  "type": "stack",
  "width": 460,
  "caption": "The browser side of Ledger is a three-layer stack: your components on Angular, both running as JavaScript in the browser.",
  "look": "Look at the note beside Angular: the compiler and the development server prepare the program and are not part of it once it runs, just as Maven builds the server and is gone when it runs.",
  "legend": [
    { "role": "frontend", "label": "the frontend" },
    { "role": "neutral", "label": "the browser" }
  ],
  "layers": [
    { "id": "comp", "label": "Your components", "sub": "the account card · the account list", "role": "frontend", "accent": true },
    { "id": "ng", "label": "Angular", "sub": "creates components, draws them, keeps them in step", "role": "frontend" },
    { "id": "br", "label": "The browser", "sub": "runs JavaScript, shows HTML", "role": "neutral" }
  ],
  "side": [
    { "layer": "ng", "text": "built by the Angular compiler, started by Nx" }
  ]
}
```

Angular describes itself in one line: "Angular is a web framework that empowers developers to build fast, reliable applications that users love." The useful part for you is the word framework. Ledger uses Angular 22, the current major version.

## TypeScript: JavaScript with types the compiler checks

The browser runs JavaScript, but you will not write JavaScript. Ledger's frontend is written in **TypeScript**: JavaScript with type annotations added, which a compiler checks and then removes, so that what reaches the browser is plain JavaScript.

If you come from Python, you know the idea from type hints. `def owner(account: Account) -> str` says what the function expects; mypy can check it, and Python ignores it at run time. TypeScript is the same idea with one difference that matters a great deal here: the check is not optional. If a type is wrong, the build fails and no program reaches the browser. JavaScript itself would happily run code that reads a field that does not exist, and show `undefined` on Alice's screen.

Here is the first TypeScript file of the frontend, and the only piece of TypeScript syntax this section needs:

```ts apps/ledger-web/src/app/accounts/account.ts
/**
 * One bank account as the Ledger API returns it (`GET /api/accounts` → `AccountResponse[]`).
 * `balance` is a string on purpose: JSON numbers are floats, and "100.10" must stay exactly "100.10".
 */
export interface Account {
  id: number;
  ownerName: string;
  balance: string;
  openedAt: string;
}
```

An **interface** in TypeScript describes the shape of an object: which fields it has and of which type, each written `name: type`. It is close to a Python TypedDict.

It is not a class: nothing is constructed from it, and it disappears completely when the code is compiled. It exists so that the compiler can check every place that uses an account.

`export` makes the name available to other files, which bring it in with `import { Account } from './account'`, the same idea as Python's from-import.

The four fields are the four fields of the JSON that lesson 04's account list sends for each account. Look at `balance: string`. Lesson 50 decided that money travels as a JSON string, "100.00" in quotes, because a JSON number is a binary floating-point number and 100.10 cannot be stored exactly in one. The interface copies that decision: on the counter, a balance is the text the server sent. (In phase 4 this interface is generated from the contract instead of being copied by hand.)

```diagram
{
  "figure": "15.4",
  "type": "boxes",
  "width": 520,
  "caption": "The Angular compiler reads your TypeScript and your templates, checks them, and writes plain JavaScript without a single type in it.",
  "look": "Look at the dashed arrow to the red box: when a check fails, no JavaScript is written at all, so a type mistake can never reach Alice's screen.",
  "legend": [
    { "role": "frontend", "label": "the frontend's code" },
    { "role": "build", "label": "build tool" },
    { "role": "failure", "label": "a build error" },
    { "line": "dashed", "label": "only when a check fails" }
  ],
  "nodes": [
    { "id": "ts", "label": "account-card.ts", "sub": "with types", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 140, "h": 44 },
    { "id": "html", "label": "account-card.html", "sub": "the template", "role": "frontend", "mono": true, "x": 0, "y": 100, "w": 140, "h": 44 },
    { "id": "cmp", "label": "Angular compiler", "sub": "checks everything", "role": "build", "accent": true, "x": 215, "y": 47, "w": 125, "h": 50 },
    { "id": "js", "label": "main-….js", "sub": "plain JavaScript", "role": "frontend", "mono": true, "x": 415, "y": 47, "w": 105, "h": 50 },
    { "id": "err", "label": "build error", "sub": "nothing is written", "role": "failure", "x": 215, "y": 165, "w": 125, "h": 44 }
  ],
  "edges": [
    { "from": "ts", "to": "cmp", "label": "read" },
    { "from": "html", "to": "cmp", "label": "read" },
    { "from": "cmp", "to": "js", "label": "writes" },
    { "from": "cmp", "to": "err", "style": "dashed" }
  ]
}
```

We checked the "removes the types" claim on the real build. The word interface does not occur anywhere in the 201 kB `main-….js`, but Alice's account does, as plain data: `ownerName:"Alice",balance:"100.00"`.

You will meet a few more pieces of TypeScript syntax in the component files below, and each is explained where it appears. The rest of the language (unions, generics in depth, the many ways to declare things) is lookup: when you need it, ask your assistant or read the handbook linked at the end.

:::trap A TypeScript type is not checked when the program runs
The compiler checks what your code says about the data; it cannot check what the server actually sends. If lesson 04's controller were changed to send `owner` instead of `ownerName`, every file here would still compile, and the card would show an empty name. Types protect you from your own mistakes, not from a server that changed. Phase 4 closes that gap with a contract that both sides are generated from.
:::

## Where the Angular app lives

The workspace you have worked in since lesson 01 holds several projects side by side. You have spent fourteen lessons in `apps/ledger-api`. The frontend is its neighbour.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "web",
  "builtThrough": "15",
  "figure": "15.5",
  "caption": "The frontend is its own project in the workspace, `apps/ledger-web`, beside the server you have built so far.",
  "look": "Look at what does not connect the two: no folder of the frontend sits inside the server's, and nothing in today's frontend refers to the server's code. They meet only over HTTP, from lesson 17."
}
```

Inside `apps/ledger-web`, nearly everything you will touch is under `src/app`. Figure 15.6 shows the files that exist after this lesson.

```diagram
{
  "figure": "15.6",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "caption": "The frontend's folder: a few files that start the app, and under `src/app` the components, with today's work in `accounts`.",
  "look": "Look at `index.html` and `main.ts`: they are the empty frame and the line that starts Angular in it. Everything you write goes under `app`, and today all of it goes in `accounts`.",
  "legend": [
    { "role": "frontend", "label": "frontend code" },
    { "role": "infra", "label": "folders" }
  ],
  "root": { "label": "ledger-web/src", "role": "infra", "mono": true, "children": [
    { "label": "index.html", "sub": "the empty page", "role": "frontend", "mono": true },
    { "label": "main.ts", "sub": "starts Angular", "role": "frontend", "mono": true },
    { "label": "styles.css", "sub": "page-wide", "role": "frontend", "mono": true },
    { "label": "app", "role": "infra", "mono": true, "children": [
      { "label": "app.ts", "sub": "+ app.html", "role": "frontend", "mono": true },
      { "label": "accounts", "sub": "new today", "role": "frontend", "mono": true, "accent": true }
    ] }
  ] }
}
```

`main.ts` is the frontend's `main` method, and it is one line long:

```ts apps/ledger-web/src/main.ts (given)
bootstrapApplication(App, appConfig).catch((err) => console.error(err));
```

Read it as lesson 01 read the line in `LedgerApplication`: "start the framework from this class". `App` is the first component, the one Angular puts into the empty tag of `index.html`.

`appConfig`, from the file `app.config.ts`, is the app's setup list, which lesson 16 opens. The rest of the line prints any start-up error to the browser's console.

The same folder also holds `app.routes.ts`, which the generator wrote and which you leave alone until lesson 18.

Beside the src folder, `project.json` is the file in which Nx records what serving, building and testing mean for this project; lesson 17 makes your first edit to it.

## What a component is

Look at the counter you want: a heading, then three cards that look alike, each with a name, a balance and sometimes a badge. You would not describe that page as one long piece of HTML with three copies of the card in it. You would describe a card once and say "one of these per account".

That is the idea of a **component**: a reusable piece of the screen that has its own look and its own code. In the branch picture, the counter is assembled from panels: an account panel, a list panel that holds account panels, later a transfer-form panel. Each panel has a face, what Alice sees, and wiring behind it, the code that decides what the face shows. You build a panel once and put as many of them on the counter as you need.

An Angular component is three files and one label that ties them together:

- a **template**, an HTML file that describes what the component looks like;
- a **class**, a TypeScript class holding the data the template shows and the rules that decide it;
- optionally a stylesheet, CSS that applies to this component only;
- and on the class, `@Component({…})`, which names the files and gives the component its **selector**, the tag that other templates write to place one.

Angular's own guide lists the same parts: "A `@Component` decorator that contains some configuration used by Angular", "An HTML template that controls what renders into the DOM", "A CSS selector that defines how the component is used in HTML", and "A TypeScript class with behaviors". (The DOM is the browser's live tree of the elements on the page, the thing `main.js` builds inside `<ledger-root>`.)

You have already met one component. The files `app.ts` and `app.html` are the component `App`, whose selector is the empty tag in `index.html`: that tag is where it goes. You edited its template in the Try-it above.

```diagram
{
  "figure": "15.7",
  "type": "boxes",
  "width": 520,
  "caption": "A component is a class and a template (and optionally a stylesheet), tied together by `@Component`, which also gives it the tag other templates use to place it.",
  "look": "Look at the bottom-right box: the selector is how the component gets onto the page. Nobody calls `new AccountCard()`; a parent's template writes the tag, and Angular creates the component there.",
  "legend": [
    { "role": "frontend", "label": "part of the component" }
  ],
  "nodes": [
    { "id": "cls", "label": "account-card.ts", "sub": "the class: data, rules", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 190, "h": 44 },
    { "id": "tpl", "label": "account-card.html", "sub": "the template: the face", "role": "frontend", "mono": true, "x": 0, "y": 90, "w": 190, "h": 44 },
    { "id": "css", "label": "account-card.css", "sub": "its own styles", "role": "frontend", "mono": true, "x": 0, "y": 180, "w": 190, "h": 44 },
    { "id": "dec", "label": "@Component({…})", "sub": "on the class", "role": "frontend", "mono": true, "accent": true, "x": 320, "y": 90, "w": 190, "h": 44 },
    { "id": "tag", "label": "<ledger-account-card>", "sub": "written in a parent", "role": "frontend", "mono": true, "x": 320, "y": 180, "w": 190, "h": 44 }
  ],
  "edges": [
    { "from": "dec", "to": "cls", "label": "labels" },
    { "from": "dec", "to": "tpl", "label": "templateUrl", "mono": true },
    { "from": "dec", "to": "css", "label": "styleUrl", "mono": true },
    { "from": "dec", "to": "tag", "label": "selector", "mono": true }
  ]
}
```

A word on `@Component`. Lesson 01 compared a Java annotation with a Python decorator and said they differ: a Python decorator is a function that runs, a Java annotation is a passive label. TypeScript's `@Component` is technically a decorator in the Python sense, but you can treat it as lesson 01's label: it carries information that the Angular compiler reads at build time to learn what the class is.

### The account card

Here is the card. First the class:

```ts apps/ledger-web/src/app/accounts/account-card.ts
import { Component, computed, input } from '@angular/core';
import { Account } from './account';

@Component({
  selector: 'ledger-account-card',
  templateUrl: './account-card.html',
  styleUrl: './account-card.css',
})
export class AccountCard {
  /** The account to show. Required: a parent that forgets `[account]` gets a compile error, not a blank card. */
  readonly account = input.required<Account>();

  /** Derived state lives in a computed, so the template never repeats the rule. Money is a string → Number() first. */
  protected readonly lowBalance = computed(() => Number(this.account().balance) < 10);
}
```

Read it in two bands. The top band, the `@Component` block, is the label of Figure 15.7: the card's tag is `ledger-account-card` and its face and styles are in the two files next to it. (Every tag in Ledger starts with `ledger-`, a naming rule of the project, so that Ledger's tags never collide with anyone else's.)

The bottom band is the class, and it has two fields.

`account` is how the card receives the account it shows. A card does not fetch or choose its account; whoever places the card hands one in. A field that a parent fills in this way is an **input**.

`input.required<Account>()` declares an input that must be filled. The part in angle brackets says what type of value it holds, as list[Account] does in a Python type hint.

`readonly` means the field itself is never reassigned, which the compiler enforces.

An input has one surprise: you read its value by calling it, `this.account()`, with brackets, not `this.account`. (TypeScript writes this where Python writes self.) The input is a small box that holds the account, and calling the box gives you what is inside. Lesson 16 explains why Angular uses boxes (they let it notice when the value changes); for today, remember the brackets.

`lowBalance` is the bank's display rule, "a balance below 10 gets a badge", written once. `computed(…)` makes a value that is worked out from other values, here from the account, and worked out again whenever the account changes. Lesson 16 says exactly how; today it is "a value that keeps itself up to date".

What is inside the brackets is an **arrow function**, TypeScript's way of writing a small function without a name: `() => x < 10` is a Python lambda that returns x < 10. (The one-line `main.ts` above had one too; that is what the round brackets and the arrow in its last part were.)

`Number(…)` turns the balance text "7.50" into the number 7.5, because a string cannot be compared with 10.

`protected` means "for this component and its template only".

Then the template:

```html apps/ledger-web/src/app/accounts/account-card.html
<article class="card">
  <h3 class="owner">{{ account().ownerName }}</h3>
  <p class="balance">{{ account().balance }}</p>
  @if (lowBalance()) {
    <span class="badge">Low balance</span>
  }
</article>
```

It is HTML with two additions, and both read the class's fields.

Double braces are **interpolation**: "put the value of this expression here, as text". `{{ account().ownerName }}` puts the owner's name in the heading. If you have seen Jinja templates in Flask, the braces look the same; the difference is that Angular checks the expression against the class at build time, as Figure 15.4 showed.

`@if (…) { … }` shows the part inside its braces only while the condition is true. Here the badge exists only for an account whose `lowBalance()` is true. Note that `lowBalance` is also read with brackets: it is a box of the same kind as the input.

The class names in the template (card, owner, balance, badge) are ordinary CSS class names that the stylesheet uses. The given tests look for the class `badge`, so keep that one exactly. The stylesheet itself is given in the task; CSS is lookup in this course.

:::keyidea A template describes the card for any account
`account-card.html` is not a list of steps that build a card. It says what a card looks like for whatever account it is given, and Angular applies that description to draw the card, and applies it again whenever a value the template reads changes. You describe the screen as a function of the data; Angular keeps the two in step.
:::

:::worked Three accounts, one rule
Alice has 100.00, Bob 50.00 and Carol 7.50. Each gets a card. Which cards show the badge?

**Solution.** Each card has its own `account` and its own `lowBalance`. Follow one row at a time:

| Card | `account().balance` | `Number(…)` | `< 10` | Badge |
|---|---|---|---|---|
| Alice | `"100.00"` | 100 | false | no |
| Bob | `"50.00"` | 50 | false | no |
| Carol | `"7.50"` | 7.5 | true | yes |

No line of code mentions Carol. The rule is written once, and each card applies it to its own account. The given test does the same at the edges: a card at `"5.00"` must show a badge containing "Low balance", a card at `"10.00"` must not.
:::

:::trap account is not account()
`account` is the box; `account()` is the account inside it. Leave out the brackets in the template, `{{ account.ownerName }}`, and the build stops with the first error below: the compiler is telling you that the box has no owner name. Leave out the conversion in the class, comparing the balance text with 10 directly, and it stops with the second.

```terminal
TS2339: Property 'ownerName' does not exist on type 'InputSignal<Account>'.
TS2365: Operator '<' cannot be applied to types 'string' and 'number'.
```

Both are build errors, never a blank card. Keep the comparison written literally as `< 10`: lesson 22 flips exactly that comparison to prove that your tests notice.
:::

:::yourturn Where is the badge boundary?
For each balance text, say whether the card shows the badge, and why: (a) "9.99" (b) "10" (c) "10.00" (d) "", an empty text, which a buggy server might send.
---
The conversion turns the text into a number first; then the comparison is numeric.

- (a) 9.99 is below 10: badge.
- (b) "10" becomes 10, which is not below 10: no badge.
- (c) 10 again; the trailing zeros disappear in the conversion: no badge.
- (d) An empty text becomes 0 in JavaScript, and 0 is below 10, so the badge appears: an empty balance looks like an empty account. The type of the field cannot rule this case out; only what the server promises to send can, which is the contract of phase 4.
:::

## Panels inside panels: the list, `imports` and the tree

One card is a panel. The counter needs a list panel that holds one card per account, and the root panel, `App`, must hold the list.

The list's class is short, because the list owns no data of its own. It shows whatever accounts it is handed:

```ts apps/ledger-web/src/app/accounts/account-list.ts
import { Component, input } from '@angular/core';
import { Account } from './account';
import { AccountCard } from './account-card';

@Component({
  selector: 'ledger-account-list',
  imports: [AccountCard],
  templateUrl: './account-list.html',
})
export class AccountList {
  /** The accounts to render — the list owns no data, it only displays what its parent hands it. */
  readonly accounts = input.required<Account[]>();
}
```

`Account[]` is TypeScript for "an array of accounts", Python's list[Account].

The new line is `imports: [AccountCard]`. It says: "my template uses the card component". A component's template can use only the components named in its own `imports` list. There is no global list of components that every template sees. That is what **standalone** in this lesson's title means: each component states for itself what its template uses, and Angular has worked this way by default since version 19.

So the card needs two kinds of import, and they do different jobs. The `import { AccountCard } from './account-card'` line at the top is TypeScript's: it makes the class name usable in this file. The `imports: [AccountCard]` entry is Angular's: it makes the card's tag usable in this component's template. You need both.

This explains the warning from the Try-it. `App` still has `NxWelcome` in its `imports`, and after your edit its template no longer writes the welcome tag, so the compiler said `NG8113: NxWelcome is not used within the template of App`. A warning, not an error: an unused entry costs only size.

The list's template places the cards:

```html apps/ledger-web/src/app/accounts/account-list.html
<section class="account-list">
  @for (account of accounts(); track account.id) {
    <ledger-account-card [account]="account" />
  } @empty {
    <p class="empty">No accounts yet.</p>
  }
</section>
```

`@for (account of accounts(); …) { … }` repeats its block once per element of the array, like a Python for loop in a template; inside the block, the name account means the current element. The part after the semicolon is the subject of the next section.

`@empty { … }` is shown instead when the array is empty.

`[account]="account"` is a **property binding**: square brackets around a name mean "set this input of the child to the value of the expression on the right". It is how the account of this round of the loop reaches the card's `account` input. On the left is the card's input; on the right, the loop variable. Square brackets carry data down, from parent to child, and only down.

Last, the root component holds the accounts for now and places the list:

```ts apps/ledger-web/src/app/app.ts
import { Component } from '@angular/core';
import { Account } from './accounts/account';
import { AccountList } from './accounts/account-list';

@Component({
  imports: [AccountList],
  selector: 'ledger-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  /** Hard-coded for now; lesson 17 replaces this array with a call to the real API. */
  protected readonly accounts: Account[] = [
    { id: 1, ownerName: 'Alice', balance: '100.00', openedAt: '2026-01-15T10:00:00Z' },
    { id: 2, ownerName: 'Bob', balance: '50.00', openedAt: '2026-01-16T10:00:00Z' },
    { id: 3, ownerName: 'Carol', balance: '7.50', openedAt: '2026-01-17T10:00:00Z' },
  ];
}
```

```html apps/ledger-web/src/app/app.html
<main class="shell">
  <h1>Ledger</h1>
  <ledger-account-list [accounts]="accounts" />
</main>
```

`App`'s imports list now names only the list component; the welcome page and a second entry the generator put there (for the router, lesson 18's subject) are gone, and with them the warning.

The field `accounts: Account[]` has a declared type, and its value is three objects written in braces, which is how TypeScript writes an object (a Python dict literal with unquoted keys).

In `App`'s template the field is a plain value, so it is written without brackets. Inside the list it arrives as an input and is read with brackets.

```diagram
{
  "figure": "15.8",
  "type": "tree",
  "width": 520,
  "caption": "Ledger's first screen is a tree of three levels of components, and data enters each level only through the input written on its connector.",
  "look": "Look at what the cards do not know: none of them knows where its account came from. Today `App` holds a typed-in array; in lesson 17 the server fills it, and `AccountCard` does not change by a single line.",
  "legend": [
    { "role": "frontend", "label": "a component" },
    { "box": "accent", "label": "the card with the badge" }
  ],
  "root": { "label": "App", "sub": "<ledger-root> · owns the array", "role": "frontend", "mono": true, "children": [
    { "label": "AccountList", "sub": "<ledger-account-list>", "role": "frontend", "mono": true, "edge": "[accounts]", "children": [
      { "label": "AccountCard", "sub": "Alice · 100.00", "role": "frontend", "mono": true, "edge": "[account]" },
      { "label": "AccountCard", "sub": "Bob · 50.00", "role": "frontend", "mono": true, "edge": "[account]" },
      { "label": "AccountCard", "sub": "Carol · 7.50 · badge", "role": "frontend", "mono": true, "accent": true, "edge": "[account]" }
    ] }
  ] }
}
```

Figure 15.8 is called the **component tree**: every component on the screen, with each one inside the component whose template placed it. Data flows down the tree through inputs. Why keep the array in `App` and not inside the list? Because a component that only shows what it is handed does not care where the data came from. In lesson 16 the accounts move into a shared store and in lesson 17 they come from the server, and neither the list nor the card changes for either move.

:::worked The binding you forgot
In the list's template, remove the binding `[account]="account"` from the card's tag. What happens, and when?

**Solution.** Nothing reaches the browser. The compiler checks every use of a tag against the class behind it, one step at a time:

| Step | What the compiler finds | Result |
|---|---|---|
| reads `<ledger-account-card />` | the tag is `AccountCard`'s selector, found through `imports` | resolved |
| reads `AccountCard`'s inputs | `account` is required | it needs a binding |
| looks for `[account]` on the tag | none | error |

The build printed `NG8008: Required input 'account' from component AccountCard must be specified`. Angular's inputs guide promises exactly this: "If you try to use a component without specifying all of its required inputs, Angular reports an error at build-time." Put the binding back.
:::

```diagram
{
  "figure": "15.9",
  "type": "panels",
  "width": 520,
  "caption": "The compiler finds a tag only through the `imports` of the component whose template uses it, so removing one entry turns a working card into two build errors.",
  "look": "Look at panel (b): the template has not changed by a character. Only the `imports` entry is missing, and the compiler reports it before anything runs.",
  "legend": [
    { "role": "frontend", "label": "Angular code" },
    { "role": "failure", "label": "build error" },
    { "line": "dashed", "label": "nothing found" }
  ],
  "panels": [
    { "title": "(a) `imports: [AccountCard]`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tpl", "label": "<ledger-account-card>", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 34 },
        { "id": "imp", "label": "imports: [AccountCard]", "role": "frontend", "mono": true, "x": 0, "y": 84, "w": 200, "h": 34 },
        { "id": "ok", "label": "AccountCard", "sub": "compiled into the list", "role": "frontend", "mono": true, "x": 0, "y": 168, "w": 200, "h": 40 }
      ],
      "edges": [ { "from": "tpl", "to": "imp", "label": "looks up" }, { "from": "imp", "to": "ok", "label": "found" } ] } },
    { "title": "(b) `imports: []`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tpl", "label": "<ledger-account-card>", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 34 },
        { "id": "imp", "label": "imports: []", "role": "frontend", "mono": true, "x": 0, "y": 84, "w": 200, "h": 34 },
        { "id": "err", "label": "NG8001 · NG8002", "sub": "not a known element", "role": "failure", "mono": true, "accent": true, "x": 0, "y": 168, "w": 200, "h": 40 }
      ],
      "edges": [ { "from": "tpl", "to": "imp", "label": "looks up" }, { "from": "imp", "to": "err", "label": "nothing", "style": "dashed" } ] } }
  ]
}
```

Drop the card from the list's imports and the build stops with two errors:

```terminal
NG8001: 'ledger-account-card' is not a known element
NG8002: Can't bind to 'account' since it isn't a known property of 'ledger-account-card'
```

Codes that start with NG are Angular's own error numbers; search for the code and you find its page in the documentation.

:::yourturn What does App import?
(a) `App`'s template creates the list, and through it three cards. Should `App`'s `imports` contain `AccountCard`? (b) What would you see with `imports: []` in `App`?
---
(a) No. `App`'s template writes only the list's tag. The cards are written in the list's template, and the compiler finds them through the list's own imports. Each component imports what its own template uses, nothing more.

(b) The same pair as Figure 15.9(b), one level up: NG8001 says the list's tag is not a known element, and NG8002 says the accounts binding on it is not a known property.
:::

:::tryit With your assistant: a component it wrote
**Predict first.** Ask your assistant for "an Angular component that shows one Ledger account as a card". Before reading the answer, write down the four things this lesson says a Ledger component has: a selector starting with `ledger-`, a template, an input for the account, and the rule `< 10` written once.

**Where to look.** At the class and the template. Answers trained on older Angular often contain one of three older forms:

- an input written `@Input() account!: Account;`, read without brackets;
- a file named `account-card.component.ts`;
- `*ngIf` in the template where this lesson writes the @if block.

All three still work in Angular 22, and this lesson's shape check rejects all three: Ledger uses the current forms. Also check that the card does not fetch its own account; a card that fetches cannot be reused with other data.
:::

## Which card is which: `track`

The loop has one more part, `track account.id`, and the compiler insists on it. Delete it and the build stops:

```terminal
NG5002: @for loop must have a "track" expression
```

The need appears as soon as the data changes. Today the array is typed in and never changes. From lesson 17 on, the list comes from the server, and every reply is a brand-new array of brand-new objects, even when nothing about Alice changed. Angular must decide, for each new object: is this the card I already drew, with perhaps a new balance, or a different account that needs a new card? Redrawing everything would work, but it is slow on a long list, and it throws away anything that lived in the old card, such as where the keyboard cursor was.

The `track` expression is the answer key Angular uses: it names, for each item, the value that says which real thing it is. Picture the panels on the counter with an account number on each. When a new list arrives, Angular matches the new accounts to the existing panels by number. A known number keeps its panel and updates what changed; a new number gets a new panel; a number that vanished loses its panel. For Ledger the right key is the server's id: unique per account, and the same in every reply.

:::worked Reloading with fresh objects
The list shows Alice 100.00, Bob 50.00 and Carol 7.50, then receives new objects: Alice 125.00, Bob 50.00, Dave 20.00 (id 4). Which card elements survive under `track account.id`, and which under `track account`, which compares the objects themselves?

**Solution.** An id compares by value. An object compares by identity, as Python's `is` does, and a new object is never the old one.

| Item | Before | After | `track account.id` | `track account` |
|---|---|---|---|---|
| id 1 | Alice 100.00 | Alice 125.00 | kept, balance text updated | destroyed, re-created |
| id 2 | Bob 50.00 | Bob 50.00 | kept, nothing to do | destroyed, re-created |
| id 3 | Carol 7.50 | (gone) | destroyed | destroyed |
| id 4 | (none) | Dave 20.00 | created | created |

We ran this against the answer key's list, comparing the card elements before and after: `track account.id: cards kept 2, created 1, destroyed 1`, and `track account: cards kept 0, created 3, destroyed 3`. Both screens look the same afterwards; only the work differs.
:::

```diagram
{
  "figure": "15.10",
  "type": "panels",
  "width": 520,
  "caption": "The same reload under two keys: tracking by id keeps the card of every account that is still there, tracking by object throws every card away.",
  "look": "Look at Bob in (b) and (c): nothing about him changed, yet in (c) his card is destroyed and rebuilt, because the object carrying his data is new.",
  "legend": [
    { "role": "frontend", "label": "card kept" },
    { "role": "failure", "label": "card destroyed and re-created" },
    { "box": "dashed", "label": "card created new" }
  ],
  "panels": [
    { "title": "(a) before", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "1 · Alice 100.00", "role": "frontend", "x": 0, "y": 0, "w": 140, "h": 32 },
      { "id": "b", "label": "2 · Bob 50.00", "role": "frontend", "x": 0, "y": 44, "w": 140, "h": 32 },
      { "id": "c", "label": "3 · Carol 7.50", "role": "frontend", "x": 0, "y": 88, "w": 140, "h": 32 }
    ] } },
    { "title": "(b) `track account.id`", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "1 · Alice 125.00", "role": "frontend", "x": 0, "y": 0, "w": 140, "h": 32 },
      { "id": "b", "label": "2 · Bob 50.00", "role": "frontend", "x": 0, "y": 44, "w": 140, "h": 32 },
      { "id": "d", "label": "4 · Dave 20.00", "role": "frontend", "dashed": true, "x": 0, "y": 88, "w": 140, "h": 32 }
    ] } },
    { "title": "(c) `track account`", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "1 · Alice 125.00", "role": "failure", "x": 0, "y": 0, "w": 140, "h": 32 },
      { "id": "b", "label": "2 · Bob 50.00", "role": "failure", "accent": true, "x": 0, "y": 44, "w": 140, "h": 32 },
      { "id": "d", "label": "4 · Dave 20.00", "role": "frontend", "dashed": true, "x": 0, "y": 88, "w": 140, "h": 32 }
    ] } }
  ]
}
```

:::trap A loop index is not an identity
Assistants often write `track $index`, the position in the list, because it silences the error and looks harmless. For the same reload it reported "cards kept 3, created 0, destroyed 0": the card that was Carol's now shows Dave, and anything that lived in it, such as the keyboard focus, now belongs to a different customer. The control-flow guide offers `$index` only "for collections that never change"; its advice for everything else is to "select a property that uniquely identifies each item". In Ledger that is always the id.
:::

## Your task

The given tests come first. Start lesson brings two test files into the accounts folder, one for the card and one for the list. A **spec** is a test file in the frontend: it creates a single component on its own, hands it data the way a parent would, and checks what it drew. How to write one is lesson 22; today you only run them. Together they check four things:

- a card shows the owner and the balance;
- the badge, an element with class badge containing "Low balance", appears at a balance of 5.00 and not at 10.00;
- the list draws one card tag per account;
- an empty list shows text containing "No accounts".

:::recipe Put the accounts on the counter
Work in `practice/`. All paths below are relative to it, and every command runs from `practice/` itself.

1. Press **Start lesson** in the Build tab, if you have not already. This brings in the two spec files and removes the generator's own test of the welcome page.

2. Run this lesson's tests and watch them fail:

   ```bash
   npx nx test ledger-web --include='**/*.lesson-15.spec.ts'
   ```

   This runs only the two specs of this lesson. They fail before running anything, with `Could not resolve "./account-card"`: the files they test do not exist yet.

3. Create `apps/ledger-web/src/app/accounts/account.ts` with the `Account` interface from the section "TypeScript: JavaScript with types the compiler checks". This is the shape of one account, copied from the server's reply.

4. Create the card's class and template in the same folder, exactly as shown in "The account card".

5. Create the card's stylesheet next to them with this content. It is the card's look; it is not checked, but the file must exist, because the component's label names it:

   ```css apps/ledger-web/src/app/accounts/account-card.css
   .card {
     border: 1px solid #d0d4da;
     border-radius: 8px;
     padding: 0.75rem 1rem;
     display: grid;
     grid-template-columns: 1fr auto;
     gap: 0.25rem 1rem;
     align-items: center;
   }

   .owner {
     margin: 0;
     font-size: 1rem;
   }

   .balance {
     margin: 0;
     font-variant-numeric: tabular-nums;
     text-align: right;
   }

   .badge {
     grid-column: 1 / -1;
     justify-self: start;
     font-size: 0.75rem;
     padding: 0.1rem 0.5rem;
     border-radius: 999px;
     background: #ff8a8a;
     color: #15181d;
   }
   ```

6. Create the list: `account-list.ts` and `account-list.html` in the same folder, exactly as shown in "Panels inside panels".

7. Rewire the root component: replace the whole content of `apps/ledger-web/src/app/app.ts` and of `apps/ledger-web/src/app/app.html` with the two listings at the end of "Panels inside panels", then delete the file `apps/ledger-web/src/app/nx-welcome.ts`, the welcome page, which nothing uses any more.

8. Replace the content of `apps/ledger-web/src/styles.css`, the page-wide styles, with this (optional, but the page looks bare without it):

   ```css apps/ledger-web/src/styles.css
   /* Global styles: a readable baseline; components style themselves. */
   :root {
     color-scheme: light;
     font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
     color: #15181d;
     background: #f3f4f6;
   }

   body {
     margin: 0;
   }

   .shell {
     max-width: 48rem;
     margin: 0 auto;
     padding: 1.5rem 1rem;
     display: grid;
     gap: 1rem;
   }

   .account-list {
     display: grid;
     gap: 0.75rem;
   }
   ```

9. Run the tests of step 2 again. Expect `Test Files 2 passed (2)` and `Tests 5 passed (5)`.

10. Look at it. If the development server is not running, start it with `npx nx serve ledger-web`; open `http://localhost:4200/`. You should see the heading "Ledger" and three cards, with the "Low balance" badge on Carol's only. Stop the server with Ctrl+C when you are done.

11. Build the release version once with `npx nx build ledger-web`. This writes the four files of "What the browser downloads" into a folder under dist (for "distribution"); the last lines say the build target ran successfully for the project.

12. Check your work: press **Check my work** at the top of the lesson (or run `npm run check -- 15` in the course folder, the one that contains `practice/`). The checks run this lesson's tests, every test of the frontend, and a shape check: the balance typed as a string, a required input, the literal comparison with 10, the @if and @for blocks with a track key, and the current Angular forms rather than the older ones.
:::

Checked: with the files above, the lesson-15 specs report `Tests 5 passed (5)`, `npx nx build ledger-web` reports `main-….js` at `201.36 kB`, and `npm run check -- 15` passes 3/3.

## Takeaways

1. Ledger's frontend is a single-page application: the browser downloads an almost empty HTML page and one JavaScript program, and that program, built with Angular from TypeScript that the compiler checks and strips of its types, draws the whole counter inside the browser.
2. A component is a reusable panel of the screen: a class with its data and rules, a template that describes its face for any data, and a selector tag by which a parent's template places it; a template can use only the components in its own `imports`.
3. Data flows down the component tree through inputs, bound in square brackets by the parent and read by calling them; the if and for blocks decide what is drawn, and the track key must name the item's real identity, the server's id, so that fresh data updates cards instead of replacing them.

## Suggested reading

- [Angular — Components (essentials)](https://angular.dev/essentials/components): the official two-page version of "What a component is"; its four bullet points are the four boxes of Figure 15.7.
- [Angular — Anatomy of a component](https://angular.dev/guide/components): selectors, `templateUrl` and `styleUrl`, and the standalone default, in more detail than you need today.
- [Angular — Accepting data with input properties](https://angular.dev/guide/components/inputs): inputs, required inputs and the build-time error of the worked example.
- [Angular — Binding dynamic text, properties and attributes](https://angular.dev/guide/templates/binding): interpolation and property binding; a page to look things up in.
- [Angular — Control flow](https://angular.dev/guide/templates/control-flow): the if, for and empty blocks, and how to choose a track expression.
- [TypeScript for the new programmer](https://www.typescriptlang.org/docs/handbook/typescript-from-scratch.html): what TypeScript adds to JavaScript, from zero; read it once, then use the handbook as lookup.
