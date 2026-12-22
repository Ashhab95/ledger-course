# Diagram kit — spec reference for lesson writers

Lessons embed a figure as a fenced block whose info string is `diagram` and whose body is ONE JSON object. The helper
server renders it to inline SVG (`course/diagrams/src`). Every example below is validated by the kit's unit tests
(`npm test`), so it is safe to copy. Check your own figures with
`node course/tools/render-check.mjs --lesson NN` (needs the course server on :4300).

## Rules that apply to every figure

| Field | Meaning |
|---|---|
| `figure` | `"N.M"`: N = the lesson number without a leading zero, M = 1, 2, 3… in reading order (`"17.3"`). |
| `caption` | A full sentence: what the figure shows and why it matters. |
| `look` | One short paragraph that starts with `Look at`. |
| `type` | `boxes` · `stack` · `timeline` · `panels` · `tree` · `compare` · `sequence` |
| `width` | Drawing width in px. Default 468; keep it ≤ 520. The figure scales DOWN to the reading column, never up. |
| `size` | `"compact"` = small inline figure (default width 300, smaller caption). |
| `legend` | Required as soon as two roles or a dashed/muted line style appear. Items: `{role,label}`, `{line,label}`, `{box:"dashed"\|"accent",label}`. |

- Roles (fills): `frontend` (blue) · `backend` (green) · `build` (violet) · `infra` (grey) · `failure` (red) · `neutral`.
- Edge styles: `primary` (ink) · `muted` (slate) · `dashed` (slate, dashed) · `accent` (crimson).
- **At most ONE accent per figure** (an `accent: true` element or one `style: "accent"` edge/message). In `panels` and `compare` the limit is **one accent per panel / per side** (each snapshot highlights its own change), plus at most one accent `link`.
- `` `backticks` `` inside `caption`, `look`, notes, panel titles and labels render as monospace.
- Text is never smaller than 11px. Labels that do not fit are auto-corrected (a node is widened, a pill is lifted off its
  line) and reported as a warning by the validator; fix the spec when you see one.
- Arrow labels always sit on a pill. Keep them short (≤ 28 characters is a good limit). **A label stays ON its edge
  only when the edge is at least the label's width + about 20px long**; a shorter edge gets its label lifted above the
  line (horizontal) or moved beside it (vertical), and the validator tells you. Rough label widths: sans text ≈ 6px per
  character at the pill size, monospace ≈ 7px per character, + 10px padding, + 20px for a step badge.
- A node's `sub` line must fit inside the box: if it would wrap past the bottom border the box is widened (then made
  taller) and the validator warns with the size to use. In a `sequence`, actor boxes grow in height together and never
  wider than their column, so a one-word `sub` longer than the column is reported: shorten it.
- An explicit `height` never clips: notes or labels placed below it extend the drawing, and the legend follows them.
- The legend should list only roles the figure uses; the validator warns about an unused one.

## What is new (2026-12-12)

| Feature | Where | Spec |
|---|---|---|
| Numbered step badge | `boxes.edges[]`, `stack.arrows[]`, `sequence.messages[]`, `panels.links[]` | `"step": 1` |
| Curved edge | `boxes.edges[]`, `panels.links[]` | `"curve": 30` (px; negative bends the other way) |
| Self-loop | `boxes.edges[]` with `from` = `to` | `"loop": "top"` (`top`/`right`/`bottom`/`left`) |
| Arrow between panels | `panels` | `"links": [{ "from": {"panel":0,"node":"a"}, "to": {"panel":1,"node":"a"} }]` |
| Sequence diagram | new `type` | `"type": "sequence"` with `actors`, `messages`, `activations`, `notes` |
| Second line in a box | `boxes.nodes[]`, `stack.layers[]`, `tree` nodes, `sequence.actors[]` | `"sub": "port 8080"` |
| Compact figure | top level | `"size": "compact"` |

All earlier spec shapes render exactly as before.

### Step badges on edges — `step`

A filled circle with the number, at the left end of the label pill. With no `label`, the badge alone sits on the edge.
Use it when the text walks through the figure ("at step 2 the proxy rewrites the URL").

```json
{
  "figure": "0.20", "type": "boxes", "width": 500,
  "caption": "Three hops, numbered in the order they happen.",
  "look": "Look at badge 2: the dev server, not the browser, talks to port 8080.",
  "legend": [{ "role": "frontend", "label": "Angular" }, { "role": "build", "label": "dev server" }, { "role": "backend", "label": "Spring" }],
  "nodes": [
    { "id": "browser", "label": "Browser", "role": "frontend", "x": 0, "y": 20, "w": 90, "h": 44 },
    { "id": "dev", "label": "ng serve", "sub": "port 4200", "role": "build", "x": 205, "y": 20, "w": 90, "h": 44, "mono": true },
    { "id": "api", "label": "Spring Boot", "sub": "port 8080", "role": "backend", "x": 410, "y": 20, "w": 90, "h": 44 }
  ],
  "edges": [
    { "from": "browser", "to": "dev", "label": "GET /api", "mono": true, "step": 1 },
    { "from": "dev", "to": "api", "label": "proxy", "step": 2 }
  ]
}
```

