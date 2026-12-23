# MAP-CHANGES — what the standing map gained (2026-12-22) and which lessons can use it

For the editor who updates lesson figures. Nothing here changed a lesson: every existing part id, view name and highlight
still means what it meant. The map is `course/content/_shared/map.json`; the syntax is in `course/diagrams/README.md`
("The standing map"). See any view at any point with
`npx tsx course/tools/map-preview.mjs --out <dir> --figures "workspace:web-libs:33,services::46"`.

## How the additions stay out of earlier lessons

New parts are **optional**: a figure draws one only when its `builtThrough` has reached the lesson that builds it (or
when the figure highlights it, or names it in `"show": [...]`). A figure with no `builtThrough` draws none of them, so
lesson 00's maps are unchanged. Give `builtThrough` in every map figure.

Figures of lessons 00 to 19 are unchanged (apart from the MODULES group, below). Existing figures of later lessons DO
gain parts, because their `builtThrough` is late enough. This is the full list, computed by expanding every lesson's
map figure against the old and the new map; check that each caption and "Look at" sentence still says what the
picture shows:

| Lessons (figure) | View | What now appears in it |
|---|---|---|
| 20 (20.1, highlight `http`) | click-path | `dev-server` with its two arrows. Consider `"highlight": "dev-server"`. |
| 18–22, 28–31, 37 (37.1), 38 | click-path | `dev-server` with its two arrows |
| 42, 44, 43 (43.1) | click-path | `dev-server`, and the arrow `dev-server → notifications` "forwards /notify" |
| 50, 51 (51.1, 51.9) | click-path | `dev-server`, "forwards /notify", and `rates` with `service → rates` "asks" |
| 35 (35.1, highlight `spec`) | workspace | `nx`. Consider `"highlight": "nx"`. |
| 36–39, 40 (40.11) | workspace | `nx`, and `web-libs` between `web` and `api-client` (the direct `web → api-client` arrow is gone). 33–35 highlight `web`: consider `web-libs`. |
| 45, 48, 51 (51.7) | workspace | `nx`, `web-libs`, and the arrow `web → api` "built pages copied in" |
| 45 (45.1, highlight `maven`), 48 (48.7) | stack | `platform-parent` and `maven → platform-parent` "inherits". 45: consider `"highlight": "platform-parent"`. |

Every workspace figure (lessons 08 to 51) also changed in one way: `ledger-contract`, `ledger-app` and `ledger-core`
now sit in a group labelled MODULES, and the arrow from `apps/ledger-api` into it reads "has three" (it read
"modules"). That was the requested fix; a "Look at" sentence that mentions the "modules" arrow by its label needs the
new wording.

## New parts and arrows

### `stack`
| Part id | Drawn as | Appears | For lessons |
|---|---|---|---|
| `platform-parent` | "Shared parent POM · from platform/repo", build violet, below Maven, arrow `maven → platform-parent` "inherits" | from 45 | 45 (highlight it), 46–48 |

### `click-path`
| Part id | Drawn as | Appears | For lessons |
|---|---|---|---|
| `dev-server` | "Dev server · the proxy · port 4200", build violet, to the right between Angular and HTTP; arrows `angular → dev-server` "in development", `dev-server → http` "forwards /api" | from 17 | 17 (highlight it), 26, 30, 39, 40 |
| arrow `dev-server → notifications` | "forwards /notify": browser → dev server → notifications service | from 39 | 39 (the statement and the panel), 44 |
| `rates` | "Rates service · Spring · a third server", backend green, under the notifications service; arrow `service → rates` "asks" | from 46 | 46 (highlight it), 51, 47 |

The direct arrow `angular → http` "sends" stays: it is the path in the packaged jar (lesson 45), where there is no dev
server. Legend gains "development tooling" only when `dev-server` is drawn.

### `workspace`
| Part id | Drawn as | Appears | For lessons |
|---|---|---|---|
| group "modules" | a dashed box around `contract`, `app`, `core`; `api → contract` now labelled "has three" | always | 07 (highlight `core`), 24, 25, 38, 41, 45 |
| `nx` | a violet bar along the bottom of the workspace box: "Nx · knows every project · runs and caches their tasks" | from 32 | 32 (highlight `nx` instead of `spec`), 36, 48 |
| `web-libs` | "libs/web/* · ui · data · features", frontend blue, between `web` and `api-client`; `web → web-libs` "imports", `web-libs → api-client` "import". The direct `web → api-client` arrow is dropped once it is drawn. | from 33 | 36, 37, 38 (highlight `web-libs` instead of `web`) |
| arrow `web → api` | "built pages copied in" (a curve under `apps/notifications`) | from 41 | 45 |

