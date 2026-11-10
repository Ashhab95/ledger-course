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
