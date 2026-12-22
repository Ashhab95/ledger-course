---
id: "48"
slug: "48-one-feature-through-the-whole-workspace"
title: "One feature through the whole workspace: a transfer memo from the contract to the browser"
phase: 8
minutes: 120
format: 3
concepts:
  - { name: "OpenAPI 3.0.3 — Schema Object (required, maxLength, nullable)", url: "https://spec.openapis.org/oas/v3.0.3#schema-object" }
  - { name: "Flyway — Migrations (versioned migrations and checksums)", url: "https://documentation.red-gate.com/flyway/flyway-concepts/migrations" }
  - { name: "Nx — Show projects (affected, --files)", url: "https://nx.dev/docs/reference/nx-commands#nx-show-projects" }
  - { name: "Nx — project.json: implicitDependencies", url: "https://nx.dev/docs/reference/project-configuration#implicitdependencies" }
  - { name: "Angular — Signal Forms validation", url: "https://angular.dev/guide/forms/signals/validation" }
files:
  - "libs/notifications-contract/openapi/notifications-api.yaml"
  - "apps/notifications/src/routes/notifications.ts"
  - "apps/notifications/src/routes/statements.ts"
  - "libs/api-contract/openapi/ledger-api.yaml"
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V8__add_transaction_memo.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferCompletedEvent.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferResult.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiMapper.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/TransferNotifier.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/OverviewMapper.java"
  - "libs/web/data-access/src/lib/transfer.ts"
  - "libs/web/data-access/src/lib/transaction.ts"
  - "libs/web/feature-accounts/src/lib/transfer-form.ts"
  - "libs/web/feature-accounts/src/lib/transfer-form.html"
  - "libs/web/feature-accounts/src/lib/transactions-page.html"
  - "libs/web/feature-accounts/src/lib/notifications-panel.html"
  - "libs/web/feature-accounts/src/lib/account-overview.html"
  - "apps/ledger-web-e2e/src/pages/transfer.page.ts"
  - "apps/ledger-api/project.json"
  - "apps/ledger-web-e2e/project.json"
prereqs: ["47", "51", "46", "44", "40", "36", "32", "25", "10"]
figures: 9
deferred: []
---

Ledger is now a complete bank: Alice logs in, sends money, reads her history, gets notices from the office across the street, sees her balance in three other currencies, and every program that serves her checks her card. Each of those abilities arrived in its own lesson, one room at a time. This last lesson adds no new tool. It adds one small feature, an optional note on a transfer (Alice writes "rent" when she pays Bob), and carries it through every room in the order a team would. You will direct the work: for each room the lesson first asks where the change belongs and what would break without it, then gives the few lines that carry it. At the end the word typed into a form comes back from four places on the screen, and you can read from the project graph exactly which parts of the workspace the feature touched.

```diagram
{
  "type": "map",
  "view": "click-path",
  "builtThrough": "48",
  "figure": "48.1",
  "caption": "The memo is the first change in the course that touches every box of the click path at once, from the browser down to the database and across to the notifications service.",
  "look": "Look at every box in turn for one the memo does not pass through: there is exactly one, the rates service at the bottom right. Every lesson so far changed one or two of these boxes; this one changes all the others, which is why the order of the work matters."
}
```

Figure 48.1 has no box in crimson, because the lesson is about nearly all of them. The rates office of lesson 46 is the one room the memo does not enter; keep it in mind, because the last section uses it to check that the project graph knows that too.

## What the feature is, said precisely

A feature request usually arrives as one sentence: "let people add a note to a transfer". Before any code, a team turns that into rules, because every room will have to obey the same ones. Here they are, and every later decision follows from them.

| Rule | Meaning in Ledger |
|---|---|
| The memo is **optional** | a transfer without one is exactly lesson 12's transfer and still works; old clients that never heard of memos keep working |
| Optional means **absent** | a transfer with no memo has no `memo` property in any JSON and a `NULL` in the database, never `null` in JSON and never `""` |
| At most **140 characters** | longer is refused before any money moves |
| **Trimmed; blank means none** | `"  rent "` is stored as `rent`; `"   "` is stored as no memo |
| It is the **sender's text** | shown on both ledger rows (Alice's and Bob's), in both notices, on the receipt, in the history, in the overview and on the statement; never logged; displayed as text, never as HTML |

The example carried through the whole lesson is the one the end-to-end test performs. After lesson 40's 40.00 transfer, Alice has 60.00 and Bob 90.00. Alice sends Bob 12.50 with the memo "rent", so Alice ends with 47.50 and Bob with 102.50, and the word "rent" must appear on Alice's receipt, in her history, in her notices panel and in her overview, and in Bob's notices.

## The path of one word

Follow "rent" from the moment Alice types it. This is the stage table lesson 44 used for one slip, now for one field:

| # | Room | File | What happens to "rent" |
|---|---|---|---|
| 1 | Browser | `transfer-form.ts`, `.html` | typed into the new field, checked for length, trimmed, left out if blank |
| 2 | The wire | `POST /api/transfers` | `{"fromAccountId":1,"toAccountId":2,"amount":"12.50","memo":"rent"}` |
| 3 | Generated request model | `TransferRequest` (from `ledger-api.yaml`) | over 140 characters is a 400 before the controller runs |
| 4 | Controller | `TransferController` | passed to the service |
| 5 | Service | `TransferService` | normalised once: trimmed, or none if blank |
| 6 | Entity and database | `Transaction`, migration V8 | stored on both rows, `TRANSFER_OUT` and `TRANSFER_IN` |
| 7 | Event | `TransferCompletedEvent` | carried to the after-commit listener (lesson 38) |
| 8 | Receipt | `TransferResult` → `ApiMapper` | in the 201 body |
| 9 | Messenger | `TransferNotifier` | its own field on both notices to the office |
| 10 | Second contract | `notifications-api.yaml` | the office's form gains the field |
| 11 | The office | `routes/notifications.ts`, `statements.ts` | checked, stored, printed on the statement line |
| 12 | Overview | `OverviewMapper` | copied from the office's notice into the overview's activity item |
| 13 | Browser again | four templates | receipt, history column, notices panel, overview |
| 14 | End-to-end test | `transfer.page.ts` | the page object learns to fill the field |

