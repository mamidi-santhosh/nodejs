#!/usr/bin/env node
// One-command bootstrap for the playwright-e2e agent kit.
// Run from the React app root:   node .github/playwright-e2e/init.mjs [options]
//
// It detects the project, creates the final folder structure (playwright-framework/), installs dependencies and the
// browser, writes the environment/config files, configures the Playwright MCP server for VS Code and verifies
// everything (test listing, smoke test, informational typecheck). It never edits application source files and never
// overwrites existing files (use --force to overwrite). No dependencies besides Node 18+.
//
// Options:
//   --name <folder>        framework folder name (default: playwright-framework)
//   --lang ts|js           default: ts when the app has tsconfig.json or .ts/.tsx files, else js
//   --port <n>             dev-server port (default: detected, else 3000)
//   --start "<command>"    app start command run from the app root (default: detected `<pm> run dev|start`)
//   --api-prefix </api>    API path prefix (default /api)
//   --no-install           skip npm install            --skip-browser  skip `playwright install chromium`
//   --no-verify            skip typecheck/smoke         --verify-mcp    handshake with the MCP server (needs network)
//   --force                overwrite existing files     --dry-run       print the plan only
//   --dump-templates <dir> write the embedded framework template files to <dir> (to inspect them) and exit
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

// ---------------------------------------------------------------- embedded framework template (final folder structure)
// Keys = file paths inside playwright-framework/; values = file contents as arrays of lines.
// Placeholders: {{PACKAGE_NAME}} {{PORT}} {{START_COMMAND}} {{API_PREFIX}}. Inspect with: node init.mjs --dump-templates ./out
const TEMPLATES = {
  ".env.example": [
    "# Copy to .env (gitignored). Never commit real values.",
    "# E2E_API_MODE: mock (default, no backend needed) | live (real backend)",
    "E2E_API_MODE=mock",
    "E2E_BASE_URL=http://localhost:{{PORT}}",
    "E2E_API_PREFIX={{API_PREFIX}}",
    "# Credentials (required only for E2E_API_MODE=live; mock mode uses placeholders)",
    "E2E_USERNAME=",
    "E2E_PASSWORD=",
    "# Optional: per-environment overrides are read from .env.<ENV> when ENV is set (ENV=staging npm run e2e)",
    "# Optional (blocked networks): E2E_CHROMIUM_PATH=  E2E_CHROMIUM_ARGS=--no-sandbox  E2E_VIDEO=off",
    ""
  ],
  ".gitignore": [
    "node_modules/",
    ".env",
    ".env.*",
    "!.env.example",
    "fixtures/.auth/",
    "reports/*",
    "!reports/.gitkeep",
    ""
  ],
  "COVERAGE.md": [
    "# E2E Scenario Coverage",
    "",
    "Status: planned -> automated(mock|live) -> passing | failing | blocked(reason)",
    "Mocked-from-code scenarios are unverified against the live backend until run with `E2E_API_MODE=live`.",
    "",
    "## Backlog (whole project)",
    "",
    "| # | Feature / route | Priority | Concepts applied | Status |",
    "|---|-----------------|----------|------------------|--------|",
    "| 1 | <feature> (/route) | P1 | | todo |",
    "",
    "## <feature>  (automated 0 / 0)",
    "",
    "| ID | Category | Scenario | Code evidence | Test | Status |",
    "|----|----------|----------|---------------|------|--------|",
    "| F1-01 | Happy | <scenario> | <file:component> | | planned |",
    ""
  ],
  "README.md": [
    "# Playwright E2E framework",
    "",
    "Self-contained Playwright framework (strict Page Object Model + custom fixtures) for the React app in the parent folder.",
    "Created by the playwright-e2e agent kit. Language: see file extensions (`.ts` or `.js`).",
    "",
    "## Folder structure",
    "```",
    "playwright-framework/",
    "├── tests/          Test specs - one file per feature (e.g. login.spec.ts)",
    "├── pages/          Page Object Models - locators + user actions per page (*.page.ts)",
    "├── components/     Reusable UI components used across pages (*.component.ts)",
    "├── fixtures/       Custom fixtures, auth setup, API mock modules (custom.fixture.ts, auth.setup.ts, mocks/)",
    "├── utils/          Helpers, constants, file reader, API mock helper, screenshot capture, results reporter",
    "├── config/         environment.ts + playwright.config.ts",
    "├── test-data/      Static test data (JSON) and mock API payloads (mocks/<feature>/)",
    "├── reports/        Generated output (gitignored): html/, test-results/, test-case-results/",
    "├── playwright.config.ts   Root entry that re-exports config/playwright.config.ts",
    "├── COVERAGE.md     Feature backlog + scenario checklist (status per scenario)",
    "├── .env.example    Environment keys (copy to .env; never commit .env)",
    "├── package.json  tsconfig.json  .gitignore  README.md",
    "```",
    "",
    "## Run",
    "```",
    "cd playwright-framework",
    "npm install && npx playwright install chromium     # first time only",
    "npm run e2e                                        # all tests (headless, mocked API by default)",
    "npx playwright test tests/<feature>                # one feature",
    "npm run e2e:ui                                     # UI mode",
    "npm run e2e:report                                 # open the HTML report",
    "```",
    "Live backend: set `E2E_API_MODE=live` and credentials in `.env`, then run again. Mock mode never contacts a backend.",
    "",
    "## Test-case result PDFs (created automatically after every run, pass or fail)",
    "```",
    "reports/test-case-results/",
    "├── <feature>/",
    "│   ├── success-test-case-screenshots.pdf     screenshots of the test cases that PASSED",
    "│   └── failure-test-case-screenshots.pdf     screenshots (+ error details) of the test cases that FAILED",
    "└── main/                                     the same two files covering ALL features executed in the run",
    "```",
    "Both files are always written; if nothing passed/failed the PDF says so. Each run refreshes the features it executed (and `main`).",
    "Setup/smoke tests are not reported. Disable with `E2E_RESULTS_PDF=off`; change the folder with `E2E_RESULTS_DIR`.",
    "",
    "## Rules (checked by the agent's quality gate)",
    "1. **Strict POM:** locators and interactions only in `pages/` and `components/`; specs call page-object methods; page objects are created only in `fixtures/custom.fixture`.",
    "2. Locator priority: role > label > placeholder > text > test id > CSS. No sleeps, no `force` clicks, no `networkidle`.",
    "3. One explicit test per scenario; the title starts with the scenario ID from `COVERAGE.md` (`F2-03 ...`).",
    "4. Secrets only in `.env` (`E2E_*` keys); never commit them.",
    "5. Mock data in `test-data/mocks/<feature>/`; unmocked API calls fail the test in mock mode.",
    ""
  ],
  "package.json": [
    "{",
    "  \"name\": \"{{PACKAGE_NAME}}\",",
    "  \"version\": \"1.0.0\",",
    "  \"private\": true,",
    "  \"description\": \"Playwright E2E framework (strict POM + fixtures) for the React app in the parent folder\",",
    "  \"scripts\": {",
    "    \"e2e\": \"playwright test\",",
    "    \"e2e:ui\": \"playwright test --ui\",",
    "    \"e2e:headed\": \"playwright test --headed\",",
    "    \"e2e:debug\": \"playwright test --debug\",",
    "    \"e2e:smoke\": \"playwright test --grep @smoke\",",
    "    \"e2e:report\": \"playwright show-report reports/html\",",
    "    \"e2e:typecheck\": \"tsc --noEmit\",",
    "    \"e2e:install\": \"playwright install chromium\"",
    "  }",
    "}",
    ""
  ],
  "playwright.config.ts": [
    "// Root entry so `playwright test`, VS Code and CI find the config. The real configuration lives in config/.",
    "export { default } from './config/playwright.config';",
    ""
  ],
  "tsconfig.json": [
    "{",
    "  \"compilerOptions\": {",
    "    \"target\": \"ES2022\",",
    "    \"module\": \"ESNext\",",
    "    \"moduleResolution\": \"bundler\",",
    "    \"strict\": true,",
    "    \"esModuleInterop\": true,",
    "    \"resolveJsonModule\": true,",
    "    \"skipLibCheck\": true,",
    "    \"forceConsistentCasingInFileNames\": true,",
    "    \"noEmit\": true,",
    "    \"types\": [\"node\"]",
    "  },",
    "  \"include\": [\"**/*.ts\"],",
    "  \"exclude\": [\"node_modules\", \"reports\"]",
    "}",
    ""
  ],
  "components/base.component.ts": [
    "// components/base.component.ts - gives components `page` BEFORE field initializers run",
    "import type { Page } from '@playwright/test';",
    "import { capture } from '../utils/capture';",
    "",
    "export abstract class BaseComponent {",
    "  constructor(protected readonly page: Page) {}",
    "",
    "  protected async capture(label: string): Promise<void> {",
    "    await capture(this.page, label);",
    "  }",
    "}",
    ""
  ],
  "config/environment.ts": [
    "// config/environment.ts - environment, base URLs and credentials. Values come from .env (never commit real secrets).",
    "import dotenv from 'dotenv';",
    "import path from 'node:path';",
    "",
    "const root = path.resolve(__dirname, '..');",
    "dotenv.config({ path: path.join(root, '.env'), quiet: true });",
    "if (process.env.ENV) dotenv.config({ path: path.join(root, `.env.${process.env.ENV}`), override: true, quiet: true });",
    "",
    "export type ApiMode = 'mock' | 'live';",
    "",
    "export const environment = {",
    "  baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:{{PORT}}',",
    "  apiMode: (process.env.E2E_API_MODE === 'live' ? 'live' : 'mock') as ApiMode,",
    "  video: (process.env.E2E_VIDEO as 'off' | 'on' | 'retain-on-failure' | undefined) ?? 'retain-on-failure',",
    "  // Blocked networks: use an already installed Chromium/Chrome instead of Playwright's download",
    "  chromiumPath: process.env.E2E_CHROMIUM_PATH || undefined,",
    "  chromiumArgs: process.env.E2E_CHROMIUM_ARGS ? process.env.E2E_CHROMIUM_ARGS.split(' ') : [],",
    "};",
    "",
    "export const apiMode: ApiMode = environment.apiMode;",
    "",
    "/** Live mode requires the real value; mock mode falls back to a placeholder so nothing blocks. Never log the value. */",
    "export function credential(name: string): string {",
    "  const value = process.env[name];",
    "  if (value) return value;",
    "  if (apiMode === 'live') throw new Error(`Missing env var ${name} (required for E2E_API_MODE=live)`);",
    "  return `mock-${name.toLowerCase()}`;",
    "}",
    ""
  ],
  "config/playwright.config.ts": [
    "// config/playwright.config.ts - main Playwright configuration (paths are relative to the framework root,",
    "// because the root playwright.config.ts re-exports this file).",
    "import { defineConfig, devices } from '@playwright/test';",
    "import { environment } from './environment';",
    "import { AUTH_STATE_PATH } from '../utils/constants';",
    "",
    "export default defineConfig({",
    "  testDir: './tests',",
    "  outputDir: './reports/test-results',",
    "  fullyParallel: true,",
    "  forbidOnly: !!process.env.CI,",
    "  retries: process.env.CI ? 2 : 0,",
    "  workers: process.env.CI ? 2 : undefined,",
    "  timeout: 30_000,",
    "  expect: { timeout: 5_000 },",
    "  reporter: [",
    "    ['html', { outputFolder: 'reports/html', open: 'never' }],",
    "    ['list'],",
    "    ['./utils/results-reporter'], // success/failure screenshot PDFs per feature + main (reports/test-case-results/)",
    "  ],",
    "  use: {",
    "    baseURL: environment.baseURL,",
    "    testIdAttribute: 'data-testid',",
    "    trace: 'on-first-retry',",
    "    screenshot: 'on', // final screenshot of every test (result PDFs)",
    "    video: environment.video,",
    "    launchOptions: { executablePath: environment.chromiumPath, args: environment.chromiumArgs },",
    "  },",
    "  projects: [",
    "    { name: 'setup', testDir: './fixtures', testMatch: /auth\\.setup\\.(ts|js)$/ },",
    "    {",
    "      name: 'chromium',",
    "      use: { ...devices['Desktop Chrome'], storageState: AUTH_STATE_PATH },",
    "      dependencies: ['setup'],",
    "    },",
    "    // Add firefox / webkit / mobile projects only when the plan includes them (reference 12).",
    "  ],",
    "  webServer: {",
    "    command: '{{START_COMMAND}}',",
    "    cwd: '..', // the React app root",
    "    url: environment.baseURL,",
    "    reuseExistingServer: !process.env.CI,",
    "    timeout: 120_000,",
    "  },",
    "});",
    "// Unauthenticated specs: test.use({ storageState: { cookies: [], origins: [] } });",
    ""
  ],
  "fixtures/auth.setup.ts": [
    "// fixtures/auth.setup.ts - runs once before the browser project; produces fixtures/.auth/user.json.",
    "// PLACEHOLDER: writes an empty (unauthenticated) state. The login feature replaces this with a real UI login",
    "// (mocked API in mock mode) and saves the authenticated storage state.",
    "import { test as setup } from '@playwright/test';",
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    "import { AUTH_STATE_PATH } from '../utils/constants';",
    "",
    "setup('prepare storage state (placeholder until login is automated)', async () => {",
    "  fs.mkdirSync(path.dirname(AUTH_STATE_PATH), { recursive: true });",
    "  fs.writeFileSync(AUTH_STATE_PATH, JSON.stringify({ cookies: [], origins: [] }));",
    "});",
    ""
  ],
  "fixtures/custom.fixture.ts": [
    "// fixtures/custom.fixture.ts - custom fixtures. Page objects are instantiated ONLY here.",
    "import { test as base, expect } from '@playwright/test';",
    "import { ApiMock } from '../utils/mockApi';",
    "import { installBaselineMocks } from './mocks/baseline.mocks';",
    "import { AppPage } from '../pages/app.page';",
    "",
    "type Fixtures = {",
    "  apiMock: ApiMock;",
    "  appPage: AppPage;",
    "  // register one fixture per page/component used by specs",
    "};",
    "",
    "export const test = base.extend<Fixtures>({",
    "  // auto: unmocked-call guard + baseline mocks are active in every test (mock mode only)",
    "  apiMock: [",
    "    async ({ page }, use) => {",
    "      const api = new ApiMock(page);",
    "      await api.guardUnmocked();",
    "      await installBaselineMocks(api);",
    "      await use(api);",
    "      if (!api.tolerateUnmocked) expect(api.unmocked, 'API calls without a mock').toEqual([]);",
    "    },",
    "    { auto: true },",
    "  ],",
    "  appPage: async ({ page }, use) => { await use(new AppPage(page)); },",
    "});",
    "",
    "export { expect };",
    ""
  ],
  "pages/app.page.ts": [
    "// pages/app.page.ts - the application root; used by the setup smoke test. Feature pages live next to it.",
    "import { expect } from '@playwright/test';",
    "import { BasePage } from './base.page';",
    "",
    "export class AppPage extends BasePage {",
    "  readonly path = '/';",
    "  readonly body = this.page.locator('body');",
    "",
    "  async expectLoaded(): Promise<void> {",
    "    await expect(this.body).toBeVisible();",
    "    await this.capture('Application loaded');",
    "  }",
    "}",
    ""
  ],
  "pages/base.page.ts": [
    "// pages/base.page.ts - parent of every page object",
    "import type { Page } from '@playwright/test';",
    "import { capture } from '../utils/capture';",
    "",
    "export abstract class BasePage {",
    "  abstract readonly path: string;",
    "  constructor(protected readonly page: Page) {}",
    "",
    "  async goto(): Promise<void> {",
    "    await this.page.goto(this.path);",
    "  }",
    "",
    "  /** Evidence screenshot for the feature PDF report. Call after a verified state. */",
    "  protected async capture(label: string): Promise<void> {",
    "    await capture(this.page, label);",
    "  }",
    "}",
    ""
  ],
  "reports/.gitkeep": [
    ""
  ],
  "tests/smoke.spec.ts": [
    "// tests/smoke.spec.ts - verifies tooling: server starts, browser launches, app responds.",
    "import { test } from '../fixtures/custom.fixture';",
    "",
    "// unauthenticated on purpose: independent of the login feature and of authenticated pages' API calls",
    "test.use({ storageState: { cookies: [], origins: [] } });",
    "",
    "test.describe('Setup smoke @smoke', () => {",
    "  test('S0-01 application loads', async ({ appPage, apiMock }) => {",
    "    apiMock.allowUnmocked(); // smoke only: the app may call APIs on load before baseline mocks exist",
    "    await appPage.goto();",
    "    await appPage.expectLoaded();",
    "  });",
    "});",
    ""
  ],
  "utils/capture.ts": [
    "// utils/capture.ts - attaches a labelled screenshot to the current test (used by the PDF feature report).",
    "import { test, type Page } from '@playwright/test';",
    "",
    "/** Disable with E2E_CAPTURE=off (faster runs / no evidence needed). */",
    "export const captureEnabled = process.env.E2E_CAPTURE !== 'off';",
    "",
    "export async function capture(page: Page, label: string): Promise<void> {",
    "  if (!captureEnabled) return;",
    "  const body = await page.screenshot();",
    "  await test.info().attach(label, { body, contentType: 'image/png' });",
    "}",
    ""
  ],
  "utils/constants.ts": [
    "// utils/constants.ts - shared constants",
    "import path from 'node:path';",
    "",
    "export const ROOT_DIR = path.resolve(__dirname, '..');",
    "export const TEST_DATA_DIR = path.join(ROOT_DIR, 'test-data');",
    "export const AUTH_STATE_PATH = path.join(ROOT_DIR, 'fixtures', '.auth', 'user.json');",
    "export const API_PREFIX = process.env.E2E_API_PREFIX ?? '{{API_PREFIX}}';",
    "export const UNMOCKED_STATUS = 599;",
    ""
  ],
  "utils/fileReader.ts": [
    "// utils/fileReader.ts - reads JSON test/mock data; works in ESM and CommonJS projects.",
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    "import { TEST_DATA_DIR } from './constants';",
    "",
    "/** Path is relative to test-data/, e.g. readJson<User[]>('users.json') or readJson('mocks/employees/GET_employees.200.json'). */",
    "export function readJson<T>(relativePath: string): T {",
    "  return JSON.parse(fs.readFileSync(path.join(TEST_DATA_DIR, relativePath), 'utf-8')) as T;",
    "}",
    ""
  ],
  "utils/helpers.ts": [
    "// utils/helpers.ts - common helpers. No sleeps here: synchronise with auto-waiting and web-first assertions.",
    "",
    "/** Unique suffix for records created by a test (avoids collisions across parallel workers/runs). */",
    "export const uniqueSuffix = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;",
    "",
    "// ---- Spring Boot response shapes: VERIFY against the project's real DTOs / @ControllerAdvice ----",
    "export const springError = (status: number, message: string, path: string, error = 'Error') => ({",
    "  timestamp: new Date().toISOString(), status, error, message, path,",
    "});",
    "",
    "export const springPage = <T>(content: T[], page = 0, size = 10, total = content.length) => ({",
    "  content,",
    "  number: page,",
    "  size,",
    "  totalElements: total,",
    "  totalPages: Math.max(1, Math.ceil(total / size)),",
    "  first: page === 0,",
    "  last: (page + 1) * size >= total,",
    "  empty: content.length === 0,",
    "});",
    ""
  ],
  "utils/mockApi.ts": [
    "// utils/mockApi.ts - API mocking for UI tests (mock mode) with request recording.",
    "// Route precedence: the LAST registered matching route runs first. The guard is registered first,",
    "// so specific mocks (registered later) win; unmatched API calls fall through to the guard.",
    "import type { Page } from '@playwright/test';",
    "import { apiMode } from '../config/environment';",
    "import { API_PREFIX, UNMOCKED_STATUS } from './constants';",
    "",
    "const API_PATTERN = `**${API_PREFIX}/**`;",
    "",
    "export type MockOptions = { status?: number; body?: unknown; headers?: Record<string, string>; delayMs?: number };",
    "export type RecordedCall = { method: string; url: string; body?: unknown };",
    "export type MockFn = (req: { url: URL; body?: unknown }) => MockOptions | Promise<MockOptions>;",
    "",
    "export class ApiMock {",
    "  readonly unmocked: string[] = [];",
    "  /** Smoke/setup only: tolerate calls without a mock (they are still answered with status 599). */",
    "  tolerateUnmocked = false;",
    "  private readonly calls: RecordedCall[] = [];",
    "",
    "  constructor(private readonly page: Page, private readonly mode = apiMode) {",
    "    // Record every API request (both modes) so specs can assert payloads/params without touching `page`.",
    "    page.on('request', (r) => {",
    "      if (!new URL(r.url()).pathname.startsWith(API_PREFIX)) return;",
    "      let body: unknown;",
    "      try { body = r.postDataJSON(); } catch { body = r.postData() ?? undefined; }",
    "      this.calls.push({ method: r.method(), url: r.url(), body });",
    "    });",
    "  }",
    "",
    "  allowUnmocked(): void {",
    "    this.tolerateUnmocked = true;",
    "  }",
    "",
    "  /** Requests seen so far, filtered by method and URL regex. */",
    "  requestsTo(method: string, url: RegExp): RecordedCall[] {",
    "    return this.calls.filter((c) => c.method === method.toUpperCase() && url.test(c.url));",
    "  }",
    "",
    "  /** Mock mode: any API call without a mock fails loudly instead of hitting a missing backend. */",
    "  async guardUnmocked(): Promise<void> {",
    "    if (this.mode !== 'mock') return;",
    "    await this.page.route(API_PATTERN, (route) => {",
    "      const r = route.request();",
    "      const line = `${r.method()} ${r.url()}`;",
    "      this.unmocked.push(line);",
    "      console.error(`[ApiMock] UNMOCKED ${line}`);",
    "      return route.fulfill({ status: UNMOCKED_STATUS, contentType: 'application/json', body: JSON.stringify({ error: 'UNMOCKED', request: line }) });",
    "    });",
    "  }",
    "",
    "  /** Data mocks: applied in mock mode only. Live mode uses the real backend. */",
    "  async mock(method: string, url: string | RegExp, opts: MockOptions = {}): Promise<void> {",
    "    if (this.mode === 'mock') await this.force(method, url, opts);",
    "  }",
    "",
    "  /** Dynamic data mock (search/paging/echo derived from the request): mock mode only. */",
    "  async mockFn(method: string, url: string | RegExp, fn: MockFn): Promise<void> {",
    "    if (this.mode === 'mock') await this.forceFn(method, url, fn);",
    "  }",
    "",
    "  /** Always applied (error / empty / edge states), even in live mode. */",
    "  async force(method: string, url: string | RegExp, { status = 200, body, headers, delayMs }: MockOptions = {}): Promise<void> {",
    "    await this.page.route(url, async (route) => {",
    "      if (route.request().method() !== method.toUpperCase()) return route.fallback();",
    "      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));",
    "      await route.fulfill({ status, contentType: 'application/json', headers, body: body === undefined ? undefined : JSON.stringify(body) });",
    "    });",
    "  }",
    "",
    "  /** Dynamic mock, always applied. */",
    "  async forceFn(method: string, url: string | RegExp, fn: MockFn): Promise<void> {",
    "    await this.page.route(url, async (route) => {",
    "      const req = route.request();",
    "      if (req.method() !== method.toUpperCase()) return route.fallback();",
    "      let body: unknown;",
    "      try { body = req.postDataJSON(); } catch { body = undefined; }",
    "      const { status = 200, body: out, headers, delayMs } = await fn({ url: new URL(req.url()), body });",
    "      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));",
    "      await route.fulfill({ status, contentType: 'application/json', headers, body: out === undefined ? undefined : JSON.stringify(out) });",
    "    });",
    "  }",
    "}",
    "// URLs with query strings: use a regex, e.g. /\\/api\\/employees(\\?.*)?$/",
    ""
  ],
  "utils/results-reporter.ts": [
    "// utils/results-reporter.ts - Playwright reporter: after EVERY run it writes, per feature, two screenshot PDFs",
    "// (created even when one of them has nothing to show):",
    "//   reports/test-case-results/<feature>/success-test-case-screenshots.pdf",
    "//   reports/test-case-results/<feature>/failure-test-case-screenshots.pdf",
    "//   reports/test-case-results/main/...  same two files for ALL features executed in the run",
    "// Feature = tests/<feature>.spec.ts (or the folder tests/<feature>/). Setup and smoke tests are not reported.",
    "// Screenshots = labelled captures from page objects (this.capture) + Playwright's final screenshot of each test.",
    "// Output folder override: E2E_RESULTS_DIR. Disable entirely: E2E_RESULTS_PDF=off.",
    "import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';",
    "import { chromium } from '@playwright/test';",
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    "import { execSync } from 'node:child_process';",
    "import { ROOT_DIR } from './constants';",
    "import { environment } from '../config/environment';",
    "",
    "type Shot = { label: string; src: string };",
    "type Rec = {",
    "  feature: string; id: string | null; title: string; passed: boolean; retries: number;",
    "  durationMs: number; error: string; shots: Shot[]; category?: string; scenario?: string; evidence?: string;",
    "};",
    "type Kind = 'success' | 'failure';",
    "",
    "const esc = (s: unknown) => String(s ?? '').replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c] as string));",
    "const stripAnsi = (s: string) => s.replace(/\\u001b\\[[0-9;]*m/g, '');",
    "",
    "function featureOf(file: string): string | null {",
    "  const m = file.replace(/\\\\/g, '/').match(/\\/tests\\/([^/]+?)(?:\\.spec\\.[tj]s|\\/)/);",
    "  return m && m[1] !== 'smoke' ? m[1] : null;",
    "}",
    "",
    "function readCoverage(): Map<string, { category: string; scenario: string; evidence: string }> {",
    "  const map = new Map<string, { category: string; scenario: string; evidence: string }>();",
    "  const file = path.join(ROOT_DIR, 'COVERAGE.md');",
    "  if (!fs.existsSync(file)) return map;",
    "  for (const line of fs.readFileSync(file, 'utf-8').split('\\n')) {",
    "    if (!/^\\|\\s*F\\d+-\\d+/.test(line)) continue;",
    "    const c = line.split('|').slice(1, -1).map((x) => x.trim());",
    "    map.set(c[0], { category: c[1], scenario: c[2], evidence: c[3] });",
    "  }",
    "  return map;",
    "}",
    "",
    "class ResultsReporter implements Reporter {",
    "  private readonly last = new Map<string, { test: TestCase; result: TestResult }>();",
    "",
    "  printsToStdio(): boolean { return false; }",
    "",
    "  onTestEnd(test: TestCase, result: TestResult): void {",
    "    this.last.set(test.id, { test, result }); // the last attempt (after retries) decides",
    "  }",
    "",
    "  async onEnd(_result: FullResult): Promise<void> {",
    "    if (process.env.E2E_RESULTS_PDF === 'off') return;",
    "    try { await this.generate(); } catch (e) { console.warn(`[results-reporter] PDFs not generated: ${(e as Error).message}`); }",
    "  }",
    "",
    "  private collect(): Rec[] {",
    "    const coverage = readCoverage();",
    "    const recs: Rec[] = [];",
    "    for (const { test, result } of this.last.values()) {",
    "      const feature = featureOf(test.location.file);",
    "      const outcome = test.outcome();",
    "      if (!feature || outcome === 'skipped') continue;",
    "      const passed = outcome === 'expected' || outcome === 'flaky';",
    "      const id = /^(F\\d+-\\d+)/.exec(test.title)?.[1] ?? null;",
    "      const shots: Shot[] = [];",
    "      for (const a of result.attachments) {",
    "        if (!a.contentType.startsWith('image/')) continue;",
    "        const buf = a.body ?? (a.path && fs.existsSync(a.path) ? fs.readFileSync(a.path) : undefined);",
    "        if (!buf) continue;",
    "        const label = a.name === 'screenshot' ? (passed ? 'Final state' : 'State at failure') : a.name;",
    "        shots.push({ label, src: `data:${a.contentType};base64,${buf.toString('base64')}` });",
    "      }",
    "      shots.sort((x, y) => Number(/^(Final state|State at failure)$/.test(x.label)) - Number(/^(Final state|State at failure)$/.test(y.label)));",
    "      const errors = (result.errors?.length ? result.errors : result.error ? [result.error] : []).map((e) => stripAnsi(e.message ?? '')).join('\\n\\n');",
    "      recs.push({ feature, id, title: test.title.replace(/^F\\d+-\\d+\\s*/, ''), passed, retries: result.retry, durationMs: result.duration, error: errors, shots, ...(id ? coverage.get(id) : {}) });",
    "    }",
    "    return recs.sort((a, b) => (a.feature + (a.id ?? 'zz')).localeCompare(b.feature + (b.id ?? 'zz'), undefined, { numeric: true }));",
    "  }",
    "",
    "  private html(title: string, kind: Kind, recs: Rec[], showFeature: boolean): string {",
    "    let commit = ''; try { commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'], cwd: ROOT_DIR }).toString().trim(); } catch { /* no git */ }",
    "    const mode = environment.apiMode;",
    "    const word = kind === 'success' ? 'Success' : 'Failure';",
    "    const colour = kind === 'success' ? '#1a7f37' : '#cf222e';",
    "    const rows = recs.map((r) => `<tr>${showFeature ? `<td class=\"nw\">${esc(r.feature)}</td>` : ''}<td class=\"nw\">${esc(r.id ?? '-')}</td><td>${esc(r.category ?? '')}</td><td>${esc(r.scenario ?? r.title)}</td><td>${esc(r.evidence ?? '')}</td><td class=\"nw\">${(r.durationMs / 1000).toFixed(1)}s</td></tr>`).join('');",
    "    const details = recs.map((r) => `<section class=\"tc\"><h3>${showFeature ? `${esc(r.feature)} &middot; ` : ''}${esc(r.id ?? '')} ${esc(r.scenario ?? r.title)} <span class=\"badge\" style=\"background:${colour}\">${kind === 'success' ? 'PASSED' : 'FAILED'}</span></h3>",
    "      <p class=\"meta\">${r.category ? `Category: ${esc(r.category)} | ` : ''}${r.evidence ? `Code evidence: ${esc(r.evidence)} | ` : ''}Test: ${esc(r.title)} | ${(r.durationMs / 1000).toFixed(1)}s${r.passed && r.retries > 0 ? ` | passed on retry ${r.retries}` : ''}</p>",
    "      ${r.error ? `<pre class=\"err\">${esc(r.error.slice(0, 1500))}</pre>` : ''}",
    "      <div class=\"shots\">${r.shots.map((s) => `<figure><img src=\"${s.src}\"/><figcaption>${esc(s.label)}</figcaption></figure>`).join('') || '<p><em>No screenshots captured.</em></p>'}</div></section>`).join('');",
    "    const empty = `<div class=\"empty\">${kind === 'success' ? 'No test cases passed in this run.' : 'No failed test cases in this run.'}</div>`;",
    "    return `<!doctype html><html><head><meta charset=\"utf-8\"><title>${esc(title)}</title><style>",
    "body{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1f2328;margin:0;font-size:12px}h1{font-size:24px;margin:0 0 4px}h2{font-size:16px;border-bottom:2px solid ${colour};padding-bottom:4px;margin-top:20px;page-break-after:avoid}",
    "h2.details{page-break-before:always;margin-top:0}h3{font-size:13px;margin:0 0 4px}.sub{color:#57606a;font-size:12px}",
    ".banner{border:1px solid #d4a72c;background:#fff8c5;padding:7px 10px;border-radius:6px;margin:10px 0}.live{border-color:#1a7f37;background:#dafbe1}",
    ".kpis{display:flex;gap:10px;margin:10px 0}.kpi{border:1px solid #d0d7de;border-radius:8px;padding:7px 14px}.kpi b{display:block;font-size:19px}",
    "table{border-collapse:collapse;width:100%;font-size:10.5px}.nw{white-space:nowrap}th,td{border:1px solid #d0d7de;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f6f8fa}",
    ".tc{page-break-inside:avoid;margin:14px 0;padding-top:6px;border-top:1px solid #d0d7de}.badge{color:#fff;font-size:9px;padding:2px 7px;border-radius:10px;vertical-align:middle}",
    ".meta{color:#57606a;margin:2px 0 6px;font-size:10.5px}.shots{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0;width:48%;page-break-inside:avoid}",
    "figure img{width:100%;border:1px solid #d0d7de;border-radius:4px}figcaption{font-size:9.5px;color:#57606a;margin-top:2px}",
    "pre.err{background:#ffebe9;border:1px solid #ff8182;padding:6px;white-space:pre-wrap;font-size:9.5px}.empty{margin:30px 0;padding:24px;border:2px dashed #d0d7de;border-radius:8px;text-align:center;font-size:15px;color:#57606a}",
    "</style></head><body>",
    "<h1>${esc(title)}</h1>",
    "<div class=\"sub\">${word} test cases | generated ${esc(new Date().toISOString().replace('T', ' ').slice(0, 16))} UTC${commit ? ` | commit ${esc(commit)}` : ''} | API mode: <b>${esc(mode)}</b></div>",
    "<div class=\"banner ${mode === 'live' ? 'live' : ''}\">${mode === 'live' ? 'Executed against the <b>live backend</b>. Screenshots may contain real data; review before sharing.' : 'Executed against <b>mocked API responses</b> derived from the application code. Data in the screenshots is mock data and does not prove the real backend returns these responses.'}</div>",
    "<div class=\"kpis\"><div class=\"kpi\"><b style=\"color:${colour}\">${recs.length}</b>${kind === 'success' ? 'passed' : 'failed'} test cases</div><div class=\"kpi\"><b>${new Set(recs.map((r) => r.feature)).size}</b>feature(s)</div><div class=\"kpi\"><b>${recs.reduce((n, r) => n + r.shots.length, 0)}</b>screenshots</div></div>",
    "${recs.length ? `<h2>Summary</h2><table><thead><tr>${showFeature ? '<th>Feature</th>' : ''}<th>ID</th><th>Category</th><th>Scenario</th><th>Code evidence</th><th>Time</th></tr></thead><tbody>${rows}</tbody></table>",
    "<h2 class=\"details\">Test cases and screenshots</h2>${details}` : empty}",
    "</body></html>`;",
    "  }",
    "",
    "  private async generate(): Promise<void> {",
    "    const recs = this.collect();",
    "    if (!recs.length) return; // nothing but setup/smoke ran",
    "    const outRoot = path.resolve(ROOT_DIR, process.env.E2E_RESULTS_DIR ?? 'reports/test-case-results');",
    "    const groups = new Map<string, Rec[]>();",
    "    for (const r of recs) groups.set(r.feature, [...(groups.get(r.feature) ?? []), r]);",
    "    groups.set('main', recs); // consolidated: every feature executed in this run",
    "",
    "    const browser = await chromium.launch({ executablePath: environment.chromiumPath, args: environment.chromiumArgs });",
    "    const written: string[] = [];",
    "    try {",
    "      for (const [name, list] of groups) {",
    "        const dir = path.join(outRoot, name);",
    "        fs.mkdirSync(dir, { recursive: true });",
    "        for (const kind of ['success', 'failure'] as Kind[]) {",
    "          const subset = list.filter((r) => (kind === 'success' ? r.passed : !r.passed));",
    "          const title = `${name === 'main' ? 'All features' : name} - ${kind === 'success' ? 'success' : 'failure'} test cases`;",
    "          const page = await browser.newPage();",
    "          await page.setContent(this.html(title, kind, subset, name === 'main'), { waitUntil: 'load' });",
    "          const file = path.join(dir, `${kind}-test-case-screenshots.pdf`);",
    "          await page.pdf({",
    "            path: file, format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' },",
    "            displayHeaderFooter: true, headerTemplate: '<span></span>',",
    "            footerTemplate: `<div style=\"font-size:8px;width:100%;text-align:center;color:#57606a\">${esc(title)} - page <span class=\"pageNumber\"></span> / <span class=\"totalPages\"></span></div>`,",
    "          });",
    "          await page.close();",
    "          written.push(path.relative(ROOT_DIR, file));",
    "        }",
    "      }",
    "    } finally {",
    "      await browser.close();",
    "    }",
    "    const pass = recs.filter((r) => r.passed).length;",
    "    console.log(`\\n[results-reporter] ${pass} passed / ${recs.length - pass} failed -> ${path.relative(ROOT_DIR, outRoot)}/ (${written.length} PDFs: <feature>/ and main/)`);",
    "  }",
    "}",
    "",
    "export default ResultsReporter;",
    ""
  ],
  "fixtures/mocks/baseline.mocks.ts": [
    "// fixtures/mocks/baseline.mocks.ts - API calls the app makes on every page load / after login.",
    "// Fill from the app code (current-user, permissions, config, token refresh) when the first feature needs them.",
    "// Add a \"derived from: <file>\" comment per route; provided mock JSON lives in test-data/mocks/baseline/.",
    "import type { ApiMock } from '../../utils/mockApi';",
    "",
    "export async function installBaselineMocks(api: ApiMock): Promise<void> {",
    "  void api; // no baseline calls registered yet",
    "}",
    ""
  ],
  "test-data/mocks/.gitkeep": [
    ""
  ]
};

