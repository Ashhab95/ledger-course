# Lesson writer brief v3 — intuition first (read after CLAUDE.md; replaces WRITER-BRIEF.md for format-3 lessons)

The user read the old lessons 01 and 02 and rejected them. Read CLAUDE.md's last section, **INTUITION FIRST**, twice. It wins over every other style rule. This brief says how to apply it.

## 0. Who you write for
One reader: a recent CS graduate, strong in Python and OOP, some Java from school, **no** Maven, Spring, Angular or Nx. They never used a build tool and were never told what a jar is. They learn by pictures: what sits on top of what, where a thing is on the map. They told us: "you threw away commands as if i already know them … you literally went line by line … i also need to know core fundamental ideas of like what."

## 0b. The reader works with an AI assistant
They said: "i dont need to know every single nitty gritty detail … i will have claude code to help me out." Read the addendum under INTUITION FIRST in CLAUDE.md. Teach what they must own to direct and review an assistant and to debug: what each piece is, what sits on what, how things flow, where a change belongs, how to read code and errors. Exact syntax, flag lists, attribute tables and XML boilerplate are lookup: one sentence on what it is for, "ask or look it up when you need it", and a link. Tasks: boilerplate is given; the learner writes the few lines that carry the idea, predicts, runs, reads. Prefer predict / locate-the-layer / read-this-code / spot-the-mistake exercises over long typing. At most two short "With your assistant" notes per lesson (what to ask for, what to check in the answer). The lesson must still be completable with no assistant.

## 1. Before writing: absorb two models and one book
- The professor's notes, with the Read tool: `/Users/kaziashhabrahman/Documents/McGill/Fall 26/COMP 310/Lecture Notes/Prof-Notes-L09-L11.pdf` pages 4–20 (Lecture 09). Watch HOW an idea arrives: "Picture two people keeping a tally on a whiteboard…" → the term → one tiny example traced row by row → the rule in a box → an exercise. "Think of a washroom with a single key on a hook." One idea per section. Also skim `Prof-Notes-Part-Ch15-Ch16.pdf` pages 3–14.
- The user's own notes: `/Users/kaziashhabrahman/Documents/McGill/Fall 26/COMP 330/LaTeX/Computability Notes.tex`, the first ~250 lines after `\begin{document}`: the ladder of models figure, "But why?", JARGON boxes that define a term from nothing, "Reading the four conditions".
- A book for sequencing (never quote it; name the chapter you modelled on in NOTES.md): Spilcă, *Spring Start Here*; Walls, *Spring in Action*; Sonatype, *Maven by Example*; angular.dev tutorials. Facts come from the official docs fetched live and from runs, as before.

## 2. The method, per idea
1. **The need.** What goes wrong or is tedious without this thing, in Ledger's terms.
2. **The picture.** An everyday image that has the same structure, in two or three sentences. Keep using it as vocabulary afterwards.
3. **What it is.** A plain definition: what the thing is in the system. Bold the term once.
4. **Where it sits.** Point at the standing map (the `map` figure with this piece highlighted): what is under it, what is on top of it.
5. **The smallest real example**, from Ledger, run for real, with its real output. Trace it slowly; a table with one step per row when order matters.
6. **Only now** the detail the task needs. Everything else in the file or command is **parked**: say what the whole line is for, call it boilerplate for now, name the lesson that explains it, and add it to the frontmatter `deferred` list. Never walk a file line by line or a command flag by flag.
7. An exercise (Your turn) if there is something worth predicting or trying; its solution is complete.

Self-test for every paragraph: could the reader in §0 follow it having read only what came before? Count new terms: more than two in a paragraph is a defect. If a sentence only makes sense once you know the topic, rewrite it.

## 3. Shape of a format-3 lesson.md
Frontmatter: as before plus `format: 3`, `deferred: [{what: "...", where: "lesson NN"}]`, and for lesson 00 `task: none`. Raise `minutes` honestly.
Body:
1. **Lead** — one short paragraph: what Ledger can do now, what it will do after this lesson, in plain words. No jargon that has not been taught.
2. **The map** — the standing `map` figure with this lesson's piece highlighted (see course/diagrams/README.md, type `map`), and two sentences on where we are.
3. **The ideas**, in the order of §2's method. Plain headings are fine ("What Maven is", "What the POM says"). Run-something-first: where possible the reader has seen the thing work before its anatomy.
4. **`## Your task`** with the `:::recipe`: exact, complete steps and commands, each with one plain line on what it achieves. Sufficient on its own to pass the checks. Say how to check (the Check button, or `npm run check -- NN`).
5. **`## Takeaways`** (three plain sentences) and **`## Suggested reading`** (annotated official-docs links).
No `:::questions`, no `:::answers`. No word cap; expect 3,500–6,000 words. If you find more than about three big ideas, stop and tell the orchestrator the lesson should be split.
Boxes (`:::keyidea`, `:::worked`, `:::yourturn` with `---` + solution, `:::trap`, `:::tryit` with **Predict first.** / **Where to look.**, `:::jargon`) are tools, not quotas. Figures: the map, plus every "what sits on what" and "what flows where" picture the text relies on; kit rules unchanged (caption sentence, "Look at …", ≤ 520 units, one accent per panel, legend when colour carries meaning).

## 4. Facts and the answer key (unchanged rules)
Listings match `git -C reference show lesson-NN-solution:<path>` (or are marked excerpts). Output is real: yours from a scratch worktree (`git -C reference worktree add --detach <scratch> TAG`; remove it afterwards; spare ports; never `mvnw install`; nothing deleted under ~/.m2) or the builder's from NOTES.md. Never check out tags inside reference/. Touch only your lesson folder's lesson.md, quiz.json, hints.json, NOTES.md. Rewrites: reuse the verified facts, numbers and figures of the old lesson where they still serve; rewrite quiz and hints so they match the new text and never test something the lesson parked.

## 5. Validate
`source scripts/env.sh && node course/tools/validate-content.mjs --lesson NN` (0 errors; read the density warnings and fix what they point at), `node course/tools/terms-first-use.mjs --lesson NN` (go through the list: every token is explained or parked before use), render-check as documented in course/tools/README.md (start an app only if none is on 4300; never stop one you did not start). Commit only your folder: `Lesson NN: intuition-first rewrite`. Do not push.

## 6. NOTES.md and report
Append a dated section: the idea list in order, the pictures used, the book chapters modelled on, what was run, what is unverified, the deferral ledger (what was parked, where it is promised), and anything from the old lesson that no longer has a home. Report the same to the orchestrator, plus word count and whether you recommend a split.