```diagram
{
  "figure": "48.2",
  "type": "boxes",
  "width": 520,
  "caption": "The word goes in once, through the form, and comes back by three different routes: the transfer's own reply, Ledger's database, and the notifications office.",
  "look": "Look at the notices panel at the bottom left: its arrow comes from the office, not from the Ledger API. If the office drops the memo, the receipt and the history still show it and only the panel and the overview go blank.",
  "legend": [
    { "role": "frontend", "label": "Angular screens" },
    { "role": "backend", "label": "servers" },
    { "role": "infra", "label": "database" }
  ],
  "nodes": [
    { "id": "form", "label": "transfer form", "sub": "Alice types rent", "role": "frontend", "x": 0, "y": 0, "w": 125, "h": 44 },
    { "id": "receipt", "label": "receipt", "role": "frontend", "x": 0, "y": 70, "w": 125, "h": 36 },
    { "id": "history", "label": "history", "role": "frontend", "x": 0, "y": 130, "w": 125, "h": 36 },
    { "id": "overview", "label": "overview", "role": "frontend", "x": 0, "y": 190, "w": 125, "h": 36 },
    { "id": "panel", "label": "notices panel", "role": "frontend", "x": 0, "y": 250, "w": 125, "h": 36 },
    { "id": "api", "label": "Ledger API", "sub": "service, mappers", "role": "backend", "x": 195, "y": 60, "w": 120, "h": 150 },
    { "id": "db", "label": "transactions", "sub": "V8: memo column", "role": "infra", "x": 400, "y": 40, "w": 120, "h": 44 },
    { "id": "office", "label": "notifications", "sub": "Express :3001", "role": "backend", "x": 400, "y": 190, "w": 120, "h": 44 }
  ],
  "edges": [
    { "from": "form", "to": "api", "label": "POST memo", "style": "accent" },
    { "from": "api", "to": "db", "label": "both rows" },
    { "from": "api", "to": "office", "label": "notices" },
    { "from": "api", "to": "receipt" },
    { "from": "api", "to": "history" },
    { "from": "api", "to": "overview" },
    { "from": "office", "to": "panel", "label": "via /notify", "mono": true }
  ]
}
```

Count the rooms in that table: two contracts, two servers in two languages, a database, two generated clients, four screens and a test. The lines per room are few; the solution changes 24 files with about 160 added lines, and no file gains more than about twenty. An assistant can write any one of those changes in seconds. What it cannot do for you is know which 24 files, in which order, with which rules, and whether what it wrote obeys them. That is what the rest of the lesson builds.

## Whoever reads a field goes first

A team does not change 24 files at once. Some changes can go live on their own and break nothing; others break something unless another change is already live. In a real company each program is deployed separately, at its own time, so the order in which the rooms change is the order in which the programs will run side by side, old next to new.

Think about the office and the front desk. Lesson 37 wrote the office's `parseNewNotification` to build its result "from the checked fields only": any property it does not name is dropped. Now suppose the front desk is updated first and starts sending `"memo":"rent"` to an office that has not heard of memos.

:::worked The writer before the reader
At the lesson's start state, the notifications office knows nothing about memos. We changed only its contract (so its generated types have a `memo` field) and posted a notice with `"memo":"rent"`. What came back, and what was stored?

**Solution.** The office answered `201` and returned the notice without a `memo` property. Nothing failed, nothing was logged, and the word was gone. The given office spec shows the same thing at the start state: `Tests 7 failed | 30 passed (37)`, the seven being the memo tests.

| Step | What happened |
|---|---|
| 1 | the request body contained `memo` |
| 2 | `parseNewNotification` checked the six fields it names and built its result from those six |
| 3 | the memo was not one of them, so it was not copied |
| 4 | the store saved the notice, the reply echoed it, both without the memo |

The generated TypeScript type said a memo may exist; the code that runs did not. Lesson 37 said why: the types vanish when the program runs, so the office checks every slip by hand, and a field nobody checks is a field nobody keeps.
:::

```diagram
{
  "figure": "48.3",
  "type": "compare",
  "width": 520,
  "caption": "If the writer of a new field goes live before its reader, nothing crashes and the data is lost; if the reader goes first, it simply waits for a field nobody sends yet.",
  "look": "Look at the left-hand side: every status is a success. Silent loss is worse than an error, because nobody is told to fix it.",
  "legend": [
    { "role": "backend", "label": "a server" },
    { "role": "failure", "label": "data lost" }
  ],
  "left": { "title": "(a) writer first", "spec": { "type": "boxes", "nodes": [
    { "id": "w", "label": "Ledger API", "sub": "new: sends memo", "role": "backend", "x": 0, "y": 0, "w": 110, "h": 44 },
    { "id": "r", "label": "office", "sub": "old: drops it", "role": "failure", "accent": true, "x": 130, "y": 110, "w": 110, "h": 44 } ],
    "edges": [ { "from": "w", "to": "r", "label": "memo gone" } ] } },
  "right": { "title": "(b) reader first", "spec": { "type": "boxes", "nodes": [
    { "id": "w", "label": "Ledger API", "sub": "old: no memo", "role": "backend", "x": 0, "y": 0, "w": 110, "h": 44 },
    { "id": "r", "label": "office", "sub": "new: accepts it", "role": "backend", "accent": true, "x": 130, "y": 110, "w": 110, "h": 44 } ],
    "edges": [ { "from": "w", "to": "r", "label": "as before" } ] } },
  "verdict": "Deploy whoever reads a new optional field before whoever writes it."
}
```

That gives the order, and it is the rule to own:

:::keyidea Readers before writers, contracts before code, the screen last
A new optional field is added first to the contract of the program that will receive it, then to that program, and only then to the program that sends it; the screen that lets a person type it comes last. Each step can go live alone, because an optional field that nobody sends yet changes nothing. Reverse the order and nothing crashes: the field is quietly lost, which is worse.
:::

So the team's order for the memo is eight steps. For one learner on one machine, the order matters less for safety than for feedback: after each step one of the lesson's checks can turn green, which tells you that step is done.

| Step | Room | Why here | Check that can turn green |
|---|---|---|---|
| 1 | the office's contract | the reader's form first | (none yet) |
| 2 | the office (Express) | the reader accepts and keeps the field; deployable alone | `vitest-express` |
| 3 | Ledger's contract | the front desk's form | (none yet) |
| 4 | the database (V8) | a new nullable column; old code ignores it | (none yet) |
| 5 | the core: entity, service, event, result | the rules; the compiler then lists every caller | (none yet) |
| 6 | the app: controller, mappers, notifier | the compiler's list from step 5 | `junit-lesson-48` |
| 7 | the web: types, form and four screens | nobody can type a memo until now | `vitest-angular` |
| 8 | the e2e page object and the project graph | the whole path, and what it touched | `e2e`, `blast-radius` |

The sections below take the steps in this order. Each opens with the question you should be able to answer before reading on, because it is the question you will ask of every feature you direct.

## Step 1: the office's printed form

**Before reading on:** the office must accept a memo. Which file changes first, and what does "optional" look like there?

The office's contract, `notifications-api.yaml`, is the form both sides print from (lesson 46: one contract per service, owned by the service). It gains a schema called `Memo` and a `memo` property on the two shapes that carry a notice: `NewNotification` (what Ledger sends) and `Notification` (what the office stores and returns).

```yaml libs/notifications-contract/openapi/notifications-api.yaml (the new schema)
    Memo:
      description: |
        The note the sender attached to the transfer, passed on by the Ledger API. Optional: absent when the
        transfer has none. Same limit as in ledger-api.yaml — the two contracts are separate files with separate
        owners, so the number is written twice and has to be kept in step by people, not by a tool.
      type: string
      minLength: 1
      maxLength: 140
      example: rent
```

