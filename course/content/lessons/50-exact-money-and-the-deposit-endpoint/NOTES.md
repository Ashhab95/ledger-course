# Lesson 50 — builder notes (answer-key builder, 2026-12-22): lesson 11 split in two

Reading order: … 10 → **11** → **50** → 12 … (`curriculum.json`, phase 2). Tags: `lesson-50-start`, `lesson-50-solution`. Decision record: DECISIONS.md **D-P2M-13**. Raw material for the text: the second half of the current `11-deposits-transactions-money/lesson.md`, from "A double cannot count cents" to "The deposit endpoint" (the cut the writer and the cold reader proposed).

## Where the app stands
Before (lesson-11-solution): the journal exists and `AccountService.deposit` moves a balance and writes a ledger row in one transaction — but nothing calls it over HTTP, the arithmetic is a bare `balance.add(amount)`, and a `BigDecimal` in a response is still a JSON number.
After (lesson-50-solution): money has one rule in one class, leaves the API as a string, and `POST /api/accounts/{id}/deposits` exists. `lesson-50-solution` is the OLD `lesson-11-solution` plus the new `MoneyTest` (and two retagged tests).

## The delta (lesson-50-start → lesson-50-solution)
| File | Change |
|---|---|
| NEW `ledger-core/…/money/Money.java` | `SCALE = 4`, `DISPLAY_SCALE = 2`, `normalize` (`setScale(4, HALF_EVEN)`), `add`, `subtract`, `isPositive`, `format` (two decimals, `toPlainString`) |
| `ledger-core/…/account/Account.java` | constructor: `this.balance = Money.normalize(openingBalance)`; `deposit`: `Money.isPositive` + `Money.add` — an EDIT of the three lines the learner wrote in lesson 11 |
| `ledger-core/…/account/AccountService.java` | the ledger row gets `Money.normalize(amount)` instead of the raw amount — one edited line |
| NEW `ledger-app/…/config/MoneySerializer.java` | `@JacksonComponent`, `ValueSerializer<BigDecimal>`, `writeString(Money.format(value))` |
| NEW `ledger-app/…/account/DepositRequest.java`, `TransactionResponse.java` | validated request record (`@NotNull @DecimalMin("0.01")`), response record |
| `ledger-app/…/account/AccountController.java` | `@PostMapping("/{id}/deposits")` → 201 |

`lesson-50-start` adds (course-owned): `ledger-core/src/test/java/dev/ledger/money/MoneyTest.java` (NEW in this split, 6 tests), `DepositControllerTest`, `MoneyWireFormatTest` (both now `@Tag("lesson-50")`), and the `BankControllerTest` edit that tolerates string money.

## What lesson 11 now ends with (so this lesson can open on it)
```java
// Account.java at lesson-11-solution
public void deposit(BigDecimal amount) {
  if (amount == null || amount.signum() <= 0) {
    throw new IllegalArgumentException("deposit amount must be positive: " + amount);
  }
  this.balance = this.balance.add(amount);
}
// AccountService.java at lesson-11-solution
Transaction entry = Transaction.deposit(accountId, amount, account.getBalance(), Instant.now(clock), nextReference("DEP"));
```
Honest framing for the opening: lesson 11's arithmetic was correct for the amounts its test used (`BigDecimal` never loses a cent by itself); what it lacked was ONE agreed scale and rounding rule, and a wire format. `DepositServiceTest` compares with `isEqualByComparingTo`, which ignores scale — that is why it passed without `Money`, and why it still passes after.

## Real outputs
- At `lesson-50-start`: `Lesson 50 — 0/2 checks passed` (test sources do not compile: no `Money`, no `DepositRequest`).
- At `lesson-50-solution`: `Lesson 50 — 2/2 checks passed`; `./mvnw -q -B test -Dgroups=lesson-50,lesson-11` → `Checked: 14 test(s) in 4 class(es) ran in this invocation.`
- `MoneyTest` facts the text may use (all asserted): `0.1 + 0.2 != 0.3` as doubles; `Money.normalize(new BigDecimal("100")).toPlainString()` is `100.0000`; half-even ties: `0.00005 → 0.0000`, `0.00015 → 0.0002`, `0.00025 → 0.0002`; `Money.add(10, 15.5)` is `25.5000`; `Money.format(new BigDecimal("1E+2"))` is `100.00`.
- NOT RUN in this build: the curl session against a dev server for the new endpoint (the old lesson-11 notes have one; it was recorded against the same tree, re-run before quoting).