### Curved edges and self-loops — `curve`, `loop`

`curve` is the peak offset in px, to the left of the direction of travel (so two opposite edges with the same positive
`curve` form a lens: request above, response below). A self-loop is an edge whose `from` equals `to`; `loop` picks the
side and the label is placed outside the loop.

```json
{
  "figure": "0.21", "type": "boxes", "width": 420,
  "caption": "A request and its response as two curved arrows, and a retry as a self-loop.",
  "look": "Look at the loop on the service: the retry never leaves the backend.",
  "legend": [{ "role": "frontend", "label": "Angular" }, { "role": "backend", "label": "Spring" }, { "line": "dashed", "label": "response" }],
  "nodes": [
    { "id": "ui", "label": "TransferForm", "role": "frontend", "x": 0, "y": 70, "w": 120, "h": 40 },
    { "id": "svc", "label": "TransferService", "role": "backend", "x": 280, "y": 70, "w": 130, "h": 40 }
  ],
  "edges": [
    { "from": "ui", "to": "svc", "label": "POST /transfers", "mono": true, "curve": 28, "step": 1 },
    { "from": "svc", "to": "ui", "label": "201 Created", "style": "dashed", "curve": 28, "step": 3 },
    { "from": "svc", "to": "svc", "label": "retry once", "loop": "top", "step": 2 }
  ]
}
```

### Edges between panels — `panels.links`

Snapshot panels stay the dominant figure type. A link draws an arrow from an element of one panel to an element of
another; `panel` is the 0-based panel index, `node` is the node id (`boxes`), the layer id/label (`stack`) or the actor
id (`sequence`). Links accept `label`, `style`, `dir`, `step`, `curve`, `mono`.

```json
{
  "figure": "0.22", "type": "panels", "width": 468,
  "caption": "The same two rows before and after the transfer commits.",
  "look": "Look at the arrow that crosses the divider: it is the 40.00 that left Alice's row.",
  "legend": [{ "role": "infra", "label": "table row" }],
  "panels": [
    { "title": "(a) before", "spec": { "type": "boxes", "nodes": [
      { "id": "alice", "label": "alice", "sub": "100.00", "role": "infra", "x": 10, "y": 30, "w": 90, "h": 40, "mono": true },
      { "id": "bob", "label": "bob", "sub": "20.00", "role": "infra", "x": 10, "y": 110, "w": 90, "h": 40, "mono": true } ] } },
    { "title": "(b) after commit", "spec": { "type": "boxes", "nodes": [
      { "id": "alice", "label": "alice", "sub": "60.00", "role": "infra", "x": 120, "y": 30, "w": 90, "h": 40, "mono": true },
      { "id": "bob", "label": "bob", "sub": "60.00", "role": "infra", "x": 120, "y": 110, "w": 90, "h": 40, "mono": true } ] } }
  ],
  "links": [
    { "from": { "panel": 0, "node": "alice" }, "to": { "panel": 1, "node": "bob" }, "label": "40.00", "style": "accent", "mono": true }
  ]
}
```

### Sequence diagrams — `type: "sequence"`

For request/response walkthroughs across browser / dev server / controller / service / DB. Actors are spread evenly
across the width (2–6 actors; with 5 actors at the default width each column is 94px, so keep actor labels short and
put detail in `sub`). Messages are drawn top to bottom in array order.

| Field | Shape |
|---|---|
| `actors[]` | `{ id, label, role?, sub?, mono?, accent? }` |
| `messages[]` | `{ from, to, label?, style?, dir?, mono?, step? }` — `from` = `to` is a self-call; use `style: "dashed"` for returns |
| `activations[]` | `{ actor, from, to }` — a bar on the lifeline from message index `from` to message index `to` (0-based, inclusive) |
| `notes[]` | `{ over, after?, text }` — `over` is an actor id or a pair `[a, b]`; `after` is the message index it follows (omit for the top) |

A label wider than its arrow is lifted above the line and kept inside the figure automatically.