Optional is said by what is missing: `memo` is not added to either shape's `required` list, and it is not marked `nullable`. In OpenAPI 3.0 a property that is not required may be left out, and that is exactly "absent". The description says the honest thing: the number 140 now exists in two files with two owners, and nothing but people keeps them equal.

This is the non-breaking kind of contract change that lesson 46 described: an optional property added. Every existing sender stays valid. The breaking kinds would be making it required, renaming a property, or changing its type.

## Step 2: the office reads and keeps it

**Before reading on:** with the contract changed and regenerated, does the office keep a memo? (The worked example above answered this. What is the smallest change that fixes it?)

Two places in the office change. `parseNewNotification` must name the memo, check it, and put it into the result; and the statement must print it.

```ts apps/notifications/src/routes/notifications.ts (the changed lines)
  const { accountId, type, amount, reference, message, occurredAt, memo } = input;
  // … the six existing checks …
  // Optional in the contract: absent is fine. PRESENT means it must be what the contract says (1 to 140 characters).
  if (memo !== undefined && (typeof memo !== 'string' || memo.length === 0 || memo.length > 140)) {
    errors.push({ field: 'memo', message: 'memo, when present, must be 1 to 140 characters' });
  }
  // …
  const checked = { accountId, type, amount, reference, message, occurredAt } as NewNotification;
  return memo === undefined ? checked : { ...checked, memo: memo as string }; // no memo → no property, not `memo: undefined`
```

Read the check as the contract's rule written again by hand, because the types are gone when it runs: absent is fine; present must be a string of 1 to 140 characters, so `""`, `42`, `null` and `["rent"]` are all a 400 that names the field. The last line keeps "absent" absent: returning `{ …, memo }` unconditionally would store and send `memo: undefined`, which is the wrong shape.

The store needs no change (it already saves whatever object it is given), and the statement line gains the memo in brackets when there is one:

```ts apps/notifications/src/routes/statements.ts (the changed line)
    const memo = entry.memo ? `  (memo: ${entry.memo})` : ''; // optional in the contract: most lines have none
    lines.push(`${entry.occurredAt.slice(0, 10)}  ${signed}  ${entry.reference}  ${entry.message}${memo}`);
```

:::trap A passing test run is not a compiled program
After editing the office but before regenerating its TypeScript types from the changed contract, `npx nx test notifications` was green, because Vitest strips the types and never checks them. The compiler disagreed: `npx tsc -p apps/notifications/tsconfig.app.json` printed `routes/notifications.ts(48,55): error TS2353: Object literal may only specify known properties, and 'memo' does not exist in type 'NewNotification'.` The Nx `build` target is right, because it regenerates the types first; the bare test command is not. Lesson 26 met the same family of bug on the Angular side. Regenerate after every contract change, and let `build` be the judge.
:::

At this point the office is complete and could go live: it accepts memos, keeps them and prints them, and nobody sends one yet.

## Step 3: Ledger's own form

**Before reading on:** which four shapes in `ledger-api.yaml` need a `memo`, and where does the 140 go so that a 141-character memo is refused before any money moves?

The front desk's contract gets its own `Memo` schema (`type: string`, `maxLength: 140`, a description that states the rules of the first section) and a `memo` property, referring to it, on four shapes:

| Shape | Direction | Why it needs the memo |
|---|---|---|
| `TransferRequest` | browser → server | Alice sends it |
| `Transfer` | server → browser | the receipt shows it |
| `Transaction` | server → browser | the history shows it |
| `ActivityItem` | server → browser | the overview shows it |

The 140 goes into the schema, and the generator turns it into a rule on the generated Java model (lesson 24): `@Size(max = 140)` on `getMemo()`. Lesson 06's validation then refuses a long memo at the window, before the controller runs. We sent 141 characters to the finished server:

```terminal
HTTP/1.1 400
{"detail":"One or more fields are invalid.","instance":"/api/transfers","status":400,"title":"Validation failed","type":"https://ledger.dev/problems/validation-failed","errors":[{"message":"size must be between 0 and 140","field":"memo"}]}
```

No money moved and nobody was notified; the given `TransferMemoTest` checks both. On the Angular side the regenerated client gains `memo?: string` on the same four models.

Why not make the property `required` with an empty default, or `nullable: true`? Required breaks every existing client the moment it is deployed: lesson 12's request without a memo would become invalid. Nullable invites `"memo": null` on every row, which is a second spelling of "none" that every reader then has to handle. The lesson's shape check refuses both.

## Step 4: a new column, in a new file

**Before reading on:** the `transactions` table was created by migration V3 in lesson 10. Where does the new column go?

Into a new migration, V8, and nowhere else:

```sql apps/ledger-api/ledger-core/src/main/resources/db/migration/V8__add_transaction_memo.sql
-- V8: an optional note on a ledger row ("rent"). A NEW file: V3, which created this table, has already run on
-- every database that exists and is never edited again. Nullable with no default: the rows written before today
-- have no memo, and "no memo" is stored as NULL, never as ''. 140 is the contract's maxLength (ledger-api.yaml).
ALTER TABLE transactions ADD COLUMN memo VARCHAR(140);
```

Lesson 10's picture was numbered alteration orders for the ledger book's layout: each carried out once, in order, logged, never rewritten. The column is nullable because the rows that already exist have no memo to put in it, and because old code that does not know the column keeps inserting rows without it. That makes this step safe to deploy before any code that uses it.

:::worked Edit V3 instead
Tempting, because V3 is where the table is defined. The builder tried it in a scratch copy with a file database: start the application once (`Successfully applied 8 migrations to schema "public", now at version v8`), stop it, append the `ALTER TABLE` line to `V3__create_transactions.sql`, start again. What happened?

**Solution.** The application refused to start:

```terminal
Validate failed: Migrations have failed validation
Migration checksum mismatch for migration version 3
-> Applied to database : 1489941824
-> Resolved locally    : -1294817669
Either revert the changes to the migration, or run repair to update the schema history.
```

| Step | What Flyway did |
|---|---|
| 1 | read the history table: V3 was applied, with checksum 1489941824 |
| 2 | computed the checksum of the V3 file on disk: -1294817669 |
| 3 | they differ, so the file no longer describes what was done to this database |
| 4 | refused to go on rather than guess |

Now the reason this is a trap: with the in-memory development database, the same edit goes unnoticed, because every start is a brand-new database that runs all migrations from V1. Your tests stay green. The failure waits for the first database that already exists, which is the bank's real one (lesson 41's file database). Lesson 10 showed the same message for an edited seed file; here a schema change meets it.
:::

:::tryit With your assistant: ask for the migration
**Predict first.** Ask your assistant: "Add an optional memo of up to 140 characters to the transactions table." Before reading the answer, write down the three things you will check in it.

