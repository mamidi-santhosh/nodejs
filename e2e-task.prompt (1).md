---
agent: playwright-e2e
description: Run one task - status, gate, fix, review, report, scenarios, testids, mocks, write, coverage (with an optional feature name).
---
Task (and feature if needed): ${input:task:status | gate | fix | review | coverage | report <feature> | scenarios <feature> | testids <feature> | mocks <feature> | write <feature>}

Interpret the task with the "Commands" table in the agent file and run exactly that: `status` = project progress from the Backlog and scenario counts (read-only, compact tables); `gate` = Phase 10 (no lint) plus the Definition-of-done checklist; `fix` = run the suite from `playwright-framework/`, diagnose and fix failures (never add sleeps or weaken assertions; max 3 attempts per failure; report suspected product defects with evidence); `review` = review `playwright-framework/` against the strict POM contract and the Phase 10 static checks (no lint) and return findings (fix only what I approve); `coverage` = cross-check `COVERAGE.md` against the spec titles; `report <feature>` = Phase 11b (run that feature's tests; the success/failure PDFs under `reports/test-case-results/` are written automatically; report their paths and counts); `scenarios|testids|mocks <feature>` = Phase 5 | 6 | 7 only; `write <feature>` = Phases 1, 5-10 for that feature.
Keep output compact; do not touch anything outside the task's scope.
