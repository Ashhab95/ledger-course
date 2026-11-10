# course/tools — content validator (P4 gate)

`validate-content.mjs` is the gate every lesson package must pass before P4 is declared done. It reads the same files the
helper server reads (`course/content/curriculum.json`, `course/content/lessons/NN-slug/{lesson.md,quiz.json,hints.json,checks.json}`),
applies the **same parsing rules** as the server's Markdown pipeline (`course/server/src/markdown.ts`), and runs every
`diagram` fence through the real diagram kit (`course/diagrams`, imported as TypeScript through `tsx`, no build step).

(`screenshots.mjs` in this folder is the P3 Playwright screenshot pass; it is unrelated to the validator.)

## Usage

```bash
source scripts/env.sh                                   # Node 24 first on PATH
node course/tools/validate-content.mjs                  # every lesson in curriculum.json that has a lesson.md
node course/tools/validate-content.mjs --lesson 09      # one lesson (also --lesson 9, --lesson 01,02,43)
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
3. **Body structure** — required H2 headings in this order: *The one thing to remember* → *Questions this lesson
   answers* → ≥ 1 concept section → *Your task* → *Where this fits* → *Answers to the opening questions* (matched
   case-insensitively after stripping emphasis and trailing punctuation; an H1 warns). Callouts: exactly one `:::recipe`,
   ≤ 2 `:::keyidea`, ≥ 1 `:::intuition`, ≥ 1 `:::gotcha`, ≥ 1 `:::docs`; every opener is one of
   `keyidea|intuition|jargon|definition|gotcha|recipe|worked|docs`, starts at column 0, is closed by a line that is
   exactly `:::`, is not nested and not empty. Prose word count 700–2600 (fenced code, diagram JSON and frontmatter
   excluded; a "word" is a run of letters/digits possibly joined by punctuation, so `pom.xml` is one word). Warnings:
   `:::docs` without a source URL, the recipe outside *Your task*, no `Checked: …` line in *Your task*.
   The "Look at …" paragraph is not required in the body: the kit renders it from the spec's `look`.
4. **Diagrams** — each fence parses as JSON and passes the kit's `validateDiagram`; additionally `figure` matches
   `^\d+\.\d+$` (stricter than the kit, which also allows `3.2a`), `caption` ≥ 20 chars ending with a period, `look` ≥ 20
   chars, `type` is one of the six kit types, `width` ≤ 560 (561–640 warns, > 640 fails), a `legend` is present whenever
   any element uses a non-`neutral` role or an accent (stricter than the kit, which needs ≥ 2 roles), at most ONE
   `accent: true` counted recursively, node/layer/row/segment/tree labels ≤ 40 chars, no placeholder text inside the
   spec; `renderDiagram` must not throw. The rendered content width is read back from the SVG: wider than the requested
   `width` warns, wider than 656 px fails. Warnings: a figure number used twice, figure numbers whose first part is not
   the lesson's phase.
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

## The sample lesson

`course/content/_sample` is a dev fixture written before the lesson template was final. `--sample` validates it with the
curriculum-dependent checks (id/slug/title/phase, files vs answer key) replaced by notes; it is **expected to fail** on
`minutes: 15`, the missing H2 structure (its "one thing to remember" is a bold paragraph), two `:::recipe` blocks, a
565-word body and quiz ids `q1…` instead of `sample-q1…`. Use it to see what the error output looks like, not as a gate.

## How to extend

- Everything lives in `validate-content.mjs`; thresholds are in the `LIMITS` object near the top, callout names in
  `CALLOUTS`, required headings in `REQUIRED_H2`, the placeholder pattern in `PLACEHOLDER_RE`.
- Each rule is one function taking the parsed input and a `Report` (`rep.error(rule, message)`, `rep.warn(rule, message)`,
  `rep.note(message)`, `rep.stats.x = …`). Add a new rule by writing such a function and calling it from
  `validateLesson()`; the human and JSON printers pick up new rule names automatically.
- `scanMarkdown()` is the single place that knows Markdown syntax. Keep it in step with
  `course/server/src/markdown.ts` (callout regex `^:::([a-z]+)([^\n]*)\n([\s\S]*?)\n:::[ \t]*`, fence info string's first
  word selects `diagram`). If the server gains a directive, add it there and here.
- The diagram kit is loaded with `tsImport` from `tsx/esm/api` (a root dependency), so the validator always uses the
  kit's current `validateDiagram`/`renderDiagram`; if the kit's exports change, `loadKit()` fails fast with the export list.
- To test a rule, build a content root in a scratch folder (`curriculum.json` + `lessons/NN-slug/…`) and run with
  `--content <dir> --lesson NN --skip-links`.