**Where to look.** It should be a new file named with the next version, `V8__…sql`, not an edit of V3 or any applied migration; the column should be `VARCHAR(140)` with no `NOT NULL` and no default; and it should not touch any other table. If it offers to "fix" a checksum error with Flyway's repair command, say no: repair rewrites the history to match an edited file, which is the opposite of the rule.
:::

## Step 5: the rules, in the core

**Before reading on:** "blank means none" must be decided somewhere. In the controller, the service, the mapper, or the browser? And what happens to the callers of `transfer` when its signature changes?

The service. Lesson 00's worked example put a business rule in the one box that has the facts and cannot be bypassed, and the same reasoning picks the service here:

- not the browser, because other clients (curl, a future mobile app) skip it, though the browser may also trim as a courtesy;
- not the controller, because other callers of the service would skip it;
- not a mapper, because then the stored row and the receipt could disagree.

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java (excerpt)
  @Transactional
  public TransferResult transfer(Long fromAccountId, Long toAccountId, BigDecimal amount, String memo, String username) {
    // … lesson 12 and 31's checks, unchanged …
    String note = normaliseMemo(memo);
    transactions.save(Transaction.transferOut(from.getId(), normalised, from.getBalance(), now, reference, note));
    transactions.save(Transaction.transferIn(to.getId(), normalised, to.getBalance(), now, reference, note));
    events.publishEvent(new TransferCompletedEvent(reference, from.getId(), to.getId(), normalised, now, note));
    return new TransferResult(reference, from.getId(), to.getId(), normalised, now, from.getBalance(), to.getBalance(), note);
  }

  /** "  rent " → "rent"; null, "" and "   " → null. The length limit (140) is the contract's and was checked at the door. */
  private static String normaliseMemo(String memo) {
    if (memo == null || memo.isBlank()) {
      return null;
    }
    return memo.strip();
  }
```

```diagram
{
  "figure": "48.4",
  "type": "boxes",
  "width": 500,
  "caption": "The memo is normalised once, in the service, and the same value then goes to both rows, the event and the receipt, so no two of them can disagree.",
  "look": "Look at the single crimson box: everything to its right receives the same note. A normalisation in any one mapper would make that output differ from the others.",
  "legend": [
    { "role": "backend", "label": "Ledger API" },
    { "role": "infra", "label": "database" }
  ],
  "nodes": [
    { "id": "in", "label": "\"  rent \"", "sub": "from the request", "role": "backend", "mono": true, "x": 0, "y": 75, "w": 110, "h": 44 },
    { "id": "n", "label": "normaliseMemo", "sub": "trim; blank → none", "role": "backend", "mono": true, "accent": true, "x": 150, "y": 75, "w": 140, "h": 44 },
    { "id": "rows", "label": "both rows", "sub": "OUT and IN", "role": "infra", "x": 360, "y": 0, "w": 140, "h": 40 },
    { "id": "ev", "label": "the event", "sub": "→ notifier", "role": "backend", "x": 360, "y": 77, "w": 140, "h": 40 },
    { "id": "res", "label": "the result", "sub": "→ receipt", "role": "backend", "x": 360, "y": 154, "w": 140, "h": 40 }
  ],
  "edges": [
    { "from": "in", "to": "n" },
    { "from": "n", "to": "rows", "label": "rent", "mono": true },
    { "from": "n", "to": "ev", "label": "rent", "mono": true },
    { "from": "n", "to": "res", "label": "rent", "mono": true }
  ]
}
```

The entity gains the column (`@Column(length = 140) private String memo;`, a getter, and a constructor that takes it, with the old six-argument constructor kept and passing `null`, so deposits and older tests are untouched). The event and the result each gain one record component, `String memo`, at the end.

**The signature changes, deliberately.** The service's `transfer` gains a parameter instead of getting a second, overloaded version. The compiler then refuses every call site that has not been updated, and its error list is the to-do list for step 6. That is also why the start state looks broken: the course-owned tests already call the new signature. At the start tag the application still builds and runs, but the backend's test sources do not compile:

```terminal
[ERROR] …/TransferServiceTest.java:[80,45] method transfer in class dev.ledger.transfer.TransferService cannot be applied to given types;
```

with the same error for `ConcurrentTransferTest` at four places. The tests pin the shapes: `transfer(from, to, amount, memo, username)`, and a `TransferResult` whose eighth component is the memo.

## Step 6: the compiler's list

**Before reading on:** after step 5, which classes in `ledger-app` must change, and which of them would compile fine and still lose the memo?

The compiler names one: `TransferController`, which calls `transfer` with four arguments and now must pass `request.getMemo()` as the fourth. The others compile without any change, and that is the part to own: the compiler catches a missing argument, not a missing field. Three classes copy fields from one shape to another, and each silently leaves the memo behind until someone adds a line.

| Class | Lesson | The line it needs | If you skip it |
|---|---|---|---|
| `TransferController` | 25 | `request.getMemo()` passed to the service | compile error (the compiler's list) |
| `ApiMapper.toApi(Transaction)` | 25 | `.memo(tx.getMemo())` | history rows have no memo |
| `ApiMapper.toApi(TransferResult)` | 25 | `.memo(r.memo())` | the receipt has no memo |
| `TransferNotifier` (twice) | 38 | `.memo(event.memo())` on both notices | the office never hears of it |
| `OverviewMapper.toActivityItem` | 51 | `.memo(notification.getMemo())` | the overview has no memo |

A null memo becomes an absent property on the wire with no extra code, because lesson 51 set Ledger's JSON to leave out null fields. The notifier keeps the memo as its own field: the message stays "You sent 12.50 to account 2", so any reader can show, hide or search the memo separately, and its log line still names only the reference and the account numbers. Free text typed by a user does not belong in a log.

With step 6 done, the backend's tests compile again and `TransferMemoTest` passes: the memo reaches the receipt, both rows and both notices, trimmed; no memo or a blank one is absent everywhere and `NULL` in the column; 141 characters is a 400 that moves nothing.

:::tryit With your assistant: hand over step 6
**Predict first.** After step 5 compiles in `ledger-core`, ask your assistant to "make ledger-app compile and carry the memo everywhere a transfer is shown or sent". Before reading its change, list the five places from the table above.

**Where to look.** Check that it found all five, not only the one the compiler named; that the notifier sets `.memo(...)` on both notices and leaves `.message(...)` unchanged; that no log line gained the memo; and that it did not normalise the memo again in a mapper. Then run `./mvnw -q test -Dgroups=lesson-48` in `apps/ledger-api` and let the test be the referee.
:::

## Step 7: the screens

**Before reading on:** the Angular client was regenerated in step 3 and its models have `memo?: string`. Why would the receipt still fail to compile?

Because the transfer form does not use the generated models for its types. Lessons 17 to 21 wrote three interfaces by hand in the data-access library (`TransferRequest`, `TransferResponse`, `Transaction`), and lesson 26 moved the calls to the generated client but kept those interfaces. The generator never touches them. So `receipt.memo` in the template is an error until `memo?: string` is added to the hand-written copies. That is the cost of keeping a hand-written copy of a generated shape: it is a second place to change, and nothing reminds you.

Then the form. Three small changes in `transfer-form.ts`:

```ts libs/web/feature-accounts/src/lib/transfer-form.ts (the three changes)
  memo: string;                                          // in TransferModel: a text box's "nothing" is ''
  const EMPTY_TRANSFER: TransferModel = { fromAccountId: null, toAccountId: null, amount: null, memo: '' };
  maxLength(schemaPath.memo, 140, { message: 'A memo can be at most 140 characters' });   // in the schema, NOT required()
  // in the submission action, the request leaves the property out when the box is empty:
  this.transfers.transfer({ fromAccountId, toAccountId, amount: amount.toFixed(2), ...(memo.trim() ? { memo: memo.trim() } : {}) }),