const MCP_VERSION = '0.0.88'; // verified version of @playwright/mcp (bump after re-verifying flags)
const isWin = process.platform === 'win32';

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined; };

const dumpDir = opt('dump-templates');
if (dumpDir) {
  for (const [rel, lines] of Object.entries(TEMPLATES)) {
    const out = path.join(dumpDir, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, lines.join('\n'));
  }
  console.log(`Wrote ${Object.keys(TEMPLATES).length} template files to ${dumpDir}`);
  process.exit(0);
}

const appRoot = process.cwd();
const results = []; // { step, status: 'ok'|'warn'|'fail'|'skip', note }
const log = (step, status, note = '') => {
  results.push({ step, status, note });
  const icon = { ok: 'OK  ', warn: 'WARN', fail: 'FAIL', skip: 'SKIP' }[status];
  console.log(`[${icon}] ${step}${note ? ' - ' + note : ''}`);
};

const run = (cmd, args, cwd, extra = {}) =>
  spawnSync(cmd, args, { cwd, encoding: 'utf-8', shell: isWin, ...extra });

// ---------------------------------------------------------------- detection
const appPkgFile = path.join(appRoot, 'package.json');
if (!fs.existsSync(appPkgFile)) {
  console.error('No package.json here. Run this from the React app root.');
  process.exit(2);
}
const appPkg = JSON.parse(fs.readFileSync(appPkgFile, 'utf-8'));
const deps = { ...appPkg.dependencies, ...appPkg.devDependencies };
if (!deps.react) console.warn('[WARN] "react" not found in package.json dependencies: continuing anyway.');