```json
{
  "figure": "0.23", "type": "sequence", "width": 468,
  "caption": "One click on Send Money crosses four layers and comes back.",
  "look": "Look at message 3: the only arrow that reaches the database.",
  "legend": [{ "role": "frontend", "label": "Angular" }, { "role": "backend", "label": "Spring" }, { "role": "infra", "label": "database" }, { "line": "dashed", "label": "return" }],
  "actors": [
    { "id": "ui", "label": "Browser", "role": "frontend" },
    { "id": "ctl", "label": "Controller", "role": "backend" },
    { "id": "svc", "label": "Service", "role": "backend" },
    { "id": "db", "label": "H2", "role": "infra" }
  ],
  "messages": [
    { "from": "ui", "to": "ctl", "label": "POST /transfers", "mono": true, "step": 1 },
    { "from": "ctl", "to": "svc", "label": "transfer()", "mono": true, "step": 2 },
    { "from": "svc", "to": "db", "label": "UPDATE ×2", "mono": true, "step": 3, "style": "accent" },
    { "from": "svc", "to": "svc", "label": "commit", "step": 4 },
    { "from": "svc", "to": "ctl", "label": "Transfer", "style": "dashed" },
    { "from": "ctl", "to": "ui", "label": "201 + JSON", "style": "dashed", "step": 5 }
  ],
  "activations": [{ "actor": "svc", "from": 1, "to": 4 }],
  "notes": [{ "over": ["svc", "db"], "after": 3, "text": "one transaction: both rows or neither" }]
}
```

### A second line in a box — `sub`

`sub` adds a small slate line under the label of a `boxes` node, a `stack` layer, a `tree` node or a `sequence` actor.
Give a `boxes` node `h` ≥ 40 when it has one.

```json
{
  "figure": "0.24", "type": "boxes", "size": "compact",
  "caption": "The proxy maps one URL prefix to one port.",
  "look": "Look at the two port numbers under the labels.",
  "nodes": [
    { "id": "a", "label": "/api/**", "sub": "asked on 4200", "mono": true, "x": 0, "y": 0, "w": 120, "h": 44 },
    { "id": "b", "label": "/api/**", "sub": "answered on 8080", "mono": true, "x": 180, "y": 0, "w": 120, "h": 44 }
  ],
  "edges": [{ "from": "a", "to": "b" }]
}
```

### Compact figures — `size: "compact"`

For a small figure between two paragraphs (see the example above): default width 300px instead of 468px and a smaller
caption. It still needs `figure`, `caption` and `look`, and it still counts as a figure for numbering.

## The standing map — `type: "map"`

The course keeps ONE map of Ledger in `course/content/_shared/map.json`. A lesson never redraws it: it names a view and
the part it teaches, and the kit draws that view with the part in crimson. Use it in every lesson's opening (lead
paragraph, then the map), and again wherever the reader needs "you are here".

```json
{
  "type": "map",
  "view": "stack",
  "highlight": "spring-boot",
  "builtThrough": "02",
  "figure": "2.1",
  "caption": "This lesson is about Spring Boot, the layer your code stands on.",
  "look": "Look at the crimson layer: your code sits on it, and it sits on Spring Framework."
}
```