```

The `maxLength` rule is lesson 20's kind of courtesy check: it tells Alice before the round trip, and the server's 400 is still the rule that counts. The spread at the end is how "absent" is written in TypeScript: if the trimmed memo is empty, the object gets no `memo` key at all, rather than `memo: ''`.

The template gains a field labelled "Memo (optional)" with id `transfer-memo`, and each of the four screens gains one `@if` block that shows the memo only when there is one. All four use `{{ }}`, which Angular escapes, so a memo containing `<script>` is shown as those characters, not run. Writing `[innerHTML]="notification.memo"` would hand a user's text to the browser as HTML, which is how cross-site scripting starts; the shape check refuses it.

## Step 8: the whole path, and what it touched

**Before reading on:** you changed `TransferService.java`. What does `npx nx affected -t test,e2e` run?

The given end-to-end test already contains the two new scenarios: Alice pays Bob 12.50 with "rent" and finds it on the receipt, in her history, in the panel and in the overview; then Bob logs in and reads it. The page object needs a locator for the new field and an optional fourth argument to `send`, which is the last code change of the feature.

Then the question about Nx. Predict before reading on, because the answer surprised the course's own builder. Lesson 32 introduced `affected`: re-inspect only the rooms the work touched. The set of projects one change can affect is often called its **blast radius**. Ask Nx which projects a change to one file affects, using `--files` so the answer does not depend on git:

```terminal
$ npx nx show projects --affected --files=apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java --json
["dev.ledger:ledger-core","dev.ledger:ledger-app"]
$ … the same, --withTarget=test
[]
$ … the same, --withTarget=e2e
[]
```

A change to the heart of the transfer selects neither the backend's tests nor the end-to-end suite. Why? Since lesson 36, the `@nx/maven` plugin turns each Maven module into a project of its own (`dev.ledger:ledger-core` and the rest, with targets named `mvn-…`), and each `.java` file belongs to its module's project. The project whose `test` target the course actually runs, `ledger-api`, owns only the files directly in `apps/ledger-api`, and nothing tells Nx that it depends on its modules. The cache was never fooled (the inputs of `ledger-api`'s test target cover every source file of the server, so it re-ran when Java changed); only the *selection* was blind. Lesson 40 noticed the e2e side of this and parked it here.

There is a second gap. Since lesson 51 the end-to-end suite starts four programs, but its project lists only three in `implicitDependencies` (lesson 32's hand-drawn arrows): the rates office is missing, so a change there would not re-run the suite.

The repair is two lines. `apps/ledger-api/project.json` gains `"dev.ledger:ledger-app"` in its `implicitDependencies`, and `apps/ledger-web-e2e/project.json` gains `"rates-service"`. After that, from our run:

```terminal
TransferService.java          → dev.ledger:ledger-core, dev.ledger:ledger-app, ledger-api, dev.ledger:ledger-contract, ledger-web-e2e
                                (--withTarget=test → ["ledger-api"], --withTarget=e2e → ["ledger-web-e2e"])
