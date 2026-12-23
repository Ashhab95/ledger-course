# course/tools — content validator (P4 gate)

`validate-content.mjs` is the gate every lesson package must pass before P4 is declared done. It reads the same files the
helper server reads (`course/content/curriculum.json`, `course/content/lessons/NN-slug/{lesson.md,quiz.json,hints.json,checks.json}`),
applies the **same parsing rules** as the server's Markdown pipeline (`course/server/src/markdown.ts`), and runs every
`diagram` fence through the real diagram kit (`course/diagrams`, imported as TypeScript through `tsx`, no build step).

(`screenshots.mjs` and `render-check.mjs` in this folder are the course app's Playwright tools; see the end of this file.)

## Usage

```bash
source scripts/env.sh                                   # Node 24 first on PATH
node course/tools/validate-content.mjs                  # every lesson in curriculum.json that has a lesson.md
node course/tools/validate-content.mjs --lesson 11      # one lesson (also --lesson 11, --lesson 01,02,10)
node course/tools/validate-content.mjs --sample         # course/content/_sample (dev fixture; expected to fail, see below)
node course/tools/validate-content.mjs --skip-links     # no network
node course/tools/validate-content.mjs --json > out.json
```

| Option | Meaning |
|---|---|
| `--lesson NN[,NN…]` | validate only these ids (`sample` = `course/content/_sample`); repeatable |
| `--sample` | shorthand for `--lesson sample` |
| `--skip-links` | do not request external URLs (rule 10) |
| `--refresh-links` | ignore `.course-state/link-cache.json` |
| `--json` | machine-readable output on stdout, nothing else (progress goes to stderr) |
| `--reference <dir>` | answer-key repo (default `$LEDGER_REFERENCE_DIR`, else `./reference`) |
| `--content <dir>` | alternative content root with `curriculum.json` + `lessons/` (fixtures, tests) |
| `--require-all` | lessons without a `lesson.md` fail instead of being listed as "not written yet" |

**Exit codes:** `0` every validated lesson passed (warnings allowed) · `1` at least one lesson has an error · `2` usage/fatal.

Lessons listed in `curriculum.json` whose folder has no `lesson.md` are reported as *not written yet* and counted
separately; they never fail the gate unless `--require-all` is given. The lesson list and the "previous lesson" notion
follow the flattened phase order in `curriculum.json` (43 after 08, 44 after 39), not the numeric id.

## Output

One line per lesson (`✔`/`✘`, error and warning counts, a few stats), then a *Details* block for every lesson with
errors, warnings or notes (`error [rule] message` / `warn [rule] message`), then the link table (failures and warnings
with status and the lessons that use the URL), then a one-line summary. Rules are named `frontmatter`, `structure`,
`callouts`, `diagram`, `placeholders`, `quiz`, `hints`, `checks`, `files`, `links`.

`--json` prints `{ ok, root, reference, options, counts, lessons: [{ id, slug, dir, status, errors[], warnings[], notes[], stats }], links[] }`.

## Rules (errors fail the lesson; warnings never do)

1. **Files** — `lesson.md`, `quiz.json`, `hints.json`, `checks.json` exist and the JSON parses.
2. **Frontmatter (YAML)** — `id` is the quoted lesson id and matches the folder/curriculum (`id: 01` unquoted is a
   number and fails with a hint); `slug` equals the curriculum slug; `title` equals the curriculum title; `phase` is the
   number of the phase that lists the id; `minutes` 20–120; `concepts` ≥ 2 `{ name, url }` with http(s) URLs; `files` ≥ 1;
   `prereqs` are valid lesson ids (warning if a prereq comes later in curriculum order); `figures` equals the number of
   ```` ```diagram ```` fences. Unknown fields warn.
3. **Body structure** — two lesson styles are accepted; the opener decides which rules apply.
   **New style ("prof-notes", CLAUDE.md "PROF-NOTES STYLE")** — any lesson that contains `:::questions`:
   the first non-blank line of the body is `:::questions`; exactly one `:::questions` with exactly 3 numbered items, each
   starting with a bold short title (`1. **Short title.** The question.`); exactly one `:::answers` (after the questions)
   with exactly 3 numbered answers; exactly one `## Takeaways` whose ordered list has exactly 3 items; ≥ 1 section H2;
   ≥ 3 `:::yourturn`, each with a question, a line that is exactly `---` (outside code fences) and a non-empty solution;
   ≥ 1 `:::trap` or `:::gotcha`; ≥ 1 `:::tryit`, and every `:::tryit` contains `**Predict first.**` and
   `**Where to look.**`; ≤ 4 `:::keyidea`; prose word count 1,800–2,600 (code fences, diagram JSON, frontmatter and
   Your-turn solutions excluded). The old required H2s, `:::intuition`, `:::docs` and the single `:::recipe` are NOT
   required. Warnings: fewer than 4 figures; an H2 that is a bare one-word topic label; no italic teaser/moral line; no
   `## Suggested reading` (or one without a link); no `## Your task` (the Task tab shows it) or no `:::recipe` in it;
   untitled `:::keyidea`/`:::worked`/`:::yourturn`/`:::trap`; `## Takeaways` before `:::answers`.
   **Old style** — everything else: one warning `old style — pending prof-notes rewrite`, then the original rules:
   required H2 headings in this order: *The one thing to remember* → *Questions this lesson answers* → ≥ 1 concept section
   → *Your task* → *Where this fits* → *Answers to the opening questions*; exactly one `:::recipe`, ≤ 2 `:::keyidea`,
   ≥ 1 `:::intuition`, ≥ 1 `:::gotcha`/`:::trap`, ≥ 1 `:::docs`; prose word count 700–2600.
   **Both styles** — every opener is one of
   `keyidea|intuition|jargon|definition|gotcha|trap|recipe|worked|docs|questions|answers|yourturn|tryit`, starts at
   column 0, is closed by a line that is exactly `:::`, is not nested and not empty; an H1 warns; `:::docs` without a
   source URL warns. A "word" is a run of letters/digits possibly joined by punctuation, so `pom.xml` is one word.
4. **Diagrams** — each fence parses as JSON and passes the kit's `validateDiagram` (its auto-corrections are reported as
   warnings); additionally `figure` matches `^\d+\.\d+$`, `caption` ≥ 20 chars ending with a period, `look` ≥ 20 chars,
   `type` is one of `boxes|stack|timeline|panels|tree|compare|sequence`, `width` ≤ 560 (561–640 warns, > 640 fails), a
   `legend` is present whenever any element uses a non-`neutral` role or an accent, at most ONE accent in a single figure
   (in `panels`/`compare` the kit allows one per panel/side plus one accent link), node/layer/row/segment/tree/actor
   labels ≤ 40 chars, no placeholder text inside the spec; `renderDiagram` must not throw. **Figure numbers are per
   lesson** (CLAUDE.md "FIGURE AND BOX NUMBERING"): they start with the lesson number (`17.3`; lesson 10 → `43.M`; the
   sample → `0.M`), are unique and increase in reading order — errors in new-style lessons, warnings in old-style ones.
   The step badges, curved edges, self-loops, panel links, `sub` labels and `size: "compact"` documented in
   `course/diagrams/README.md` are all accepted.