| Field | Meaning |
|---|---|
| `view` | Which picture: `stack` (your code → Spring Boot → Spring Framework → libraries → the JVM, Maven beside it), `click-path` (browser → Angular → HTTP → security → controller → service → repository → database, plus the other servers), `workspace` (the folders and what is generated from what), `services` (the programs that run, who calls whom, and the contract between each pair; for lessons 37 on). `architecture` is the dashboard's wide map and does not fit a lesson column. |
| `highlight` | The id of ONE part of that view: the piece this lesson teaches. It becomes the figure's accent and "this lesson" is added to the legend. More than one is an error. |
| `dim` | Optional list of part ids to draw pale (present, but not today's subject). |
| `builtThrough` | Optional lesson id. Every part first built by a LATER lesson in reading order is drawn dashed and pale, its arrows dashed, and "not built yet" is added to the legend. Normally the lesson's own id (the map as it stands after this lesson) or the previous lesson's (before it). It also decides which *optional* parts are in the figure at all (below): give it in every lesson figure. |
| `show` | Optional list of optional part ids to draw although they are not built yet (dashed, "not built yet"): a look ahead. |
| `figure`, `caption`, `look` | As for every figure. The caption and the "Look at" sentence are the lesson's own: say why the map is shown here. |
| `width`, `legend` | Optional overrides; leave them out. |

Part ids per view (from `map.json`; the validator lists them when you misspell one). A part marked *(from NN)* is
**optional**: it is left out of the figure until `builtThrough` reaches that lesson (and when no `builtThrough` is
given), so it never appears in an earlier lesson's map. Highlighting it or naming it in `show` draws it regardless.

- `stack`: `your-code`, `spring-boot`, `spring-framework`, `libraries`, `jvm`, `maven`, `platform-parent` *(from 45)*
- `click-path`: `browser`, `angular`, `http`, `security`, `controller`, `service`, `repository`, `database`,
  `notifications`, `dev-server` *(from 17; its arrow to `notifications` from 39)*, `rates` *(from 46)*
- `workspace`: `web`, `notifications`, `api`, `api-client`, `spec`, `contract`, `core`, `app` (the last three inside the
  group "modules"), `nx` *(from 32)*, `web-libs` *(from 33)*; the arrow `web → api` "built pages copied in" from 41
- `services`: `web`, `spec`, `api`, `notifications`, `notifications-contract`, `rates`, `rates-contract` (none optional:
  parts not built yet are dashed); the call `api → notifications` and the generated client beside it from 38

`course/content/_shared/MAP-CHANGES.md` says which lessons each part is meant for.

A lesson may not put `nodes`, `edges`, `groups` or `notes` in a map figure. To change what the map shows (a label, a new
part, which lesson builds a part), edit `map.json` once; every lesson and the dashboard follow.

### Editing `map.json`

```
{ "version": 2, "views": { "<name>": { "title", "caption", "look", "width", "legend": […], "groups": […], "nodes": […], "edges": […] } } }
```

Adding to the map without changing earlier lessons' figures:

| In `map.json` | Effect |
|---|---|
| node `"optional": true` (with `lessons`) | The part is left out until the first of its lessons in reading order; without `builtThrough` it is left out too. Arrows to or from it, and its place in a group, go with it. |
| edge `"lessons": ["41"]` | The arrow is left out until that lesson. |
| edge `"unless": "<part id>"` | The arrow is drawn only while that part is NOT in the figure: a direct arrow that a later part replaces (`web → api-client` until `web-libs` stands between them). |
| legend item `"part": "<part id>"` | Listed only when that part is in the figure. |
| group `"align": "right"` | The group's label sits at the right end of its top strip (when an arrow enters at the top left). Works in any `boxes` figure. |

Groups may nest: a group whose members include all of another group's is drawn around it with its border 8px further
out, so the two dashed borders never coincide. A group label is one line; the validator warns when it is wider than
the group (it would run past the border), which is what went wrong when the three Maven modules were first grouped.

Check a change with `npx tsx course/tools/map-preview.mjs --out <dir>` (every view at each step, both themes), then
render-check the lessons that draw the view. Never rename or remove a part id, and keep an existing part's box where
it is: lessons refer to them.

Each view is a `boxes` drawing without `figure`. Every node has an `id` (the part id lessons use), a `label`, a `role`,
its box (`x`, `y`, `w`, `h`), optionally `sub` and `mono`, and `lessons`: the lessons that build that part. The FIRST of
those in reading order decides `builtThrough`; a part with no `lessons` always exists (the JVM, the browser). Lesson
views must be at most 520 wide. `npm run validate` checks the file (every view must be a valid drawing with no
auto-corrected labels, every lesson id must exist) and the unit tests do the same; `caption` and `look` on a view are
what the dashboard shows under the `architecture` view.

## The existing types (unchanged)

- `boxes`: `nodes:[{id,label,role,x,y,w,h,mono?,accent?,sub?,dashed?}]`, `edges:[{from,to,label?,style?,dir?,via?,labelPos?,labelOffset?,mono?,step?,curve?,loop?}]`, `groups:[{label,nodes:[…],role?,align?}]` (may nest), `notes:[{x,y,text,w?}]`
- `stack`: `layers:[{label,role?,sub?,mono?,accent?,id?}]` (top→bottom), `arrows:[{from,to,label?,style?,dir?,mono?,step?}]`, `side:[{layer,text}]`
- `timeline`: `rows:[{label,segments:[{from,to,label?,role?,accent?}]}]`, `ticks:[…]`, `markers:[{t,label,accent?}]`, `axis?`
- `panels`: `panels:[{title,spec}]` (2–6 sub-specs without figure/caption/look), `columns?`, `links?`
- `tree`: `root:{label,role?,sub?,mono?,accent?,dashed?,edge?,children:[…]}`, `direction:"down"|"right"`
- `compare`: `left:{title,spec}`, `right:{title,spec}`, `verdict?`

Edge routing in `boxes`: without `via` an edge is a straight line between the two boxes; with `via:[{x,y},…]` it passes
through those points (use it for orthogonal routes); with `curve` it is a single arc. Anything that would poke out above
or to the left of the drawing (a lifted pill, a loop, an arc) shifts the whole drawing instead of being clipped.

## What render-check enforces

`node course/tools/render-check.mjs --lesson NN` renders every figure of the lesson in both palettes at the real lesson
column widths and fails when: a spec is invalid; text is outside the viewBox; a node label leaves its box; two labels or
pills overlap; a pill hides a whole edge or an arrowhead; a figure is wider than 560px. A figure wider than the column
scales down; the tool warns when that pushes text under 11px and fails under 9.5px.