routes/statements.ts          → notifications, ledger-web-e2e
transfer-form.html            → web-feature-accounts, ledger-web, ledger-web-e2e
rates-service/application.yaml → rates-service, ledger-web-e2e
```

```diagram
{
  "figure": "48.5",
  "type": "compare",
  "width": 520,
  "caption": "Before the repair a Java change stopped at the inferred Maven projects; one hand-drawn arrow connects them to the project whose tests the course runs, and through it to the end-to-end suite.",
  "look": "Look at the crimson arrow on the right: it is the only difference, and it is what makes the backend's tests and the e2e suite part of the blast radius of a Java change.",
  "legend": [
    { "role": "build", "label": "Nx projects" },
    { "line": "dashed", "label": "no dependency" }
  ],
  "left": { "title": "(a) before", "spec": { "type": "boxes", "nodes": [
    { "id": "core", "label": "ledger-core", "sub": "owns the .java", "role": "build", "mono": true, "x": 0, "y": 0, "w": 115, "h": 44 },
    { "id": "app", "label": "ledger-app", "role": "build", "mono": true, "x": 0, "y": 110, "w": 115, "h": 40 },
    { "id": "api", "label": "ledger-api", "sub": "test target", "role": "build", "mono": true, "x": 140, "y": 110, "w": 100, "h": 44 },
    { "id": "e2e", "label": "ledger-web-e2e", "role": "build", "mono": true, "x": 125, "y": 220, "w": 115, "h": 40 } ],
    "edges": [ { "from": "app", "to": "core", "label": "uses" }, { "from": "api", "to": "app", "style": "dashed" }, { "from": "e2e", "to": "api", "label": "tests" } ] } },
  "right": { "title": "(b) after", "spec": { "type": "boxes", "nodes": [
    { "id": "core", "label": "ledger-core", "sub": "owns the .java", "role": "build", "mono": true, "x": 0, "y": 0, "w": 115, "h": 44 },
    { "id": "app", "label": "ledger-app", "role": "build", "mono": true, "x": 0, "y": 110, "w": 115, "h": 40 },
    { "id": "api", "label": "ledger-api", "sub": "test target", "role": "build", "mono": true, "x": 140, "y": 110, "w": 100, "h": 44 },
    { "id": "e2e", "label": "ledger-web-e2e", "role": "build", "mono": true, "x": 125, "y": 220, "w": 115, "h": 40 } ],
    "edges": [ { "from": "app", "to": "core", "label": "uses" }, { "from": "api", "to": "app", "style": "accent" }, { "from": "e2e", "to": "api", "label": "tests" } ] } }
}
```

Two honest notes. The new arrow `ledger-api → dev.ledger:ledger-app` closes a cycle, because the plugin already draws `dev.ledger:ledger-app → ledger-api` (a module points at its parent POM). Nx accepts it here, `nx run ledger-api:build` still plans one task and lint passes, because no target follows dependencies through that loop; a cycle you know about and can explain is tolerable, and one you discover by accident is not. And the e2e suite now appears for almost any change, which is correct: it drives every program, so almost everything can break it.

:::yourturn Predict the blast radius
Before running anything, predict which projects are affected by a change to each file, after the repair. (a) `libs/notifications-contract/openapi/notifications-api.yaml`. (b) `libs/api-contract/openapi/ledger-api.yaml`. (c) `apps/rates-service/src/main/resources/application.yaml`. For each, also say whether `ledger-web` is in the list, and why or why not.
---
From the builder's run: (a) `notifications-contract`, `notifications-client`, `web-feature-accounts`, `ledger-web`, `ledger-web-e2e`, `notifications`, `ledger-api` and the `dev.ledger:*` modules. `ledger-web` is in it because lesson 39's panel uses the office's own generated client, the more coupled style lesson 51 described. (b) `api-contract`, `api-client`, `web-feature-accounts`, `ledger-web`, `ledger-web-e2e`, `web-feature-auth`, `web-data-access`, `ledger-api` and the `dev.ledger:*` modules: the presentation contract reaches every screen. (c) `rates-service` and `ledger-web-e2e` only, and not `ledger-web`: the browser never talks to the rates office, because the presentation contract absorbs it (lessons 46 and 51). The lesson's `blast-radius` check asks exactly these questions, one file per room. Neither contract drags in the other's client.
:::

The e2e suite itself is the last gate. A cold first run, right after both contracts were regenerated on a busy machine, hit Playwright's limit for starting the four programs (`Error: Timed out waiting 180000ms from config.webServer`) and passed when run again; a warm run took `7 passed (21.6s)`.

## Reviewing what comes back

Most of this lesson's lines are the kind an assistant writes in seconds. These are mistakes that a plausible-looking answer can contain, each one something the lesson's checks catch. Treat them as the review you would do.

:::yourturn Spot the flaw
Each line comes from an otherwise working change. Say what is wrong and what the user, or the next developer, would notice.

(a) In `ledger-api.yaml`, `TransferRequest` gets `required: [fromAccountId, toAccountId, amount, memo]`.
(b) The `Memo` schema gets `nullable: true`.
(c) The `ALTER TABLE` line is appended to `V3__create_transactions.sql`.
(d) In `TransferNotifier`: `.message("You sent " + amount + " to account " + event.toAccountId() + " — " + event.memo())`.
(e) In `TransferNotifier`: `log.info("Transfer {} memo {}", event.reference(), event.memo())`.
(f) In the office: `return { accountId, type, amount, reference, message, occurredAt, memo } as NewNotification;` with no check on `memo`.
(g) In the form: `this.transfers.transfer({ fromAccountId, toAccountId, amount: amount.toFixed(2), memo })`.
(h) In the panel: `<p class="memo" [innerHTML]="notification.memo"></p>`.
---
(a) A required request property breaks every existing client the day it ships: lesson 12's request without a memo becomes a 400. (b) A second spelling of "none": rows would carry `"memo": null`, and every reader must handle both null and absent. (c) Tests stay green on the fresh in-memory database; the first existing database refuses to start with a checksum mismatch (step 4). (d) The memo is glued into the message, so no reader can show, hide or search it separately, and transfers without one print " — null". (e) User text in the log: logs travel to places the data should not, and the memo is not needed to debug anything. (f) No validation, so `""`, numbers or 10,000 characters are stored; and a notice without a memo gets `memo: undefined` instead of no property. (g) An empty box sends `memo: ""`: the server turns it into none, but the request breaks the "absent" rule and the given form spec expects the property to be left out (and the browser no longer trims). (h) The user's text is inserted as HTML: a memo of `<img src=x onerror=…>` would run in Bob's browser. Use `{{ notification.memo }}`.
:::

:::yourturn Which room dropped it?
For each symptom, name the one file you would open first. (a) The receipt shows "rent", the history shows nothing in the Memo column. (b) The notices panel shows "rent", the overview's activity does not. (c) Bob's notice has the memo, Alice's statement for the month does not. (d) Alice can type 141 characters in the browser and is stopped; you then POST 141 characters straight to the office on port 3001 with a valid card. What do you expect, and which file decides it?
---
(a) `ApiMapper.toApi(Transaction)`: the receipt comes from the other `toApi` (the result), so the service and the column are fine if the receipt shows it; check the mapper first, then that `Transaction` maps the column. (b) `OverviewMapper.toActivityItem`: the panel reads the office directly, the overview reads it through the mapper. (c) `apps/notifications/src/routes/statements.ts`: the office stored the memo (Bob's notice proves it), so only the statement line is missing it. (d) A 400 problem naming `memo`, decided by `parseNewNotification` in `routes/notifications.ts`; the office checks by hand because its types vanish when it runs. We sent an empty memo straight to the finished office and got `400` with `"errors":[{"field":"memo","message":"memo, when present, must be 1 to 140 characters"}]`.
:::

:::tryit The memo, by hand
Start the four programs as in lesson 47's Try it (`npx nx serve notifications`, `npx nx serve rates-service`, `npx nx serve ledger-api`, `npx nx serve ledger-web`, each in its own terminal), log Alice in with lesson 29's command so that her card is in `$TOKEN`, then send two transfers:

```bash
curl -s -X POST localhost:8080/api/transfers -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"fromAccountId":1,"toAccountId":2,"amount":"12.50","memo":"  rent "}'
curl -s -X POST localhost:8080/api/transfers -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"fromAccountId":1,"toAccountId":2,"amount":"1.00","memo":"   "}'
```

**Predict first.** For each reply: is there a `memo` key, and if so, exactly what does it contain? Then predict what this month's statement line for the first transfer ends with.

**Where to look.** Our run: the first reply, on freshly started programs (Alice 100.00, Bob 50.00), ended `…,"fromBalanceAfter":"87.50","toBalanceAfter":"62.50","memo":"rent"}`, trimmed; the second had no `memo` key at all. Then `curl -s "localhost:3001/statements/1?month=$(date -u +%Y-%m)" -H "Authorization: Bearer $TOKEN"` printed the line `2026-12-22        -12.50  LDG-97D3-1  You sent 12.50 to account 2  (memo: rent)`, and the 1.00 line had nothing after its message. Open Alice's history page in the browser: the Memo column is filled on one row only. Stop the four programs with Ctrl+C.
:::

## The complete map

This was the course's last addition. Here is the workspace as it now stands, every folder built:

```diagram
{
  "type": "map",
  "view": "workspace",
  "builtThrough": "48",
  "figure": "48.6",
  "caption": "The finished workspace: one contract generates both the Angular client and the Spring interfaces, the server is three Maven modules, and the notifications service sits beside them, all in one Nx workspace.",
  "look": "Look at the contract in the middle: today's feature started there, and every arrow out of it is a place the memo appeared without anyone typing it by hand."
}
```

The workspace view draws folders, and it has no room for the second and third contracts. The services view draws the same finished system as running programs and the contracts between each pair:

```diagram
{
  "type": "map",
  "view": "services",
  "builtThrough": "48",
  "figure": "48.7",
  "caption": "The finished system as programs: one Angular app, one Spring server that the browser talks to, two services behind it, and one contract for every pair that talks.",
  "look": "Look at the dashed lines: every one of them starts at a violet contract, and no solid arrow joins two programs without a contract between them. That is how Spring, OpenAPI and Angular fit together in Ledger."
}
```

Read Figure 48.7 as the answer to the question the course has been building towards: how do Spring, OpenAPI and Angular fit together in one workspace? Each program is written in its own framework: Angular in the browser, Spring for the server and the rates service, Express for the notifications office. None of them knows another's code. What joins each pair is an OpenAPI contract, printed into code on both sides (lessons 23 to 26, 37 and 46), so the two ends of every arrow agree field by field before anything runs. The browser talks only to `ledger-api` and its contract; that server composes the other two behind it (lesson 51), and every program checks the same card itself (lesson 47). Nx sits around all of it: it knows each program and each contract as a project, and today's memo showed it reading the graph to pick what a change can break.

```diagram
{
  "type": "map",
  "view": "stack",
  "builtThrough": "48",
  "figure": "48.8",
  "caption": "The server's stack has the layers lesson 00 drew: your code on Spring Boot on Spring Framework on libraries on the JVM, with Maven beside it and, since lesson 45, the shared parent POM it inherits from.",
  "look": "Look at how thin the top layer still is. The memo added about a hundred lines of your code and no new layer; everything under them was already there."
}
```

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "service",
  "builtThrough": "48",
  "figure": "48.9",
  "caption": "The path of one click, with the service in crimson as in lesson 00: the memo's one rule, blank means none, lives there, exactly where lesson 00 said rules live.",
  "look": "Look at the crimson box and compare it with lesson 00's Figure 0.7: the same box, for the same reason, at the end of the course."
}
```