const exists = (...p) => fs.existsSync(path.join(appRoot, ...p));
const hasTsFiles = () => {
  const walk = (dir, depth = 0) => {
    if (depth > 3 || !fs.existsSync(dir)) return false;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory() ? walk(full, depth + 1) : /\.(ts|tsx)$/.test(e.name)) return true;
    }
    return false;
  };
  return walk(path.join(appRoot, 'src'));
};
const lang = opt('lang') ?? (exists('tsconfig.json') || hasTsFiles() ? 'ts' : 'js');

const pm = exists('pnpm-lock.yaml') ? 'pnpm' : exists('yarn.lock') ? 'yarn' : 'npm';
const runScript = (s) => (pm === 'npm' ? `npm run ${s}` : pm === 'yarn' ? `yarn ${s}` : `pnpm ${s}`);
const scripts = appPkg.scripts ?? {};
const startScript = ['dev', 'start', 'serve'].find((s) => scripts[s]);
const startCommand = opt('start') ?? (startScript ? runScript(startScript) : undefined);

function detectPort() {
  const fromFlag = opt('port');
  if (fromFlag) return Number(fromFlag);
  const text = startScript ? String(scripts[startScript]) : '';
  const m = text.match(/--port[ =](\d{2,5})/) ?? text.match(/PORT=(\d{2,5})/) ?? text.match(/-p[ =](\d{2,5})/);
  if (m) return Number(m[1]);
  for (const f of ['vite.config.ts', 'vite.config.js', 'vite.config.mjs']) {
    if (exists(f)) {
      const v = fs.readFileSync(path.join(appRoot, f), 'utf-8').match(/port\s*:\s*(\d{2,5})/);
      return v ? Number(v[1]) : 5173;
    }
  }
  if (deps.vite) return 5173;
  return 3000; // CRA, Next.js, webpack-dev-server default
}
const port = detectPort();
const apiPrefix = opt('api-prefix') ?? '/api';
const name = opt('name') ?? 'playwright-framework';
const fw = path.join(appRoot, name);
const baseUrl = `http://localhost:${port}`;
const bundler = deps.next ? 'Next.js' : deps.vite ? 'Vite' : deps['react-scripts'] ? 'Create React App' : 'unknown bundler';
const ssoLibs = ['oidc-client-ts', 'react-oidc-context', '@azure/msal-react', '@azure/msal-browser', '@okta/okta-react', 'keycloak-js', '@auth0/auth0-react']
  .filter((d) => deps[d]);

