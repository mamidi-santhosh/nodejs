---
agent: playwright-e2e
description: ONE COMMAND - configure everything automatically (final folder structure, dependencies, browser, env, Playwright MCP), verify it, and build the project backlog. No questions.
---
Run Phase 0 (one-command init) now, fully automatically, without asking me anything:
1. Run `node .github/playwright-e2e/init.mjs --verify-mcp` from the app root and read its output (fix detection problems or failures as Phase 0 describes, max 3 attempts).
2. Confirm the Playwright MCP tools are available (tell me to press Start on the server in `.vscode/mcp.json` only if they are not).
3. Build the whole-project backlog in `playwright-framework/COVERAGE.md` from the app's routes and flows (status `todo`, concepts applied per feature).
4. Print one compact report: init checks, detected settings, backlog, and what still needs a human.
Do not edit `src/` and do not write feature tests. Finish with: "Next: /e2e-next-feature".