## What you can now do

Not a summary of tools; a list of things you can now do without being told how.

- **Place a change.** Given a feature request, you can list the rooms it touches, in Ledger or a workspace shaped like it, and say which file in each: the contract first, the column in a new migration, the rule in the service, the mapping in the mappers, the courtesy check and the display in the browser.
- **Order it.** You can order the steps so that each one can be deployed alone: readers of a field before its writers, contracts before code, the screen last, and say what goes wrong in the reverse order.
- **Read what an assistant gives back.** You can spot a required field that should be optional, an edited migration, a rule in the wrong layer, a field glued into a message, user text in a log or rendered as HTML, a check written with `===`.
- **Follow a request.** You can follow one request from a click through the guard, the controller, the service, the repository and the database, across to the other services and back, and say what each one did with it, using the request id in each program's log.
- **Find which layer failed.** From a status code, a challenge header, a problem document, a compiler error or a Flyway message, you can name the program and the layer that produced it, and the likely cause.
- **Read the build.** You can say what Maven builds and why a module failed, what Nx will run for a change and why, and notice when the project graph is missing an arrow.
- **Ship it.** You can run the whole application from one packaged jar beside its services, with the secrets supplied from outside, and prove with one end-to-end test that a customer's whole journey works.

## Your task

:::recipe Carry an optional memo through every room, in team order
Work in `practice/`. Commands run from `practice/` unless a step says otherwise. After each step, the check named in its last line can be run to see that step land (from the course folder: `npm run check -- 48 --only <id>`).

1. **Start the lesson.** Press **Start lesson** in the Build tab. It adds `TransferMemoTest` (nine backend tests, tag `lesson-48`), moves `TransferServiceTest`, `TransferControllerTest` and `ConcurrentTransferTest` to the new `transfer` signature, adds the office's `memo.lesson-48.spec.ts`, the web library's `memo.lesson-48.spec.ts`, two scenarios at the end of `apps/ledger-web-e2e/src/transfer.spec.ts`, and the memo's CSS. From now until step 5 the backend's test sources do not compile; the application itself still builds and runs.

2. **The office's contract.** In `libs/notifications-contract/openapi/notifications-api.yaml`, add the `Memo` schema listed in "Step 1" under `components: schemas:`, just before `NotificationType:`. Add to `NewNotification` (after its `occurredAt` property) and to `Notification` (after its `occurredAt`, before `receivedAt`):

   ```yaml
           memo:
             $ref: '#/components/schemas/Memo'
   ```

   Do not add `memo` to any `required` list. Regenerate the office's types: `npx nx run notifications-contract:generate-ts`.

3. **The office reads and keeps it.** In `apps/notifications/src/routes/notifications.ts`, inside `parseNewNotification`: add `memo` to the destructuring line; add the memo check from "Step 2" after the `occurredAt` check; replace the last two lines (the `// Build the object…` comment and `return { accountId, … } as NewNotification;`) with:

   ```ts apps/notifications/src/routes/notifications.ts (end of parseNewNotification)
     // Build the object from the checked fields only: unknown extra properties in the body are dropped, not stored.
     // That is why a new contract field needs a line HERE: until this service names it, it is silently thrown away.
     const checked = { accountId, type, amount, reference, message, occurredAt } as NewNotification;
     return memo === undefined ? checked : { ...checked, memo: memo as string }; // no memo → no property, not `memo: undefined`
   ```

   In `apps/notifications/src/routes/statements.ts`, replace the `lines.push(…)` line inside the loop with the two lines listed in "Step 2". Run `npx nx test notifications` (all 37 pass) and `npx nx build notifications` (the compiler agrees). Check: `vitest-express`.

4. **Ledger's contract.** In `libs/api-contract/openapi/ledger-api.yaml`, under `components: schemas:`, just before `LoginRequest:`, add:

   ```yaml libs/api-contract/openapi/ledger-api.yaml (new schema)
       Memo:
         description: |
           A short note the sender attaches to a transfer ("rent"). OPTIONAL wherever it appears: it is never listed
           under `required`, so a client that has never heard of it keeps working, and a transfer without a memo has
           no `memo` property at all (absent, not null and not ""). The server trims it; a blank memo counts as none.
         type: string
         maxLength: 140            # → @Size(max = 140) on the generated request model
         example: rent
   ```

   and add the same two-line `memo: $ref: '#/components/schemas/Memo'` property as the last property of `ActivityItem` (after `reference`), `Transaction` (after `reference`), `TransferRequest` (after `amount`) and `Transfer` (after `toBalanceAfter`). Regenerate the Angular client: `npx nx run api-client:generate`. (The Java side regenerates by itself in the next Maven build.)

5. **The migration.** Create `apps/ledger-api/ledger-core/src/main/resources/db/migration/V8__add_transaction_memo.sql` with the content listed in "Step 4". Do not edit V1 to V7.