console.log('\n=== playwright-e2e init ===');
console.log(`App root     : ${appRoot}`);
console.log(`Framework    : ${name}/  (${lang === 'ts' ? 'TypeScript' : 'JavaScript'}, own package.json)`);
console.log(`App          : React, ${bundler}, package manager ${pm}`);
console.log(`Start command: ${startCommand ?? '(none found: use --start)'}   Base URL: ${baseUrl}   API prefix: ${apiPrefix}`);
if (ssoLibs.length) console.log(`SSO libraries: ${ssoLibs.join(', ')}  -> login automation for SSO is NOT handled by this kit yet (flag it, do not improvise)`);
console.log('');

if (!startCommand) {
  console.error('Could not detect a start script (dev/start/serve). Re-run with --start "<command>".');
  process.exit(2);
}
if (flag('dry-run')) { console.log('Dry run: nothing written.'); process.exit(0); }

// ---------------------------------------------------------------- scaffold
const placeholders = {
  '{{PACKAGE_NAME}}': `${name}`.toLowerCase().replace(/[^a-z0-9-_]/g, '-'),
  '{{PORT}}': String(port),
  '{{START_COMMAND}}': startCommand.replace(/\\/g, '\\\\').replace(/'/g, "\\'"),
  '{{API_PREFIX}}': apiPrefix,
};
const created = []; const skipped = [];

function writeTemplates(dstRoot) {
  for (const [rel, lines] of Object.entries(TEMPLATES)) {
    const dst = path.join(dstRoot, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (fs.existsSync(dst) && !flag('force')) { skipped.push(path.relative(appRoot, dst)); continue; }
    let text = lines.join('\n');
    for (const [k, v] of Object.entries(placeholders)) text = text.split(k).join(v);
    fs.writeFileSync(dst, text);
    created.push(path.relative(appRoot, dst));
  }
}

try {
  writeTemplates(fw);
  log('Create folder structure', 'ok', `${created.length} files created${skipped.length ? `, ${skipped.length} existing kept` : ''}`);
} catch (e) {
  log('Create folder structure', 'fail', String(e.message));
  process.exit(1);
}
// .env from the example (never overwritten); values stay empty
const envFile = path.join(fw, '.env');
if (!fs.existsSync(envFile) && fs.existsSync(path.join(fw, '.env.example'))) {
  fs.copyFileSync(path.join(fw, '.env.example'), envFile);
  log('Create .env (gitignored)', 'ok', 'copied from .env.example, fill credentials only for live mode');
}

// ---------------------------------------------------------------- dependencies
let installed = false;
if (flag('no-install')) log('Install dependencies', 'skip', '--no-install');
else {
  // typescript is pinned to 5.x: TypeScript 7 (native) no longer exposes the compiler API used for the JS conversion
  const devDeps = ['@playwright/test', 'dotenv', 'typescript@5', '@types/node'];
  const r = run('npm', ['install', '--save-dev', ...devDeps], fw);
  installed = r.status === 0;
  log('Install dependencies', installed ? 'ok' : 'fail', installed ? devDeps.join(', ') : (r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' | '));
}

// ---------------------------------------------------------------- JS variant (transpile the TS skeleton)
if (lang === 'js') {
  if (!installed) log('Convert to JavaScript', 'warn', 'needs typescript installed: run npm install, then re-run init with --lang js --force');
  else {
    const req = createRequire(path.join(fw, 'package.json'));
    const ts = req('typescript');
    if (typeof ts.transpileModule !== 'function') {
      log('Convert to JavaScript', 'fail', `installed typescript ${ts.version} has no compiler API: run npm install -D typescript@5 in ${name}/ and re-run with --lang js --force`);
      process.exit(1);
    }
    let n = 0;
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name === 'reports') continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) { walk(full); continue; }
        if (!/\.ts$/.test(e.name) || /\.d\.ts$/.test(e.name)) continue;
        const out = ts.transpileModule(fs.readFileSync(full, 'utf-8'), {
          compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: false },
        }).outputText;
        fs.writeFileSync(full.replace(/\.ts$/, '.js'), out);
        fs.unlinkSync(full); n++;
      }
    };
    walk(fw);
    fs.rmSync(path.join(fw, 'tsconfig.json'), { force: true });
    const pj = JSON.parse(fs.readFileSync(path.join(fw, 'package.json'), 'utf-8'));
    delete pj.scripts['e2e:typecheck'];
    fs.writeFileSync(path.join(fw, 'package.json'), JSON.stringify(pj, null, 2) + '\n');
    log('Convert to JavaScript', 'ok', `${n} files transpiled, tsconfig removed, typecheck script dropped`);
  }
}

