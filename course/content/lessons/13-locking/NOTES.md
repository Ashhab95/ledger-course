# Lesson 13 — writer notes (P4)

## Sources of truth
- Diffs: `lesson-12-solution..lesson-13-start` (ConcurrentTransferTest; FlywayMigrationTest relaxed to `containsSubsequence` + balance looked up by name because V4 adds a column) and `lesson-13-start..lesson-13-solution`.
- Real output, throwaway worktree of `lesson-13-solution` (removed afterwards):
  - Solution: lesson-13 group passes; show-sql shows 84 `select … for update` and 84 `update accounts … where id=? and version=?` (40 racing + 2 sequential transfers × 2 accounts).
  - Experiment, unordered locking (from, then to): 25 × `Deadlock detected. The current transaction was rolled back.`, `CannotAcquireLockException`, test errors (two runs, same result).
  - Experiment, `findById` (no pessimistic lock) with `@Version`: `ObjectOptimisticLockingFailureException: Unexpected row count (expected row count 1 but was 0) [update accounts set balance=?,opened_at=?,owner_name=?,version=? where id=? and version=?]`.
  - Experiment, no lock and `@Version` replaced by `@Transient`: runs gave `expected: 2000.00 but was: 1993.0000`, a pass, and `but was: 2010.0000`.
  - Experiment, `LOCK_TIMEOUT` removed: 3/3 runs passed (the lesson says so; the timeout is headroom).
  - Timing probe (temporary test, deleted): 2000 sequential transfers after warm-up → 207 µs per transfer; a trivial loop → 1.76 ns per iteration. Scaled table arithmetic: 207 µs → 207,000 s ≈ 2.4 days; 7 × 207 µs ≈ 1.45 ms → ≈ 16.8 days; 1 s → 1e9 s ≈ 31.7 years; 10 s ≈ 317 years.
  - H2 startup log: `Isolation level: READ_COMMITTED [default READ_COMMITTED]`.
  - Both lesson checks pass against the worktree.

## Docs fetched (2026-11-09)
- https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html (@Lock on query methods)
- Jakarta Persistence 3.2 spec, §3.5 (downloaded HTML; quotes on PESSIMISTIC_WRITE "force serialization" and "obtained immediately and retained until transaction T1 completes"; OptimisticLockException on version mismatch; pessimistic locking on entities without versions).
  - The curriculum URL `https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2#locking-and-concurrency` returns **404**; the lesson uses `…/jakarta-persistence-spec-3.2.html#a2052` (verified anchor id for §3.5).
- https://www.h2database.com/html/commands.html#set_lock_timeout (default 1000 ms; URL form `;LOCK_TIMEOUT=10000`)
- https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html (@Query, @Param)
- https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html (isolation default)

## Unverified / judgement calls
- The worked example's interleaving (T2 queued on row A while T1 completes) is the logical consequence of ordered locking; it is not a captured log of one specific run.
- Figure 2.17's time axis is schematic (equal-width steps), labelled with the measured ~0.2 ms per transfer.

## Prof-notes rewrite (2026-12-12)

**What changed.** lesson.md rewritten in the prof-notes style around the race-condition treatment of the COMP 310 notes: an interleaving table (Worked 13.1), snapshot panels of row A (Figure 13.1), "how many final balances are possible?" (Your turn 13.1: C(4,2) = 6 interleavings, 2 → 997.00, 2 → 990.00, 2 → 1007.00), a deadlock cycle vs queue panel (13.3), an ordered-lock timeline (13.4) and a lock-lifetime timeline (13.5). Carried example: the test's Race A / Race B (1000.00 each), one A→B 10.00 meeting one B→A 7.00. Figures 13.1–13.5, all width ≤ 520 (were 640). Boxes: 2 keyidea, 2 worked, 4 yourturn, 1 trap, 1 tryit, 2 docs. `minutes` 70 → 85. quiz.json q1: example totals changed to the ones measured now (1993.00 / 2017.00); file re-serialised with indent 2. hints.json unchanged.