6. **The core.** In `ledger-core`:
   - `transaction/Transaction.java`: after the `reference` field add

     ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java (new field)
       /** The sender's note on a transfer (V8). Nullable: deposits have none, and neither does a transfer sent without one. */
       @Column(length = 140)
       private String memo;
     ```

     make the existing six-argument constructor delegate, `this(accountId, type, amount, balanceAfter, occurredAt, reference, null);`, and add a seven-argument constructor with the same body as before plus `this.memo = memo;`; give `transferOut` and `transferIn` a last parameter `String memo` that they pass to the seven-argument constructor (leave `deposit` alone); add `public String getMemo() { return memo; }` after `getReference()`.
   - `transfer/TransferCompletedEvent.java` and `transfer/TransferResult.java`: add `, String memo` as the last record component of each.
   - `transfer/TransferService.java`: add `String memo` before `String username` in `transfer`'s parameters, compute `String note = normaliseMemo(memo);` after `normalised`, pass `note` as the new last argument to `transferOut`, `transferIn`, the event and the result, and add the `normaliseMemo` method, all as listed in "Step 5" (add `@param memo the sender's optional note, as it arrived: may be null or blank` to the Javadoc).

7. **The app: follow the compiler, then the table.** In `ledger-app`:
   - `transfer/TransferController.java`: call `transferService.transfer(request.getFromAccountId(), request.getToAccountId(), request.getAmount(), request.getMemo(), currentUser.username())`.
   - `web/ApiMapper.java`: in `toApi(Transaction tx)` end the chain with `.reference(tx.getReference())` followed by `.memo(tx.getMemo());`, and in `toApi(TransferResult r)` with `.toBalanceAfter(r.toBalanceAfter())` followed by `.memo(r.memo());`.
   - `notifications/TransferNotifier.java`: on both `NewNotification`s, after `.occurredAt(event.occurredAt())`, add `.memo(event.memo())`. Change nothing in `.message(...)` and nothing in the log line.
   - `overview/OverviewMapper.java`: in `toActivityItem`, after `.reference(notification.getReference())`, add `.memo(notification.getMemo())` (and correct its comment: the overview now needs four of the notification's fields).

   In `apps/ledger-api` run `./mvnw -q test -Dgroups=lesson-48,lesson-12,lesson-13`, then `cd ../..`. Check: `junit-lesson-48`.

8. **The web.** In `libs/web/data-access/src/lib/transfer.ts` add `memo?: string;` as the last property of `TransferRequest` and of `TransferResponse`; in `transaction.ts` add it as the last property of `Transaction`. In `libs/web/feature-accounts/src/lib/`:
   - `transfer-form.ts`: add `maxLength` to the import from `@angular/forms/signals`, and make the three changes listed in "Step 7" (the model field, `EMPTY_TRANSFER`, the `maxLength` rule after the `min` rule, `memo` in the destructuring of `field().value()` and the spread in the request).
   - `transfer-form.html`: after the amount's `<div class="field">` block, add

     ```html libs/web/feature-accounts/src/lib/transfer-form.html (new field)
       <div class="field">
         <label for="transfer-memo">Memo (optional)</label>
         <input id="transfer-memo" type="text" [formField]="transferForm.memo" />
         @if (transferForm.memo().touched() && transferForm.memo().invalid()) {
           @for (error of transferForm.memo().errors(); track error.kind) {
             <p class="field-error">{{ error.message }}</p>
           }
         }
       </div>
     ```

     and inside the receipt's `<p class="success">`, after the reference sentence: `@if (receipt.memo; as memo) { <span class="memo">Memo: {{ memo }}</span> }`.
   - `transactions-page.html`: a `<th>Memo</th>` after the Reference header, a `<td class="memo">{{ transaction.memo }}</td>` after the reference cell, and `colspan="6"` instead of `5` on the empty row.
   - `notifications-panel.html`: after `<p class="message">…</p>`, `@if (notification.memo; as memo) { <p class="memo">{{ memo }}</p> }`.
   - `account-overview.html`: inside `<li class="activity">`, after `{{ item.message }}`, `@if (item.memo; as memo) { <span class="memo">{{ memo }}</span> }`.

   Run `npx nx test web-feature-accounts`. Check: `vitest-angular`.

9. **The end-to-end page object and the graph.** In `apps/ledger-web-e2e/src/pages/transfer.page.ts`: add a field `readonly memo: Locator;`, set it in the constructor with `this.memo = page.getByLabel('Memo');` (a substring match, so it finds "Memo (optional)"), and give `send` a fourth parameter `memo?: string` that fills it when present: `if (memo !== undefined) await this.memo.fill(memo);` before the click. In `apps/ledger-api/project.json` add `"dev.ledger:ledger-app"` as the last entry of `implicitDependencies`; in `apps/ledger-web-e2e/project.json` add `"rates-service"` as the last entry of its `implicitDependencies`. Run `npx nx show projects --affected --files=apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java --withTarget=test` and expect `["ledger-api"]`. Then `npx nx e2e ledger-web-e2e`; if the first run times out with `Timed out waiting 180000ms from config.webServer`, run it again. Checks: `blast-radius`, `e2e`.

10. **Check your work.** Press **Check my work** at the top of the lesson (from a terminal in the course folder: `npm run check -- 48`). The six checks read where the memo is in every file, run the backend's memo tests with lessons 12, 13, 38, 44, 46, 51 and 47, the office's and the web's specs, ask Nx for the blast radius of one file per room, and run the end-to-end suite. The backend and e2e checks take several minutes.
:::

## Takeaways

1. A feature that crosses every room is many small changes whose value is in their place and order: the optional field in both contracts, the column in a new migration, the one rule in the service, a line in each mapper and in the office's hand-written check, the screen last; readers of a field go live before its writers, because the reverse loses data without an error.
2. "Optional" must mean the same thing everywhere (absent, never `null` or `""`), and every copy of a rule or a shape that no tool generates, the office's check, the hand-written web types, the second contract's 140, is a place an assistant or a colleague will forget; the compiler finds missing arguments, not missing fields, so the tests and the review must.
3. `nx show projects --affected --files` tells you the blast radius of a change before you run anything; read it critically, because a graph can under-report (Ledger's did, until two `implicitDependencies` lines), and an under-reporting graph skips exactly the tests you needed.

## Suggested reading

- [OpenAPI 3.0.3 — Schema Object](https://spec.openapis.org/oas/v3.0.3#schema-object): `required`, `nullable` and `maxLength` in the specification's own words; the difference between a property that is absent and one that is null is defined there.
- [Flyway — Migrations](https://documentation.red-gate.com/flyway/flyway-concepts/migrations): versioned migrations and the checksums that produced step 4's error; read the part on `validate` and `repair` before ever running repair.
- [Nx — nx show projects](https://nx.dev/docs/reference/nx-commands#nx-show-projects): `--affected`, `--files` and `--withTarget`, the three options used to read the blast radius.
- [Nx — project configuration: implicitDependencies](https://nx.dev/docs/reference/project-configuration#implicitdependencies): the hand-drawn arrows of lessons 32, 40 and this lesson.
- [Angular — Signal Forms validation](https://angular.dev/guide/forms/signals/validation): `maxLength` and the other built-in rules the form uses as courtesy checks.