// ---------------------------------------------------------------- browser
if (flag('skip-browser')) log('Install Chromium', 'skip', '--skip-browser');
else if (process.env.E2E_CHROMIUM_PATH) log('Install Chromium', 'skip', 'E2E_CHROMIUM_PATH is set: using the existing browser');
else if (!installed) log('Install Chromium', 'skip', 'dependencies not installed');
else {
  const r = run('npx', ['playwright', 'install', 'chromium'], fw);
  log('Install Chromium', r.status === 0 ? 'ok' : 'warn',
    r.status === 0 ? '' : 'download failed (blocked network?). Set E2E_CHROMIUM_PATH to an installed Chrome/Chromium, or run npm run e2e:install later');
}

// ---------------------------------------------------------------- MCP (VS Code)
try {
  const vsDir = path.join(appRoot, '.vscode'); const mcpFile = path.join(vsDir, 'mcp.json');
  const server = {
    type: 'stdio', command: 'npx',
    args: ['@playwright/mcp@' + MCP_VERSION, '--browser', 'chromium', '--isolated', '--viewport-size', '1280x720',
      '--image-responses', 'omit', '--allowed-origins', baseUrl, '--output-dir', `${name}/reports/mcp`],
  };
  fs.mkdirSync(vsDir, { recursive: true });
  if (!fs.existsSync(mcpFile)) {
    fs.writeFileSync(mcpFile, JSON.stringify({ servers: { playwright: server } }, null, 2) + '\n');
    log('Configure Playwright MCP (.vscode/mcp.json)', 'ok', `@playwright/mcp@${MCP_VERSION}`);
  } else {
    let cfg; try { cfg = JSON.parse(fs.readFileSync(mcpFile, 'utf-8')); } catch { cfg = null; }
    if (!cfg) log('Configure Playwright MCP (.vscode/mcp.json)', 'warn', 'existing file has comments/invalid JSON: add the "playwright" server manually (see reference 09)');
    else if (cfg.servers?.playwright && !flag('force')) log('Configure Playwright MCP (.vscode/mcp.json)', 'ok', 'playwright server already present, kept');
    else { cfg.servers = { ...(cfg.servers ?? {}), playwright: server }; fs.writeFileSync(mcpFile, JSON.stringify(cfg, null, 2) + '\n'); log('Configure Playwright MCP (.vscode/mcp.json)', 'ok', 'merged into existing file'); }
  }
} catch (e) { log('Configure Playwright MCP (.vscode/mcp.json)', 'fail', String(e.message)); }