**New real numbers (throwaway worktree of the reference, removed afterwards).** `ConcurrentTransferTest#fortyRacingTransfersPreserveTheTotalAndAllSucceed` copied with a probe (collects failures instead of rethrowing, prints balances, counts successes per direction; `futures` are in task order, so even index = A→B):
- **lesson-13-start code (= lesson 12's TransferService, version test removed because it calls `getVersion()`)**, 14 runs. Every run 18–22 of 40 failed with `CannotAcquireLockException`, root message `Transaction N has been chosen as a deadlock victim. Details:`. Balances (A, B): 974/1043, 1008/982, 960/1030, 994/1023, 977/1016, 984/996, 977/1016, 1001/1006 (first batch, 8 runs: totals 1980–2017), then with per-direction counts: okAB/okBA 10/10 → expected A 970, got 984/1016; 10/10 → 970, got 1008/999; 13/7 → 919, got 984/1016; 15/5 → 885, got 977/1016; 11/10 → 960, got 977/1016; 20/1 → 807, got 967/1023. The lesson's table shows the second batch.
- **lesson-13-solution with `findByIdForUpdate` → `findById` (ordered, `@Version` kept)**, 4 runs: 7, 7, 8, 6 succeeded; 33, 33, 32, 34 `ObjectOptimisticLockingFailureException`, message `Unexpected row count (expected row count 1 but was 0) [update accounts set balance=?,opened_at=?,owner_name=?,version=? where id=? and version=?]`; balances always equal the expected value from the committed transfers (e.g. 2 A→B + 5 B→A → A 1015.00).
- **lesson-13-solution with locking from-then-to (pessimistic, unordered)**, 3 runs: 0/19, 19/0, 0/20 committed (okAB/okBA); 21, 21, 20 deadlock victims; balances consistent with what committed (A 1133.00, 810.00, 1140.00).
- **lesson-13-solution as is**: 40/40, A 940.00, B 1060.00 (twice); `ConcurrentTransferTest` 2 tests green three times, 2.3–2.9 s.
- Timing/scaled table (207 µs per transfer, 1.76 ns per loop iteration) reused from the earlier notes above; arithmetic re-checked.

**Unverified / reasoned.**
- "H2 locks each row as it updates it until commit, so transfers in opposite directions could each hold one row" explains the deadlock victims at lesson-12 code; the exact order in which Hibernate flushes the two UPDATEs was not inspected.
- Your turn 13.2 (`balance = balance - :amount` serialises but breaks the invariant check), 13.3 (ascending-order argument for three accounts) and 13.4 (8.1 ms ≈ 94 days) are reasoned.
- Try it: the failure of the race test with `findById` was run (probe), but the exact surefire text the learner sees (ExecutionException wrapping it) and "the version test still passes" are reasoned, not captured.
- Worked 13.2's interleaving is the logical consequence of ordered locking, not a captured log (as before).

**Kit wishes.** Figure 13.3(a) has two crossing "waits for" arrows inherent to the cycle; curved edges could separate them but would still cross. Render-check pending (no course server on :4300).

**Validator:** 0 errors, 0 warnings, 2598 prose words (at the cap), 5 figures, 5/5 links ok.

**Follow-up (2026-12-12, same day).** All figures re-laid out at width 468 (x/w scaled by 0.89): at 520 they rendered 536px wide and failed render-check against the 530/487px columns. Render-check (course server on :4300) now passes in both themes; the "render-check pending" note above is superseded. Validator re-run after its update for the new directives: 0 errors.

**Figure pass (2026-12-12).** Figure 13.3 re-laid out as a square (T1 and row B on top, row A and T2 below) in both panels: the two "waits" arrows of (a) no longer cross and the four arrows visibly close a loop, while (b) shows the same square with the loop open; the dashed arrows are now labelled "waits" (the accent "waits" in (a) was otherwise indistinguishable from a solid "holds"). One sentence added to the Look paragraph naming the loop. This resolves the earlier NOTES remark that the crossing was inherent. 13.2 side titles in backticks. Render-check ✔ (5 figures); validator 0 errors, 0 warnings.

## Intuition-first rewrite, format 3 (2026-12-22)

**Ideas, in order.** (1) Many slips at once: Tomcat's worker threads (default max 200, verified from spring-boot-tomcat 4.1.2 metadata `server.tomcat.threads.max`), so two transfers on one account really overlap. (2) The lost update: two officers, one page; read / compute / write-at-commit located in `TransferService`; trace table; isolation level as a JARGON box (lookup). (3) The race test's real runs against lesson-12 code (table reused from the 2026-12-12 notes). (4) Two cures: detect (version stamp, `@Version`, compared to compare-and-swap from COMP 310 L09 §9.5.3) versus prevent (page-in-use marker, `select … for update`, `@Lock(PESSIMISTIC_WRITE)`, washroom key from L09 §9.3); Ledger uses both. (5) Deadlock and one global lock order (smaller id first). (6) The lock timeout (scaled table) and lock lifetime = transaction; trap on `synchronized`.

**Carried example.** Alice 125.00 / Bob 50.00 (lesson 11's end state); T1 = Alice → Bob 40.00 (lesson 12's transfer), T2 = Bob → Alice 15.00 (the same 15.00 that lesson 14's history shows). Correct end 100.00 / 75.00. The traces with these numbers are reasoned from the mechanism (the version stamp value "3" is illustrative); every measured number comes from the race test's Race A / Race B.

**Pictures (pictures.md mappings for 13).** Two officers reading the same page and each writing back their own total = lost update; a version stamp on the page = optimistic locking; a "page in use" marker, second officer waits = pessimistic locking. Added inside the explanation (not new picture elements): the professor's washroom key for the row lock, and compare-and-swap as the bridge for optimistic locking. Deadlock stays in the branch (two officers each holding one page).

**Modelled on.** COMP 310 Prof-Notes Lecture 09 (§9.2 race conditions: the whiteboard tally, the shared-account interleaving table, "count the interleavings"; §9.3 washroom key; §9.4.4 deadlock at a doorway; §9.5.3 compare-and-swap). Sequencing of optimistic vs pessimistic after the race follows Walls, *Spring in Action*, the persistence chapters, in spirit only; no text used.

**Run for this rewrite (scratch worktree `.course-state/rewrite/wt-13` from lesson-13-start, removed afterwards).**
- After task steps 3–4 only (V4 + `@Version`): `Tests run: 2, Failures: 0, Errors: 1`, `java.util.concurrent.ExecutionException: org.springframework.orm.ObjectOptimisticLockingFailureException: Unexpected row count (expected row count 1 but was 0) [update accounts set balance=?,opened_at=?,owner_name=?,version=? where id=? and version=?] for entity [dev.ledger.account.Account with id '6']`. Quoted in the lesson (step 5 of the task).
- Full task followed from the text (files compared byte-for-byte with lesson-13-solution: identical). Test green twice; `-q` still prints the tests' own log (banner, `ReferenceGenerator ready` from `pool-3-thread-1..8`), so step 9 says so.
- Try-it experiment (sender-first `findByIdForUpdate`): 25 `WARN … Deadlock detected. The current transaction was rolled back.` lines; `Tests run: 2, Failures: 0, Errors: 1`; first cause `org.springframework.dao.CannotAcquireLockException`, deeper `Transaction 2 has been chosen as a deadlock victim`; version test passed. Ordered version restored afterwards.
- `npm run check -- 13 --repo <worktree>`: 2/2 passed.
- validate-content: 0 errors; remaining density warnings are in the trap box, a Your-turn solution and the git commands of the Try-it. terms-first-use reviewed. render-check: ✔ 7 figures, both themes, both target viewports, IDE open/closed, 640/1600 columns.

**Unverified / reasoned.** The `synchronized` trap (Java lock released before the proxy commits; not shared across server instances) is reasoned from lesson 11's proxy behaviour, not run. "H2 locks each row as it updates it until commit" as the cause of deadlock victims at lesson-12 code is still our reading (said so in the text). Your-turn solutions reasoned, arithmetic checked.

**Deferral ledger.** Parked: `@Query("select a from Account a where a.id = :id")` and `@Param` → lesson 14 (lesson 14 picks it up in its JPQL section). Marked lookup, not deferred: other isolation levels, Tomcat thread settings, how the race test starts its threads (`ExecutorService`), retrying after an optimistic failure. Nothing parked for lesson 13 by the pilot.

**No longer has a home.** The old opening three questions and answers panel (format 3 drops them). The `@Transactional` isolation attribute is now only a suggested-reading link. The Spring Data "@Query and named parameters" link moved to lesson 14.

**Split?** No: three big ideas (the race, two cures, ordering/deadlock), ~5,000 prose words.

**Deferrals picked up (added after the first commit).** Lesson 09 parked "the version column and locking on the accounts row" and lesson 11 parked "isolation (`ISOLATION_DEFAULT` in the log) … and two deposits into the same account at the same moment"; both are now named explicitly in the lead-in under Figure 13.1, the isolation-level JARGON box and the lost-update definition.
