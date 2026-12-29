---
agent: playwright-e2e
description: Pick the next `todo` feature from the Backlog and complete it end to end (checklist, test ids, mocks, tests, quality gate).
---
Open the Backlog table in `playwright-framework/COVERAGE.md`. Take the highest-priority row with status `todo` (or `in-progress`). If no backlog exists yet, run Phase 0 step 4 (build the backlog) first.
Run the full per-feature loop for it (Phases 1, 5-10), update its Backlog status, and print the gate table and the Definition-of-done checklist (mark the row `done` only if every item passes).
Use only the concepts R00 selects for this feature. Stop after this one feature.