if (flag('verify-mcp')) {
  const probe = `
    const { spawn } = require('node:child_process');
    const p = spawn('npx', ['-y','@playwright/mcp@${MCP_VERSION}','--headless','--no-sandbox'], { stdio:['pipe','pipe','ignore'], shell: ${isWin} });
    let buf=''; p.stdout.on('data',d=>buf+=d); const send=o=>p.stdin.write(JSON.stringify(o)+'\\n');
    send({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'init',version:'0'}}});
    setTimeout(()=>send({jsonrpc:'2.0',method:'notifications/initialized'}),1500);
    setTimeout(()=>send({jsonrpc:'2.0',id:2,method:'tools/list',params:{}}),2200);
    setTimeout(()=>{ let n=0; for (const l of buf.split('\\n')) { try { const m=JSON.parse(l); if (m.id===2) n=m.result.tools.length; } catch {} } console.log(n); p.kill(); process.exit(0); }, 20000);`;
  const r = run('node', ['-e', probe], appRoot);
  const n = Number((r.stdout || '').trim().split('\n').pop());
  log('Verify MCP server (tools/list)', n > 0 ? 'ok' : 'warn', n > 0 ? `${n} tools exposed (browser_navigate, browser_snapshot, ...)` : 'no response: check network/Node version, then in Copilot ask "List available tools"');
}