## For the writer
- Frontmatter `files`: the six files of the table. `prereqs`: 11. The quiz/hints of old lesson 11 that concern BigDecimal, the serializer or the endpoint belong here.
- Later lessons say "lesson 11" for string money, `Money`, `MoneySerializer`, `DepositRequest`, the deposit endpoint: those back-references now mean lesson 50 (CLAUDE.md's "Money is a JSON string from L11" too — the orchestrator's file). "Lesson 11's dirty checking / proxy / @Transactional" stay lesson 11.
- Lesson 11's "Try it" material that used `POST …/deposits` (curl) no longer has an endpoint at lesson-11-solution: lesson 11 is proved by `DepositServiceTest` and by reading the SQL log of that test; anything with curl moves here.

## Writer notes (2026-12-22): format-3 text written from the money half of old lesson 11
- Ideas in order: (1) a double cannot count cents (jshell table, binary picture, `decimal.Decimal`), (2) `NUMERIC(19,4)`, (3) one rule in one place: HALF_EVEN, the `Money` class, worked example from MoneyTest's asserted facts, the lines of lesson 11 that change (honest table: two lines of `Account.deposit` and the service's journal line were written in lesson 11; the constructor line dates from lesson 09), equals vs compareTo and why DepositServiceTest passed without `Money`, (4) money leaves as text: MoneySerializer, `@JacksonComponent` vs `@Configuration` (new compare figure of what each test builds), Jackson 2→3 renames as lookup, (5) the endpoint, the controller as lesson 11's promised colleague.
- Pictures: exact digits in the book (pictures.md, planned mapping for "11", now this lesson); the clerk writing plain digits on the reply slip; the door assistant from lesson 11 reused.
- Modelled on: the sequencing of the old lesson 11 money half (need → picture → type → column → rule → wire → endpoint), which followed Spilcă, *Spring Start Here*, for the web part (request record → controller method → response). No new book chapter was consulted for this split. Own words; nothing quoted.
- New figures: 50.2 (double vs BigDecimal storing 0.1), 50.4 (beans built by `@SpringBootTest` vs `@WebMvcTest`). 50.3 and 50.5 are old 11.7 and 11.8.
- Run this session (scratch worktree from `lesson-50-start`, task done from the text alone, removed afterwards):
  - start: `MoneyTest.java:[19,16] cannot find symbol` / `symbol: variable Money`.
  - after Money + Account + AccountService: ledger-core green (MoneyTest 6/6); `DepositControllerTest` `expected: 201 but was: 404` and `expected: 400 but was: 404`; `MoneyWireFormatTest` `expected: "{"amount":"100.00"}" but was: "{"amount":100.0000}"`.
  - finished: `./mvnw test` BUILD SUCCESS; `npm run check -- 50 --repo …` → 2/2.
  - server on port 18500: `{"amount":"25.00"}` → `{"id":1,…,"amount":"25.00","balanceAfter":"125.00",…,"reference":"DEP-BC799FE6"}`; `{"amount":0.1}` → `"amount":"0.10","balanceAfter":"125.10"`; GET account 1 → `"balance":"125.10"`; `0.00` → 400 `amount must be at least 0.01`; account 99 → 404.
- Reused from old lesson 11 notes (unchanged code): jshell results, the `@Configuration` experiment (`expected: "25.00" but was: 25.0`), Jackson 3 renames.
- Unverified / reasoned: JavaScript results in "What the browser does with it"; `0.135` HALF_UP; Python `round(0.5) == 0` (language fact).
- Deferral ledger: `Money.subtract` / refusing an overdraft → 12; Angular showing money strings → 16; money in the contract → 23. Picked up here: lesson 03 "BigDecimal and money in detail", lesson 04 "money as a JSON string", lesson 05 "exact number of decimals everywhere", lesson 09 "why BigDecimal / NUMERIC(19,4) / JSON string" (all still say `where: "lesson 11"` in their frontmatter; the orchestrator sweeps them).
- Validator 0 errors 0 warnings (3,098 prose words, 5 figures); render-check ✔.