5. **Placeholders** — `TODO`, `TBD`, `lorem ipsum`, `FIXME`, `XXX`, `???`, `<placeholder>`, `coming soon` (case-insensitive)
   in `lesson.md` (frontmatter and prose, *not* inside code fences), `quiz.json`, `hints.json`, and diagram specs.
6. **quiz.json** — array of 3–5 questions `{ id: "NN-qK", question, options, multiple: false }`; question ≥ 30 chars
   ending with `?`; 3–4 options `{ text, correct: boolean, explanation ≥ 20 chars }`; exactly one correct; unique ids and
   question texts. Warnings: ids not numbered 1..n, missing `multiple`, duplicate option text.
7. **hints.json** — exactly levels 1, 2, 3 in order (a bare array; `{ hints: [...] }` is accepted with a warning), each
   text ≥ 40 chars, level 3 longer than level 1.
8. **checks.json** — `{ checks: [{ id, title, cwd, cmd, timeoutSec }] }`, ≥ 1 check, unique ids, `cwd` inside the
   practice repo, `timeoutSec` 10–1800; every `$LESSON_DIR/checks/<file>` referenced in a `cmd` exists in the lesson
   folder. `$LEDGER_ROOT/<file>` references that do not exist in this checkout warn.
9. **Files vs answer key** — each `files` entry (after stripping a leading `[module] ` tag, anything after ` (`, and a
   trailing ` [module]` tag; `*` globs allowed) must match a path in `git -C <reference> ls-tree -r --name-only
   lesson-NN-solution` exactly, by path suffix, or as a directory prefix. A missing reference repo or tag is a warning
   (the answer key is P2's gate), a missing file is an error.
10. **Links** — every http(s) URL in `lesson.md` (frontmatter, prose, callout arguments — not code fences), `quiz.json`
    and `hints.json`, de-duplicated without fragments, requested with GET, 15 s timeout, redirects followed, a browser
    User-Agent, concurrency 6, one retry after a network error / 429 / 5xx. 2xx/3xx pass; 404/410 or a network error
    fail; 403/429 (bot walls, rate limits) and any other status warn. Skipped: `localhost`, `127.0.0.1`, `*.local`,
    `example.*`, `ledger.dev` (the course's own fictional problem-type URIs), and URLs containing `<`, `>`, `{`, `}` or
    `NN`. Results are cached in `.course-state/link-cache.json` (24 h for passes, 1 h for anything else).

## Format 3 ("intuition first") — `format: 3` in the frontmatter

CLAUDE.md "INTUITION FIRST" replaces the question cards, the answers panel, the word window and every box and figure
quota. A lesson opts in with `format: 3`; lessons without the field are validated by the rules above, unchanged, until
they are rewritten.

**Errors**

- `:::questions` or `:::answers` present.
- The body does not open with a lead paragraph (it opens with a heading, a box, a list, a table or a figure).
- Not exactly one `## Takeaways` with an ordered list of exactly 3 items; not exactly one `## Suggested reading`, or it
  has no link; no `##` section besides those and "Your task".
- No `## Your task`, or not exactly one `:::recipe` inside it — unless the frontmatter says `task: none` (a reading-only
  lesson such as lesson 00), in which case a `## Your task` section is the error, `files` may be empty, and `quiz.json`,
  `hints.json` and `checks.json` are optional (an empty `checks` list is allowed).
- A `:::yourturn` without the `---` line or without a solution; a `:::tryit` without bold `**Predict first.**` and
  `**Where to look.**`. There is no minimum number of any box.
- Fewer than 400 prose words (a sanity floor; there is no upper limit). The words of `## Your task` are not counted
  here: the summary line prints them separately (`words 4513 + task 612`; JSON: `stats.words`, `stats.taskWords`,
  `stats.totalWords`).
- Figures as before: caption, look, legend when colour carries meaning, one accent per figure or per panel, and numbers
  `NN.M` in reading order.
- `deferred` (the deferral ledger) is not a list of `{ what, where: "lesson NN" | "lookup" }`, or a `where` names a
  lesson that is missing from `curriculum.json`, is this lesson, or comes EARLIER in reading order.

**Warnings**

- More than 6,500 prose words of explanation, not counting `## Your task` (the recipe is steps to follow, not text to
  read): "consider splitting".
- No map figure (```` ```diagram {"type":"map",…} ````), or the first one comes after the first `##` section.
- **Density lint** (`[density]`): a paragraph or list item that introduces more than 2 new inline-code tokens or bold
  terms (first appearance in the lesson; bare numbers and versions do not count), and a sentence that names 3 or more
  command flags on their own (a whole command inside one code span does not count).

**The deferral ledger**

```yaml
deferred:
  - { what: "the `<relativePath/>` line of the parent block", where: "lesson 08" }
  - { what: "what `-pl` and `-am` select", where: "lesson 08" }

  - { what: "the generator's option list", where: "lookup" }
```

Everything a lesson names but parks goes here. The lesson page ends with a "Parked for later" list built from it (each
entry links to the lesson that picks it up) and the PDF prints the same list. `where: "lookup"` is for a detail that no
lesson comes back to (CLAUDE.md, "leave the rest to lookup"): it is listed as "look it up when needed", not as a
promise, and nothing is checked against the curriculum.

**Code fences inside list items.** A fence under a list item is indented to the item's content column, which is 4 or
more spaces from recipe step 10 on (`10. ` is four characters wide). Both the validator and the term scan recognise it
as a fence (`lib/fences.mjs`), so its code is neither counted as words nor listed as new terms.

## terms-first-use.mjs — the cold reader's list

```
npm run terms -- --lesson NN          # first appearances, in reading order
npm run terms -- --lesson NN --all    # every use (· marks a repeat)
npm run terms -- --lesson NN --json
```

Lists every inline-code token, command flag (also the ones inside `bash`/`terminal` blocks) and bold term with the line
where it first appears, marks the ones a `deferred` entry mentions as parked, then lists the paragraphs with more than
two new terms and the sentences that name three or more flags. It is a plain text scan and judges nothing: the reviewer
checks each entry against "explained here, or explicitly parked".

## Trying the format without real lessons

`node course/tools/make-format3-fixture.mjs --out <dir>` writes a content root with a reading-only lesson 00 and a
format-3 lesson 01 (the real `curriculum.json` and `map.json` are copied in). Point the tools at it:
`node course/tools/validate-content.mjs --content <dir> --skip-links`, `npm run terms -- --content <dir> --lesson 01`,
and `LEDGER_CONTENT_DIR=<dir> LEDGER_PORT=4320 npm run server` for the app, render-check and `npm run pdf -- --out <dir>/pdf`.

## The sample lesson

`course/content/_sample` is the dev fixture the course app is designed against: it contains every callout (old and new),
all seven diagram types, three map figures and every kit feature. `--sample` validates it with the curriculum-dependent checks replaced by
notes; it is **expected to fail** the content gate (it mixes both styles on purpose, has `minutes: 15`, two `:::recipe`
blocks and a short body). Use it to review rendering, not as a gate.

## render-check.mjs and screenshots.mjs

- `node course/tools/render-check.mjs --lesson NN[,NN…]` opens the REAL lesson page at 2560×1440 and 1512×982, with the
  IDE pane closed and open, in both themes, plus the minimum and maximum Settings column width, and fails on: an invalid
  spec; a figure clipped by its column or anything scrolling sideways (figure, code block, the lesson pane); a natural
  width over 576px; text or shapes outside the SVG viewBox; a label outside its node; overlapping labels/pills; a pill
  hiding a whole edge or an arrowhead; figure text under 9.5px (under 11px warns). Needs the server on :4300.
- `node course/tools/motion-check.mjs [--out dir] [--gpu]` measures frame times (requestAnimationFrame deltas) during
  pane switches and route changes at both target viewports, checks that the IDE iframe is the same element and document
  after being hidden and shown, and saves mid-transition screenshots. `✔` = no frame over 32 ms, `~` = 1–3 long frames
  at the DOM swap, `✘` = more (fails).
- render-check also fails when a pill's or note's text is wider than its box, when part of the drawing sits on the
  legend, and when a timeline marker line runs through a segment label.
- `node course/tools/screenshots.mjs` regenerates `screenshots/` (both themes × both target viewports, plus a 1280×800
  sanity pair) and asserts the OLED contract in dark mode: computed `rgb(0, 0, 0)` for body, rail, sidebar, main column,
  cards, code blocks, the build pane and the IDE panes. It seeds `.course-state/progress.json` for the pass and restores it.

## map-preview.mjs — the standing map at every step

`npx tsx course/tools/map-preview.mjs --out <dir> [--map <file>] [--figures "view:highlight:builtThrough,…"]` draws the
lesson-width views of `course/content/_shared/map.json` as they stand before and after each lesson at which a part or
an arrow appears, six figures to a sheet, in both themes, and prints every kit warning. No server needed; `--map` lets
you try an edited copy before replacing the real file. After changing the map, also run render-check for the lessons
that draw the view.

## How to extend

- Everything lives in `validate-content.mjs`; thresholds are in the `LIMITS` object near the top, callout names in
  `CALLOUTS`, required headings in `REQUIRED_H2`, the placeholder pattern in `PLACEHOLDER_RE`.
- Each rule is one function taking the parsed input and a `Report` (`rep.error(rule, message)`, `rep.warn(rule, message)`,
  `rep.note(message)`, `rep.stats.x = …`). Add a new rule by writing such a function and calling it from
  `validateLesson()`; the human and JSON printers pick up new rule names automatically.
- `scanMarkdown()` is the single place that knows Markdown syntax. Keep it in step with
  `course/server/src/markdown.ts` (callout regex `^:::([a-z]+)([^\n]*)\n([\s\S]*?)\n:::[ \t]*`, fence info string's first
  word selects `diagram`; inside `:::yourturn` the first line that is exactly `---` outside a code fence starts the solution). If the server gains a directive, add it there and here.
- The diagram kit is loaded with `tsImport` from `tsx/esm/api` (a root dependency), so the validator always uses the
  kit's current `validateDiagram`/`renderDiagram`; if the kit's exports change, `loadKit()` fails fast with the export list.
- To test a rule, build a content root in a scratch folder (`curriculum.json` + `lessons/NN-slug/…`) and run with
  `--content <dir> --lesson NN --skip-links`.