// ---------------------------------------------------------------- verification
const verifyOk = () => results.every((r) => r.status !== 'fail');
if (flag('no-verify')) log('Verification', 'skip', '--no-verify');
else if (!installed) log('Verification', 'skip', 'dependencies not installed');
else {
  const step = (label, cmd, args, { timeout = 240000, blocking = true } = {}) => {
    const r = run(cmd, args, fw, { timeout });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    if (r.status === 0) log(label, 'ok');
    else log(label, blocking ? 'fail' : 'warn', out.trim().split('\n').slice(-6).join(' | ').slice(0, 400));
    return r.status === 0;
  };
  // informational only: Playwright does not type-check, so type errors never block setup or the quality gate
  if (lang === 'ts') step('Typecheck (informational, never blocks)', 'npm', ['run', '-s', 'e2e:typecheck'], { blocking: false });
  step('Config loads, tests listed', 'npx', ['playwright', 'test', '--list']);
  step('Smoke test (starts the app, opens the browser)', 'npx', ['playwright', 'test', '--reporter=line']);
}

// ---------------------------------------------------------------- summary
console.log('\n=== init summary ===');
const counts = results.reduce((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
console.log(`ok ${counts.ok ?? 0} | warn ${counts.warn ?? 0} | fail ${counts.fail ?? 0} | skip ${counts.skip ?? 0}`);
console.log(`\nNext: fill ${name}/.env only for live mode (E2E_USERNAME / E2E_PASSWORD).`);
console.log('Then in Copilot Chat (agent: playwright-e2e): /e2e-init (builds the backlog) and /e2e-next-feature.');
if (ssoLibs.length) console.log('Reminder: SSO login detected; the login feature needs a human decision first.');
process.exit(verifyOk() ? 0 : 1);