The copy really lands in `ledger-app`'s jar; the arrow ends at `apps/ledger-api` because a line from `apps/ledger-web`
to `ledger-app` would have to cross the contract. Lesson 45 can keep `highlight: "app"`.

### `services` (new view, 520 wide) — the programs that run and the contract between each pair
For lessons 40 to 49. Solid arrows are calls; dashed lines mean "code generated from the contract" (in the legend).

| Part id | Drawn as | Built in |
|---|---|---|
| `web` | `apps/ledger-web` · Angular · in the browser | 18 |
| `api` | `apps/ledger-api` · Spring · port 8080 | 01 |
| `notifications` | `apps/notifications` · Express · port 3001 | 40 |
| `rates` | `apps/rates-service` · Spring · port 8081 | 48 |
| `spec` | `libs/api-contract`, generates into `web` and `api` | 26 |
| `notifications-contract` | `libs/notifications-contract`, generates into `notifications` (37) and into `api` (the Java client, from 38) | 40 |
| `rates-contract` | `libs/rates-contract`, generates into `api` and `rates` | 48 |

Arrows: `web → api` "HTTP /api"; `api → notifications` "tells" (from 38); `api → rates` "asks". Parts not built yet are
dashed, as in the other views (so lesson 40's figure shows where 46 is going).

Suggested uses: 37 (highlight `notifications-contract`; replaces the hand-drawn Figure 40.9 that says the map has no
such box), 38 (highlight `api`, through 38: the call and the generated client appear), 46 (highlight `rates` or
`rates-contract`), 51 (highlight `api`: the one program that asks the other two), 47 (no highlight, or `api`), 44 and 48.

Not drawn (no room without crossing lines; draw a lesson figure if needed): the Angular client generated from the
notifications contract (`libs/notifications-client`, lesson 42), and the browser reaching the notifications service
through the dev server (that one is on `click-path`).

### `architecture` (the dashboard's wide map)
New part `rates` ("Rates service", lessons 48 and 49) with `app → rates` "asks". Lessons added to existing parts so the
dashboard lights them up: 50 → `core`, 45 → `pom`, 47 → `security`, 44 → `notify`, 46 and 48 → `spec`.

## Not done
- No part for `platform/repo` separately from the parent POM: one box, "Shared parent POM · from platform/repo".
- No `platform-parent` on the workspace view (the right column is full); lesson 47's own Figure 45.x shows the folders.
- `libs/web/ui`, `data-access`, `feature-*` are ONE part (`web-libs`); lessons 36–38 keep their own figures for the split.

## Colours: generated code and the contract (for unifying lessons 27–30 and 35–42)

The map's rule, which the kit recommends for every figure:

| Thing | Role | Why |
|---|---|---|
| **The contract** (`ledger-api.yaml`, `libs/api-contract`, `libs/notifications-contract`, `libs/rates-contract`) | `build` (pale violet) | It is an input to code generation, on the tooling side; violet is "Nx / build tooling / generators". |
| **Generated code** (`libs/api-client`, `ledger-contract`'s interfaces and models, `generated/ts/models`, the generated Java client) | the role of the tier it runs in: `frontend` (blue) for TypeScript in the browser, `backend` (green) for Java or Express code | Generated code is ordinary code of that tier once it exists; what makes it "generated" is shown by the **dashed arrow from the contract** (legend: "generated from") and by the word "generated" in its `sub` line, not by a different fill. |
| A generated **file on disk** shown in a folder tree or as a build output (`target/generated-sources/…`, a `.jar`) | `infra` (pale grey) | Grey is "files / infra". Use it only when the figure is about files and folders, not about who calls whom. |

So: never grey for generated code in a who-calls-whom or layer figure, never grey for the contract, never green for
the contract. Where the generated piece is the thing being taught, it is the figure's one accent (crimson outline) on
top of its tier fill.

A rough scan of the current figures (labels or sub lines mentioning generated code or a contract), to show where the
editing is:

| Lesson | Generated code drawn as | Contract drawn as |
|---|---|---|
| 26 | backend 1, frontend 1 | build 5 |
| 27 | backend 6, **build 2, neutral 1** | build 4, **infra 2** |
| 28 | backend 2, **infra 4** | build 4 |
| 29 | frontend 2, **infra 3** | build 4 |
| 30 | **infra 3** | build 4, **infra 2**, failure 1 (the broken contract: fine) |
| 35 | frontend 5, backend 1, **build 2** | build 6 |
| 36 | frontend 2, **build 2** | build 2 |
| 38 | frontend 2 | **infra 2** |
| 39 | backend 1, **build 1** | **infra 2** |
| 40 | backend 1 | build 1 |
| 41 | backend 3 | **infra 2** |
| 42 | **infra 1, neutral 1** | — |

Bold = differs from the rule; some of the grey ones are legitimately files in a folder figure (third row of the rule),
so judge each figure by what it is about.
