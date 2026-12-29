# Playwright E2E kit - reference (one file, 15 sections)

**Do not read this file whole.** Find the heading you need (search for `## R06`) and read only that section. Sections: R00 concept map (read first in Phase 1) | R01 locators/actions/assertions | R02 waiting + web elements (dropdowns, tables, date pickers) | R03 tabs/popups/iframes/dialogs/files | R04 config/hooks/fixtures/tags/troubleshooting | R05 POM + test data + POM enforcement | R06 API mocking + Spring Boot | R07 debugging/reporters/parallel | R08 git + CI | R09 Playwright MCP (verified) | R10 JS/TS pitfalls | R11 result PDFs | R12 optional (visual, mobile, geolocation) | R13 bootstrap script | R14 worked example (full verified files).

## R00 - Concept map: pick concepts from the code

Sources: (A) QEdge Playwright course PDF (21 sections), (B) Handwritten "Playwright Handbook 01" (17 sections), (C) this kit's verified references. Use this table in Phase 1 to decide what the PROJECT needs, then record the result in the plan ("Concepts applied").

### Precedence when sources disagree
1. The agent's binding requirements 2. Strict POM contract in the agent 3. These R-sections (verified on a demo app) 4. Handbook/course notes.
Known conflicts: the handbook's basic POM example creates page objects inside specs and asserts on raw `page` in specs; the kit forbids both (strict POM). The course/handbook mention `networkidle`, `waitForTimeout`, `force: true`, data-driven loops, BDD: not allowed here.

### Always applied (every feature)
Locator priority (getByRole > Label > Placeholder > Text > TestId > CSS) | web-first assertions | auto-wait (no sleeps) | strict POM + fixtures | independent tests | login once via `storageState` | API mocks via `apiMock` | tags in titles + scenario IDs | one explicit test per scenario.

### Apply ONLY when the code shows it
| Code / requirement finding | Concept | Read (R-section) |
|---|---|---|
| Forms, inputs, checkboxes, radios, selects | actions, assertions, `selectOption`, `check` | R01, R02 |
| Custom dropdown/autocomplete/date picker/slider (MUI, AntD, react-select) | custom-widget recipes (portal, options by role) | R02 |
| Tables, lists, pagination, sorting, filtering, search | chaining + `filter`, `toHaveCount`, `toHaveText([..])`, mocks with paging | R01, R02, R06 |
| Loaders, spinners, debounce, async data | web-first assertions, `waitForResponse`, delayed mocks | R02, R06 |
| `window.alert/confirm/prompt` | dialog handler registered before the click | R03 |
| MUI/AntD modal, drawer, toast | `getByRole('dialog')`, toast test ids | R02, R03 |
| `target="_blank"`, `window.open`, OAuth popups | popup/new-tab pattern | R03 |
| `<iframe>` (payments, embeds) | `frameLocator`; third-party frames are mocked/skipped, not tested | R03 |
| File input / export / download buttons | `setInputFiles`, `waitForEvent('download')` | R03 |
| Hover menus, tooltips, drag & drop, keyboard shortcuts | `hover`, `dragTo`, `keyboard.press` | R01, R02 |
| Web components / shadow DOM | locators pierce open shadow DOM automatically | R02 |
| axios/fetch/react-query/RTK Query calls | mocks derived from code, request-payload assertions, Spring conventions | R06 |
| Login, token, route guards, roles | `auth.setup`, `storageState`, per-role states, unauthenticated tests | 04, templates |
| SSO / external IdP | NOT handled yet: stop, flag, ask (see the agent's known gaps) | - |
| Several user roles interacting | extra browser contexts via fixtures | R03 |
| Responsive/mobile layout logic (media queries, mobile menu) | mobile device projects | R12 |
| Geolocation, camera, notifications, locale/timezone formatting | context permissions/locale/timezone | R12 |
| Pixel-sensitive UI (charts, canvas, branding) and user asks for visual tests | `toHaveScreenshot` | R12 |
| Flaky/slow tests, CI, many features | retries, workers, sharding, reporters, Docker/Jenkins/GitHub Actions | R07, R08 |
| User asks for evidence/documentation | success/failure screenshot PDFs per feature (produced automatically every run) | R11 |

### Never apply (user decisions / bad practice)
BDD/Cucumber | data-driven loops, CSV/Excel sources | Istanbul/V8 code coverage | `waitForTimeout`, `networkidle` | `click({ force: true })` | long XPath | `test.only` committed | hardcoded credentials | testing third-party sites you do not control | sharing state between tests.

### Recording the result (plan format)
`Feature | Scenarios | Concepts applied (from the table) | Mocks needed | Test ids needed`.

## R01 - Locators, actions, assertions

### Locator priority
`getByRole` > `getByLabel` > `getByPlaceholder` > `getByText` > `getByAltText` > `getByTestId` > CSS (`#id`, `.class`, `[attr]`) > XPath (last resort, never absolute paths).
- `getByRole('button', { name: 'Login' })`, options: `name`, `exact`, `level`, `checked`, `expanded`.
- `getByTestId` uses `use.testIdAttribute` (default `data-testid`).
- Locators are lazy and strict: >1 match throws on actions. Narrow with chaining/filtering instead of `first()` when possible.

### Chaining and filtering
```ts
page.getByRole('row').filter({ hasText: 'John' }).getByRole('button', { name: 'Edit' }).click();
page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Delete' }) });
locator.first(); locator.last(); locator.nth(2); await locator.count();
```
Use `first/last/nth` only when order is part of the requirement.

### Actions (all auto-wait for actionability)
- `click`, `dblclick`, `hover`, `focus`, `clear`, `fill('text')`
- Typing keystrokes: `pressSequentially('text')` (**`type()` is deprecated**), `press('Enter')`
- `check()`, `uncheck()`, `setChecked(bool)`, `selectOption('IN' | { label: 'India' } | ['a','b'])`
- Keyboard: `page.keyboard.press('Enter')`; mouse: `page.mouse.move(x, y)`, `page.mouse.click(x, y)` (**there is no `mouse.hover`**)
- Drag & drop: `source.dragTo(target)` or `page.dragAndDrop('#src', '#dst')`
- Files: `locator.setInputFiles('path')` / `[]` to clear; downloads and file choosers: see R03
- Screenshot (debug/evidence only): `page.screenshot({ path })`, `locator.screenshot()`
- Prefer locator actions over legacy `page.click(selector)` / `page.fill(selector)` / `page.$`.

### Assertions (web-first, auto-retrying)
```ts
await expect(page).toHaveURL(/dashboard/);       await expect(page).toHaveTitle(/Example/);
await expect(loc).toBeVisible();                 await expect(loc).toBeHidden();
await expect(loc).toBeEnabled();                 await expect(loc).toBeDisabled();
await expect(loc).toBeChecked();                 await expect(loc).toBeEditable();
await expect(loc).toHaveText('exact');           await expect(loc).toContainText('part');
await expect(loc).toHaveValue('Admin');          await expect(loc).toHaveAttribute('type', 'text');
await expect(loc).toHaveCount(5);                await expect(loc).toHaveClass(/active/);
await expect(list).toHaveText(['a', 'b', 'c']);  // whole list
```
- **Soft assertions:** `expect.soft(...)` records failures but continues; use for multi-field checks.
- **Timeout per assertion:** `expect(loc).toBeVisible({ timeout: 10_000 })`; default from `expect.timeout`.
- **Polling non-locator values:** `expect.poll(() => fetchValue()).toBe(3)`; blocks of steps: `expect(async () => {...}).toPass()`.
- Negation: prefer `toBeHidden()` over `not.toBeVisible()`.

### Pitfalls
- `await loc.isVisible()` / `textContent()` do **not** wait and are not assertions; wrapping them in `expect(...).toBe(...)` loses retry. Use `await expect(loc).toBeVisible()` / `toHaveText`.
- `toHaveText('Welcome')` is an exact (normalised) match; use `toContainText` or a regex for partial.
- Missing `await` on `expect`/actions causes silent flakiness (the gate's static scan looks for un-awaited calls).

### Handbook additions
- **Roles (`getByRole`)**: button (also `input[type=submit]`), link (`a[href]`), heading (use `level: 2`), textbox (input/textarea), checkbox/radio, combobox (`select`), row/cell/columnheader (tables), listitem, dialog, tooltip, alert.
- Combine locators: `loc.and(other)` (both match), `loc.or(other)` (either, e.g. two possible banners). `await loc.all()` returns every match; `count()` for sizes.
- **Strict mode:** an action on a locator matching 2+ elements throws "strict mode violation". Fix by making the locator more specific (role+name, filter, scope to a container). `.first()` only when order is genuinely meaningful.
- Find locators quickly: VS Code "Pick locator", `npx playwright codegen <url>` (then rewrite to project conventions).
- Change the test-id attribute with `use: { testIdAttribute: 'data-qa' }` if the project already uses another attribute.
- More actions: `click({ button: 'right' })`, `dblclick()`, `press('Control+A')`, `click({ modifiers: ['Shift'] })`, `click({ trial: true })` (check actionability only), `scrollIntoViewIfNeeded()`, `page.goBack()/reload()`.
- Read values only when needed: `inputValue()`, `getAttribute()`, `textContent()`; still assert with web-first matchers where possible.
- **Never `click({ force: true })`:** it hides real UI problems (covered/disabled elements). Fix the cause (wait for the overlay to close, scroll, correct locator).
- Assertion messages: `expect(loc, 'Login button must show').toBeVisible()`. Generic matchers (`toBe/toEqual/toContain`) do not retry: use them for plain values only, never for DOM state.

## R02 - Waiting and real-world web elements

### How waiting works
Locate -> actionability checks (visible, stable, enabled, receives events, editable for fill) -> auto-wait -> act. Assertions retry until timeout.

| Need | Use |
|---|---|
| Element visible/hidden | `await expect(loc).toBeVisible()` / `toBeHidden()` (spinners: `expect(spinner).toBeHidden()`) |
| Page navigation | `await page.waitForURL(/dashboard/)` or `expect(page).toHaveURL` |
| API finished | `const resp = page.waitForResponse(r => r.url().includes('/api/x') && r.ok()); await action; await resp;` (start waiting BEFORE the action; use `Promise.all`) |
| Page loaded | `waitForLoadState('load' \| 'domcontentloaded')` |
| Explicit element state | `await loc.waitFor({ state: 'visible' \| 'hidden' \| 'attached' \| 'detached' })` |
| Never | `waitForTimeout(ms)` (debug only), `waitForSelector` (legacy; use locator `waitFor`), `networkidle` (discouraged, flaky) |

Dynamic apps: assert on the end state (row appears, toast text) rather than on timing.

### Element recipes
- **Text box:** `getByLabel('Name').fill('John')`; clear: `.clear()`.
- **Radio/checkbox:** `getByRole('radio', { name: 'Male' }).check()`; `getByRole('checkbox', { name: /agree/i }).check()`; verify with `toBeChecked()`.
- **Native dropdown:** `getByLabel('Country').selectOption({ label: 'India' })`. **Custom dropdown (MUI/AntD):** click trigger, then `page.getByRole('option', { name: 'India' }).click()`; list may render in a portal at the end of `<body>`: locate from `page`, not from the trigger.
- **Multi-select:** `selectOption(['Python', 'Java'])` for native; chips: click each option.
- **Links/buttons:** `getByRole('link' | 'button', { name })`.
- **Tables:** `row = page.getByRole('row').filter({ hasText: 'John' })`; cell: `row.getByRole('cell').nth(1)`; row count: `expect(page.getByRole('row')).toHaveCount(n + 1)` (header row).
- **Lists:** `expect(page.getByRole('listitem')).toHaveText([...])`.
- **Tooltips:** `loc.hover(); await expect(page.getByRole('tooltip')).toBeVisible()`.
- **Date pickers:** if the input is editable `fill('25/12/2026')` in the app's format; otherwise open the popup and click `getByRole('gridcell', { name: '25' })`. Avoid relative dates in assertions; use fixed dates or clock control (`page.clock`).
- **Autocomplete:** `loc.pressSequentially('Ind')` (triggers key events), then `page.getByRole('option', { name: 'India' }).click()`; wait for the suggestion request if debounced.
- **Sliders:** `input[type=range]` -> `fill('70')`; custom -> focus + `press('ArrowRight')` n times.
- **Dynamic/loaders:** `expect(page.getByTestId('loader')).toBeHidden()`.

### Handbook additions
- Actionability checklist before every action: visible, stable (not animating), receives events (nothing covering it), enabled, editable (for `fill`).
- Timeouts: test 30s (`timeout`), `expect.timeout` 5s, `use.actionTimeout` (default none), `use.navigationTimeout` (default none). Per test: `test.setTimeout(120_000)`, `test.slow()` (3x). Prefer fixing the wait over raising timeouts.
- Open **shadow DOM** is pierced automatically by locators; closed shadow roots are not reachable.
- Hover menus: hover the parent, then click the child item. Date picker: try `fill()` on the input first, click calendar only if the input is not editable.
- Tables: prefer `expect(rows).toHaveText([...])` / `toHaveCount`; loop with `count()` + `nth(i)` only when each row needs different handling.

## R03 - Windows, tabs, frames, dialogs, files

### New tab / popup (start waiting BEFORE the action)
```ts
const [newPage] = await Promise.all([
  context.waitForEvent('page'),          // or page.waitForEvent('popup')
  page.getByRole('link', { name: 'Open' }).click(),
]);
await newPage.waitForLoadState();
await expect(newPage).toHaveURL(/target/);
await newPage.bringToFront();
```
Multiple pages: `context.pages()`. Close with `newPage.close()`. Use the `context` fixture.

### iFrames
```ts
const frame = page.frameLocator('#demoFrame');
await frame.getByLabel('Name').fill('John');
const child = page.frameLocator('#parent').frameLocator('#child'); // nested
```
Locate the iframe by `title`/`name`/`data-testid` rather than index.

### Dialogs (alert / confirm / prompt)
Unhandled dialogs are auto-dismissed. Register the handler BEFORE the trigger; prefer `once`.
```ts
page.once('dialog', async (dialog) => {
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toContain('continue');
  await dialog.accept();            // or dialog.dismiss(); prompt: dialog.accept('John')
});
await page.getByRole('button', { name: 'Delete' }).click();
```
Alternative: `const d = page.waitForEvent('dialog'); await click(); (await d).accept();`
React custom modals (MUI/AntD) are **not** browser dialogs: use `getByRole('dialog')`.

### Dynamic popups
`await expect(page.getByRole('dialog')).toBeVisible(); await page.getByRole('button', { name: 'Close' }).click(); await expect(dialog).toBeHidden();`

### Downloads / uploads
```ts
const download = page.waitForEvent('download');
await page.getByRole('button', { name: 'Export' }).click();
const file = await download; expect(file.suggestedFilename()).toMatch(/\.csv$/);
await file.saveAs('reports/export.csv');

await page.getByLabel('Upload').setInputFiles('test-data/files/doc.pdf');
// non-input triggers: const fc = page.waitForEvent('filechooser'); click; (await fc).setFiles(path)
```

### Handbook additions
- Second user / role in the same test: `browser.newContext({ storageState: 'fixtures/.auth/admin.json' })`: create it in a **fixture** (e.g. `adminPage`) and close it after `use()`; never in specs (strict POM).
- Context permissions/locale/timezone: see R12.
- Reuse login: `await page.context().storageState({ path })` once in the setup project, then `test.use({ storageState })` / project-level `use.storageState`.

## R04 - Config, hooks, fixtures, tags, troubleshooting

### playwright.config options
| Option | Notes |
|---|---|
| `testDir`, `testMatch` | where specs live |
| `timeout` (30s) / `expect.timeout` (5s) | test vs assertion timeout |
| `fullyParallel`, `workers`, `retries`, `forbidOnly` | CI: `workers: 2`, `retries: 2`, `forbidOnly: !!CI` |
| `reporter` | `html`, `list`, `line`, `json`, `junit`, `blob`, `allure-playwright` |
| `use.baseURL`, `viewport`, `headless`, `storageState`, `testIdAttribute` | |
| `use.trace / screenshot / video` | `on-first-retry` / `only-on-failure` / `retain-on-failure` |
| `projects` | chromium, firefox, webkit (Safari engine), mobile devices, `setup` project + `dependencies` |
| `webServer` | `command`, `url`, `reuseExistingServer` |
Headed/headless: `--headed` flag (headless by default). VS Code: Playwright extension runs/debugs tests.

### Hooks
`test.beforeEach/afterEach` (per test), `beforeAll/afterAll` (per worker/file; no `page` fixture, don't share state). Use hooks for light setup (navigate, seed via API) and cleanup. **Do not** launch a browser/page in `beforeAll` and share it across tests (breaks isolation); use fixtures. Login once via `setup` project + `storageState`, not in every hook.

### Fixtures
Built-in: `page`, `context`, `browser`, `request`, `browserName`, `baseURL`.
```ts
export const test = base.extend<{ loginPage: LoginPage }>({
  loginPage: async ({ page }, use) => { await use(new LoginPage(page)); },   // setup before use(), teardown after
});
```
- **Scope:** default `test`; `{ scope: 'worker' }` for expensive shared resources.
- **Auto fixtures:** `[async ({}, use) => {...}, { auto: true }]` run for every test (mock guard, baseline mocks).
- Combine fixture files with `mergeTests(a, b)`. Specs import `test`/`expect` from `fixtures/`.
- Fixture-based design: page objects, API clients, test data builders, authenticated contexts per role (`storageState` per role).

### Restricted networks (browser/ffmpeg downloads blocked)
`npx playwright install` and video recording download binaries from Playwright's CDN. If that is blocked: set `E2E_CHROMIUM_PATH` (path to an installed Chromium/Chrome) and optionally `E2E_CHROMIUM_ARGS` (e.g. `--no-sandbox --disable-gpu --disable-dev-shm-usage` in containers), and `E2E_VIDEO=off`. The config template reads all three. Alternative: `use: { channel: 'chrome' }` with Google Chrome installed. A mismatched Chromium version usually works for UI tests but is not officially supported.

### Handbook additions
**Tags, annotations, steps**
- Tags may be in the title (`'F2-01 lists employees @smoke'`, kit convention) or in details (`test('...', { tag: '@smoke' }, async ...)`); both work with `--grep @smoke` / `--grep-invert @slow`. Keep the scenario ID at the start of the title.
- `test.skip` (skip), `test.fixme` (known bug, skip), `test.fail` (expected to fail), `test.slow()`, `test.describe.configure({ mode: 'serial' })` (order-dependent group, rare).
- `test.step('Enter details', async () => {...})` names a step in the HTML report/trace. Allowed inside page-object methods for multi-action flows (import `test` from `@playwright/test`); do not wrap every call.
- Run one test by line: `npx playwright test tests/login.spec.ts:12`; by name `-g "text"`; one browser `--project=chromium`; headed `--headed`; UI mode `--ui`.
- Hooks: `beforeAll/afterAll` once per worker/file; `beforeEach/afterEach` per test. Never commit `test.only` (`forbidOnly: !!process.env.CI`).

**Environments:** the kit reads `.env` (root). Per-environment override is allowed: `dotenv.config({ path: \`.env.${process.env.ENV || 'qa'}\` })` run as `ENV=staging npx playwright test`; keep `E2E_*` keys and never commit `.env*` files with secrets.

**Troubleshooting**
| Error | Meaning / fix |
|---|---|
| `Executable doesn't exist` | Browsers missing: `npx playwright install` (CI/Linux: `--with-deps`); blocked network: see "Restricted networks" |
| `Timeout exceeded` | wrong locator, slow page, or missing mock/response |
| `strict mode violation` | locator matched 2+ elements: make it specific |
| `Target closed` | page/browser closed too early (missing `await`, test ended) |
| `not attached to DOM` | element re-rendered while acting: re-query via locator, assert end state |
Prerequisites: Node 18+ (LTS), VS Code + "Playwright Test for VS Code" (green play buttons, "Show browser", "Record new", "Pick locator"), about 500 MB for browsers.

## R05 - POM, test data, POM enforcement

### POM rules
- Final folder structure (see R13): `pages/<name>.page.ts` (one class per page, extends `BasePage`), `components/<name>.component.ts` (Header, Sidebar, Table, Modal, SearchBox), `fixtures/custom.fixture.ts` (+ `fixtures/mocks/`), `utils/`, `config/`, `test-data/`, `reports/`.
- Constructor takes `Page`; locators are `readonly` properties defined once; one method per user action; navigation methods return the next page object; methods use meaningful names (`addEmployee`, not `clickBtn1`); parameters instead of hardcoded data.
- Assertions live in specs; small `verifyX()` helpers in pages are acceptable (`expect(this.heading).toBeVisible()`). No business logic, no sleeps.
- Prefer `getByRole/Label/TestId` in page classes; keep selectors out of specs.
- Instantiate via fixtures, not `new` in every spec.

```ts
export class LoginPage extends BasePage {
  readonly path = '/login';
  readonly username = this.page.getByLabel('Username');
  readonly password = this.page.getByLabel('Password');
  readonly submit = this.page.getByRole('button', { name: 'Login' });
  async login(u: string, p: string) { await this.username.fill(u); await this.password.fill(p); await this.submit.click(); }
}
```

### Test data
- Static inputs: JSON in `test-data/<feature>.json` (e.g. `users.json`, `employees.json`) read with `readJson<T>('<feature>.json')` from `utils/fileReader.ts`. One explicit test per scenario; **no loops/parameterization that generate tests**.
- Secrets/credentials: **only** `process.env.E2E_*` via `credential()` from `config/environment.ts`. Environment-specific values (`BASE_URL`, `ENV`) in `.env`; load with `dotenv`. Use the `E2E_` prefix (not `VITE_`/`REACT_APP_`) so values never enter the app bundle.
- Unique data for created records: add a unique suffix (timestamp/worker index) and always clean up (API delete or mock reset).
- API mock payloads live in `test-data/mocks/<feature>/*.json` (see R06).

### Strict POM enforcement
Selectors and page interactions exist ONLY in `pages/` and `components/`. Specs call page-object methods and assert on page-object locators. Page objects are created only in `fixtures/`.

#### How strict POM is enforced (grep-based gate checks; there is no lint)
Agent Phase 10 checks 3-4 run these from `playwright-framework/` and expect **zero** matches:
```
grep -rnE "\bpage\.(locator|getBy[A-Za-z]+|goto|click|fill|check|selectOption|waitFor[A-Za-z]*|route)\(" tests   # direct page use in specs
grep -rnE "\{[^}]*\bpage\b[^}]*\}" tests                                                                      # raw `page` fixture destructuring
grep -rnE "new [A-Z][A-Za-z]*Page\(" tests                                                                      # page objects created in specs
grep -rnE "\btest(\.describe)?\(" pages components                                                            # test logic in page objects
```
Match only calls on the raw `page` object: page objects legitimately expose methods named `goto()` etc. Also check: no raw selector strings in specs and no locator defined twice across classes.

#### Component base class (verified TS gotcha)
Class field initializers run before constructor parameter properties are assigned, so `readonly x = this.page.getByRole(...)` fails (TS2729) in a class that declares `constructor(private readonly page: Page)`. Pages avoid this because `BasePage` assigns `page` in its constructor. Components must do the same: extend `BaseComponent` (`components/base.component.ts` in the generated framework).

#### JSON data/mocks
Do not `import x from '...json'`: under `"type": "module"` (Vite default) Node requires import attributes and the load fails. Use `readJson<T>('mocks/<feature>/<file>.json')` (`utils/fileReader.ts`), which works in ESM and CommonJS and reads from `test-data/`.

#### Where things go (cheat sheet)
| Need | Goes in |
|---|---|
| Any locator | page/component class |
| Click/fill/select sequences | page method |
| Table/modal/header logic reused on many pages | `components/` class |
| New tab / popup / iframe handling | page method returning a page object / frame-bound component |
| API route mocks | `fixtures/mocks/<feature>.mocks.ts` or `apiMock` in the spec |
| Data | `test-data/` |
| Assertions on state | spec via `expect(pageObject.locator)` or page `expectX()` helper |

### Note on the handbook's POM example
The handbook shows a basic POM (`new LoginPage(page)` inside the spec, `expect(page).toHaveURL` in the spec). The kit's **strict POM** overrides it: page objects come from fixtures, specs never use raw `page`, URL/title checks live in page-object `expectX()` helpers. Everything else in the handbook rule set (locators in the class, methods = user actions, assertions stay with the test intent) is unchanged.

## R06 - API testing and mocking (Spring Boot)

### A. API tests (Playwright `request`)
```ts
test('GET user', async ({ request }) => {            // baseURL from config.use or request.newContext({ baseURL })
  const res = await request.get('/api/users/1', { headers: { Authorization: `Bearer ${token}` } });
  expect(res.status()).toBe(200);                    // or await expect(res).toBeOK()
  const body = await res.json();
  expect(body).toHaveProperty('id', 1);
});
```
- Methods: `get/post/put/patch/delete`; options `params`, `data` (JSON), `headers`, `form`, `multipart`.
- Validate: status, headers, JSON fields, error body shape. Status reference: 200/201/204, 400, 401, 403, 404, 409, 422, 500.
- Auth: token via login endpoint in a fixture (`E2E_USERNAME/E2E_PASSWORD`), or `storageState` for cookie sessions.
- **API + UI flow:** create data via API -> verify in UI -> delete via API in teardown (fixture or `afterEach`). Use API for setup/cleanup, not for the behaviour under test.
- Live-only: API tests hit the real backend; skip them in mock mode (`test.skip(apiMode === 'mock', 'needs live backend')`).

### B. UI tests with mocked API (default mode: no backend blockers)
Modes: `E2E_API_MODE=mock` (default) or `live`. See `utils/mockApi.ts` (`ApiMock.guardUnmocked/mock/force`).
- `mock()` = data mocks, mock mode only. `force()` = error/empty/edge states, always mocked.
- Routes: `page.route(urlOrRegex, handler)`; `route.fulfill({status, contentType, body})`, `route.continue()`, `route.abort()`, `route.fallback()` (pass to earlier handler), `route.fetch()` (call real API then modify the response).
- **Precedence: last registered route wins.** Register the unmocked-guard first, specific mocks after.
- Glob caveat: `*` doesn't cross `/`, and globs must match the full URL incl. query string. For query strings use regex: `/\/api\/employees(\?.*)?$/`.
- Assert request payloads: `const req = page.waitForRequest(r => r.url().endsWith('/api/employees') && r.method() === 'POST'); ... expect((await req).postDataJSON()).toMatchObject({...})`.
- Delay/loading states: `delayMs`; failures: `force(..., { status: 500, body: springError(...) })`; network failure: `route.abort('failed')`.
- Optional: HAR replay (`page.routeFromHAR`) if recorded traffic exists; otherwise hand-built mocks.

### C. Provided mocks, then deriving from code (procedure)
Provided mocks (pasted JSON, `test-data/mocks/<feature>/<METHOD>_<path>.<status>.json`, OpenAPI examples, Postman, HAR) win. Register them as-is, derive only the gaps. HAR option: `page.routeFromHAR('x.har', { url: '**/api/**', notFound: 'fallback' })`.

1. Find the call sites for the feature (axios instance/service files, `fetch` wrappers, RTK Query endpoints, react-query hooks). Note base URL/prefix and interceptors (auth header, token refresh, 401 redirect).
2. For each call record: method, URL (path/query params), request body, **fields of the response the UI reads** (follow usage in components; use TS interfaces/PropTypes), and every status the UI handles (`catch`, `error.response.status`, `onError`).
3. If Spring Boot source is in the workspace: read the controller method, request/response DTO classes, validation annotations (`@NotBlank`, `@Size`...) and `@ControllerAdvice`/`@ExceptionHandler` for the error body shape. Otherwise infer from the front-end code and say so.
4. Create `fixtures/mocks/<feature>.mocks.ts` (`export async function install<Feature>Mocks(api: ApiMock)`) with a `// derived from: <file>` comment per route, plus JSON under `test-data/mocks/<feature>/`, loaded with `readJson()`. Keep only the fields the UI uses plus identifiers.
5. Cover each handled status with a `force()` mock used by a specific scenario.
6. Record assumptions in `COVERAGE.md` (`automated(mock)`). Later run with `E2E_API_MODE=live` to validate the contract.

### D. Spring Boot conventions (verify each against the project)
- **Default error body:** `{ timestamp, status, error, message, path }`; custom `@ControllerAdvice` may differ (e.g. `{ code, message, details }`, or validation errors as `{ errors: [{ field, message }] }`).
- **Paged responses (`Page<T>`):** `{ content, pageable, totalElements, totalPages, number, size, first, last, empty }`; request params `page` (0-based), `size`, `sort=field,asc`.
- **Auth:** JWT in `Authorization: Bearer` (check where the token is stored: localStorage vs sessionStorage vs cookie) or session cookie `JSESSIONID`. Login/refresh endpoints and token shape from the front-end auth service.
- **CSRF:** if enabled with cookie repository, requests need `X-XSRF-TOKEN`; mocks bypass it, live API tests must send it.
- **Status mapping:** 400 validation, 401 -> UI redirects to login, 403 forbidden view, 404 not found, 409 conflict/duplicate, 500 generic error message.
- **Dates/decimals:** ISO-8601 strings (`2026-12-25T10:00:00`), `BigDecimal` as numbers.
- **CORS:** irrelevant for mocked routes; live mode uses the dev-server proxy or `E2E_API_BASE_URL`.

### E. Verified mock helper features (`utils/mockApi.ts`)
- `mock()/force()` static bodies; **`mockFn()/forceFn()`** dynamic handlers `({ url, body }) => ({ status, body })` for search/paging/echo responses; use them with an in-memory store so add/delete behave realistically within one test (see the R14 employees mocks example).
- **`apiMock.requestsTo(method, urlRegex)`** returns recorded requests (`url`, `body`) so specs assert payloads/params without touching `page`; use `await expect.poll(() => apiMock.requestsTo(...).length)` because the event can lag the click.
- The auto fixture asserts `apiMock.unmocked` is empty at teardown: any unmocked API call fails the test.
- **Setup projects and post-login landing pages:** whatever page the app shows after login also fetches data. `auth.setup` and the valid-login spec must mock those calls too (otherwise the guard flags them).
- Register default happy-path mocks in `beforeEach`, then override with `force*` inside the test BEFORE navigation (last registered wins).
- Static-text gotcha: Spring `Page` mocks must include `totalPages` consistent with `size`; derive from the dataset.

### Handbook additions
- Why mock: backend not ready, force 4xx/5xx states, speed/stability, third-party isolation. Do not test third-party sites you do not control: mock or block them.
- Block noise (images, analytics, ads) to speed runs: `page.route('**/*.{png,jpg,jpeg}', r => r.abort())` in `mocks/` or a fixture, never in specs.
- API checks: status, body fields/values, headers (content-type/auth), optionally response time (measure around the call and assert a generous budget). Short check: `await expect(res).toBeOK()`.
- Create test data through the API (or mock store), then verify in the UI; keep `baseURL` in config so paths stay short.

## R07 - Debugging, reporting, parallel

### Debugging
- `npx playwright test --debug` (Inspector), `--ui` (UI mode), `--headed`, VS Code extension with breakpoints.
- `await page.pause()` opens the Inspector: **debug only, never commit**.
- Trace: `trace: 'on-first-retry'`; view with `npx playwright show-trace <trace.zip>`; local forced trace: `--trace on`.
- Screenshots/videos on failure from config. Console logs: `page.on('console', ...)`; failed requests: `page.on('requestfailed', ...)`.
- `npx playwright codegen <url>` only to discover locators; rewrite output to project conventions.
- Failure analysis: read error + failing step -> locator wrong? timing (missing assertion/wait on response)? mock missing? data collision? -> fix root cause (never add sleeps).
- Flaky triage: `--repeat-each=10 -g "<title>"`, check shared state, animations, unmocked calls, order dependence. Quarantine only with `test.fixme(reason)` and a tag/comment.

### Reporters
`['html', { open: 'never' }]` (`npx playwright show-report`), `list`, `line` (best for low-noise runs), `dot`, `['json', { outputFile: 'reports/results.json' }]`, `['junit', { outputFile: 'results.xml' }]`.
Allure: `npm i -D allure-playwright allure-commandline`, `reporter: [['allure-playwright']]`, then `npx allure generate allure-results --clean && npx allure open`.
Sharing results: upload `playwright-framework/reports/html/` as a CI artifact.

### Parallel / serial / isolation
- Files run in parallel across `workers`; `fullyParallel: true` also parallelises tests inside a file. Each test gets a fresh context: tests must not depend on each other or on order.
- Dependent flows: `test.describe.configure({ mode: 'serial' })` (or `test.describe.serial`), sparingly.
- Shared accounts in **live** mode: use unique data per test or one account per worker; never let parallel tests mutate the same record.
- Retries: `retries: 2` in CI only; a test that passes only on retry is flaky; fix it.

### Selection and speed
`-g "@smoke"`, `--grep-invert`, `--project=chromium`, `--last-failed`, `--repeat-each=N`, `--workers=N`, `--max-failures=1`, `--reporter=line`.
Optimise: log in once via `storageState`, set up data via API/mocks, avoid UI navigation for setup, run Chromium locally and all browsers in CI.
**Sharding (CI):** `npx playwright test --shard=1/3` ... with `blob` reporter, then `npx playwright merge-reports --reporter html ./all-blob-reports`.
**Cross-browser:** projects for chromium/firefox/webkit (+ Edge via `channel: 'msedge'`).

### Types (informational)
`npm run e2e:typecheck` runs `tsc --noEmit` with the framework's own tsconfig (TypeScript 5). Playwright does not type-check, so the result is informational: report it, never block on it, never loop on it. There is **no lint step** (ESLint was removed at the user's request).

### Mutation spot-check (optional, with user approval)
To prove a spec can fail: temporarily break the behaviour it asserts (e.g. change an error message or a disabled condition in `src/`), run that one test, expect a failure, then restore with git. Never leave the mutation in place.

### Handbook additions
| Tool | Command |
|---|---|
| Codegen | `npx playwright codegen <url>` |
| UI mode | `npx playwright test --ui` |
| Inspector | `npx playwright test --debug` |
| Pause | `await page.pause()` (never commit) |
| Trace | `npx playwright show-trace trace.zip` |
| HTML report | `npx playwright show-report` |
- When a test fails: open the report -> open the trace -> find the bad step (before/after screenshots, DOM snapshot, network, console) -> fix the locator/mock/wait.
- `trace: 'on-first-retry'` keeps runs fast and disks small. Console logs: `page.on('console', msg => ...)` inside a fixture.
- Reporters: `list/line/dot` for terminals, `html` for people, `junit/json` for CI tools, `allure` (third-party) for charts.
- Flaky causes and fixes: fixed sleep -> auto-wait/expect; shared test data -> fresh data per test; weak locators -> role/test id; slow network -> wait for the response or mock. A test that passes on retry is flaky: find the root cause.
- CLI: `--workers=4 --retries=2 --project=firefox`; CI defaults used by the kit: `retries: 2`, `workers: 2`.

## R08 - Git and CI

### Git rules for the agent
Never push. Commit only if asked. Suggested commit separation: (1) `playwright-framework/` tooling + `.vscode/mcp.json`, (2) test-id attribute edits in `src/`, (3) pages/mocks/specs per feature. The framework's own `.gitignore` already covers `node_modules/`, `.env*` (except `.env.example`), `fixtures/.auth/` and `reports/*`.
Branch/PR practice: feature branch per area; the PR includes the `COVERAGE.md` table and the quality-gate result.

### GitHub Actions (`.github/workflows/playwright.yml`)
The framework is a separate package, and its `webServer` starts the React app from the parent folder, so BOTH installs are needed.
```yaml
name: Playwright Tests
on:
  push: { branches: [main] }
  pull_request: { branches: [main] }
jobs:
  e2e:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    env:
      CI: true
      E2E_API_MODE: mock              # live mode needs a reachable backend + secrets
      E2E_USERNAME: ${{ secrets.E2E_USERNAME }}
      E2E_PASSWORD: ${{ secrets.E2E_PASSWORD }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci                                  # the React app (started by Playwright's webServer)
      - run: npm ci
        working-directory: playwright-framework
      - run: npx playwright install --with-deps chromium
        working-directory: playwright-framework
      - run: npx playwright test
        working-directory: playwright-framework
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with: { name: playwright-report, path: playwright-framework/reports/html/, retention-days: 14 }
      - uses: actions/upload-artifact@v4
        if: failure()
        with: { name: test-results, path: playwright-framework/reports/test-results/, retention-days: 14 }
```
Traces/screenshots/videos land in `reports/test-results/`. For big suites add a `strategy.matrix.shard` (R07). Pin action versions; never echo secrets. Use `node-version: lts/*` if the org allows it.

### Jenkins
```groovy
pipeline {
  agent any
  stages {
    stage('Install') { steps { sh 'npm ci && cd playwright-framework && npm ci && npx playwright install --with-deps' } }
    stage('Test')    { steps { sh 'cd playwright-framework && CI=true npx playwright test' } }
  }
  post { always { archiveArtifacts artifacts: 'playwright-framework/reports/**', allowEmptyArchive: true } }
}
```

### Docker
Use the official image `mcr.microsoft.com/playwright:<tag>` (browsers included); pin the tag to the installed `@playwright/test` version. Azure DevOps/GitLab follow the same steps: install app deps, install framework deps and browsers, run tests, publish `playwright-framework/reports/`. Keep `retries: 2` and low `workers` on CI.

## R09 - Playwright MCP (verified) and AI workflow

Verified in a sandbox with `@playwright/mcp` 0.0.88 (the version `init.mjs` pins).

### What the MCP server is (and how this kit uses it)
Architecture: AI agent (Copilot) -> MCP client -> **Playwright MCP server** -> Playwright -> browser -> app; page state flows back to the agent, which decides the next step. In this kit MCP is for **exploration** (Phase 8): confirm real DOM/behaviour, then write **deterministic POM tests** that run without MCP. The deliverable is never "an AI session"; it is code in `playwright-framework/`.

### Setup (done automatically by `/e2e-init`; manual fallback)
`.vscode/mcp.json` (VS Code uses the key `servers`):
```json
{ "servers": { "playwright": { "type": "stdio", "command": "npx",
  "args": ["@playwright/mcp@0.0.88", "--browser", "chromium", "--isolated", "--viewport-size", "1280x720",
           "--image-responses", "omit", "--allowed-origins", "http://localhost:5173",
           "--output-dir", "playwright-framework/reports/mcp"] } } }
```
Start the server from the "Start" CodeLens above it, trust it, then in Copilot ask "List available tools" / "Open a new page". Node 18+ required.
Verified flags: `--browser`, `--headless`, `--isolated` (in-memory profile), `--viewport-size`, `--image-responses allow|omit|only`, `--snapshot-mode full|none`, `--allowed-origins` / `--blocked-origins` (semicolon-separated; **not a security boundary and does not affect redirects**), `--storage-state`, `--executable-path`, `--no-sandbox`, `--output-dir`, `--secrets`, `--init-script`, `--test-id-attribute`, `--caps vision,pdf,devtools`. Check `npx @playwright/mcp@<ver> --help` after upgrading.

### Verified tools (25 in 0.0.88)
`browser_navigate`, `browser_navigate_back`, `browser_snapshot` (accessibility tree with element refs; ~375 characters for a small login page), `browser_click`, `browser_type`, `browser_fill_form`, `browser_press_key`, `browser_select_option`, `browser_hover`, `browser_drag`, `browser_drop`, `browser_file_upload`, `browser_handle_dialog`, `browser_tabs`, `browser_wait_for`, `browser_network_requests`, `browser_network_request`, `browser_console_messages`, `browser_find`, `browser_resize`, `browser_emulate_media`, `browser_take_screenshot`, `browser_evaluate`, `browser_run_code_unsafe`, `browser_close`.
Token-lean usage: `browser_navigate` then `browser_snapshot`; never `browser_take_screenshot` (images are omitted anyway); avoid `browser_evaluate` / `browser_run_code_unsafe`. There is **no route-mocking tool** by default: the MCP browser cannot see the test-time mocks (see agent Phase 8 caveat).

### Corrections to the MCP notes (do not copy these)
| Notes say | Verified reality |
|---|---|
| `npm install -g @playwright/mcp-server`, args `["@playwright/mcp-server"]` | That package does not exist on npm (404). The package is `@playwright/mcp`. |
| `env: { PW_HEADLESS, PW_BROWSER }` | Not supported. Use flags `--headless`, `--browser`. |
| Config key `mcpServers` | Claude Desktop/Cursor style. VS Code's `.vscode/mcp.json` uses `servers`. |
| Tool names `page.goto`, `browser.new_context`, `element.click` ... | Illustrative only. Real names are `browser_navigate`, `browser_click`, ... (list above). |
| Writing your own `mcp-server.js` with `@modelcontextprotocol/sdk` | Not needed: the official server already exposes the browser tools. |
| Sample code with `page.fill('#Email')`, `text=` selectors, hardcoded credentials, `toHaveCountGreaterThan` | Violates this kit's rules; `toHaveCountGreaterThan` is not a Playwright matcher (use `expect(count).toBeGreaterThan(0)` on a number, or `toHaveCount`). |
| "AI self-heals / adaptive execution", retry loops with try/catch | Deterministic tests only; use Playwright retries and fix root causes. Never weaken an assertion to get green. |

### What to adopt from the notes
- Give small, explicit, complete steps; validate each important step; keep flows modular.
- Prefer stable locators (role/label/text/test id); wait for elements and network properly; keep tests independent and idempotent; clean up state.
- Human review is mandatory: scenarios, locators, test data and coverage of AI output.
- Security: no destructive actions (delete, transfer, pay) in the live browser; mask secrets (never echo credentials or tokens); least privilege; stay on the app origin; captchas/anti-bot pages are a stop condition; the MCP server must not be exposed to untrusted clients.
- Limitations to expect: AI may choose a wrong locator; complex captchas block automation; depends on a stable connection between client and MCP server.

### Test generation workflow (requirement -> tests)
Requirement/user story/code -> scenarios (positive, negative, boundary, empty, error) with IDs in `COVERAGE.md` -> inspect real DOM with MCP where needed -> page objects + mocks + specs -> run -> gate. Generated tests are not trusted just because they ran green.
Selenium migration cheat sheet: `driver.get` -> `page.goto` (in page object); `findElement(By.id)` -> `getByTestId/getByRole`; waits -> auto-wait + web-first assertions; `Select` -> `selectOption`; `Actions.moveToElement` -> `hover`; alerts -> `page.once('dialog')`; windows -> `context.waitForEvent('page')`; frames -> `frameLocator`.
Failure analysis: classify (locator, sync, mock, product defect) from the error/trace; fix the cause; report suspected product defects with evidence instead of "fixing" the test. Maintenance: refactor duplicated steps into page methods/components, update locators after UI changes, keep mocks in sync with code.

## R10 - JS/TS pitfalls

- **async/await:** every Playwright action and assertion is async. Missing `await` = flaky/no-op tests (enable `missing-playwright-await`). Parallel waits: `await Promise.all([...])` (e.g. wait-for-event + trigger). No `forEach(async ...)`; use `for...of` or `Promise.all(map)`.
- **Promises:** `.then` chains are fine but prefer `await`; handle expected rejections with `await expect(promise).rejects...` or `try/catch` only when the failure is the thing under test.
- **Modules:** match `package.json` `"type"`: ESM `import/export` (include file extensions if the project requires), CommonJS `require/module.exports`. TS: `esModuleInterop`, `resolveJsonModule` for JSON data imports.
- **Classes/constructors:** POM uses class + constructor(`page`), `readonly` locators; arrow functions for small helpers; template literals for dynamic titles/selectors (`\`row-${id}\``).
- **Objects/arrays/strings:** use `map/filter/find/some` for data shaping, destructuring for test data, `.trim()/.includes()/regex` for text checks.
- **Exception handling:** don't swallow errors; no empty `catch`. Cleanup in fixtures/`finally`.
- **Typing (TS):** `Page`, `Locator`, `APIRequestContext` types; typed fixtures (`base.extend<T>`); typed test-data interfaces. **JS projects:** add `// @ts-check` and JSDoc types in page objects where useful.
- **Naming:** files `LoginPage.ts`, specs `login.spec.ts`, tests describe behaviour ("shows error for invalid password").

## R11 - Test-case result PDFs (automatic)

Written by `utils/results-reporter.ts`, a Playwright reporter registered in `config/playwright.config.ts` (`['./utils/results-reporter']`), after **every** run (CLI, VS Code, agent, CI). No extra packages: it renders HTML and prints PDFs with the Chromium Playwright already uses. Verified (TS and JS mode): passing run, run with a deliberate failure, empty failure file.

### Output (both files are ALWAYS written, even when one has nothing to show)
```
reports/test-case-results/
├── <feature>/success-test-case-screenshots.pdf     test cases that PASSED
├── <feature>/failure-test-case-screenshots.pdf     test cases that FAILED
├── <other feature>/ ...
└── main/success-test-case-screenshots.pdf + failure-test-case-screenshots.pdf     ALL features executed in the run
```
Empty case: a page "No failed test cases in this run." (or "No test cases passed in this run.").

### What each PDF contains
Cover (title, date, commit, **API mode**, counts of test cases / features / screenshots); a banner (mock mode: data is mocked and does not prove the real backend; live mode: may contain real data, review before sharing); a summary table (feature column in `main/`, scenario ID, category, scenario, code evidence, time); then per test case: status badge, metadata, and every screenshot (step captures in order, then the final state; failures show the full error + call log and "State at failure").

### How screenshots are produced (strict POM safe)
- `screenshot: 'on'` in the config = final screenshot of every test (at the failure point for failed tests).
- `capture(page, label)` in `utils/capture.ts`; call it ONLY from page objects/components via `this.capture('label')`, right after a verified state (inside `expectX()` helpers, after opening a form). Never from specs. `E2E_CAPTURE=off` disables step captures only.

### Rules the reporter relies on
- Feature = `tests/<feature>.spec.ts` (or `tests/<feature>/*.spec.ts`); `smoke.spec` and the setup project are not reported.
- Titles start with the scenario ID (`F2-03 ...`) so the summary can show category/evidence from `COVERAGE.md` (works without it).
- Classification uses the final attempt: passed or passed-on-retry = success; failed/timed out after retries = failure; skipped = not reported.

### Switches and gotchas
- `E2E_RESULTS_PDF=off` disables it; `E2E_RESULTS_DIR` changes the folder; a launchable Chromium is required (`E2E_CHROMIUM_PATH` on blocked networks). If PDF generation fails the tests still pass/fail normally and a `[results-reporter]` warning is printed.
- Each run refreshes the features it executed and `main/` (so `main/` covers only that run); features not executed keep their previous PDFs.
- A CLI `--reporter=line` override replaces the config's reporters, including this one: run with the default reporters.
- Not included yet (feasible later): Word/Excel/PowerPoint/HTML-only formats; upload to Confluence/Jira/SharePoint.

## R12 - Optional features

### Visual testing
`await expect(page).toHaveScreenshot();` / `await expect(locator).toHaveScreenshot('logo.png');` compares with a stored baseline; create/refresh baselines with `npx playwright test --update-snapshots`.
Rules: only on explicit request or pixel-critical UI; baselines are OS/browser specific (generate them in the same environment as CI, ideally Docker); mask or freeze dynamic areas (dates, avatars: `mask: [locator]`, `animations: 'disabled'`); keep them in a dedicated spec tagged `@visual`; in strict POM the call lives in a page-object method (`expectLooksRight()`). Never update baselines silently: ask the user.

### Mobile / responsive
Add projects: `{ name: 'mobile', use: { ...devices['Pixel 5'] } }` (or `devices['iPhone 13']`). Only for features with responsive behaviour in code (mobile menu, breakpoints). Run with `--project=mobile`.

### Geolocation, locale, timezone, permissions
Context options in config or per project/test: `geolocation: { latitude, longitude }`, `permissions: ['geolocation']`, `locale: 'en-IN'`, `timezoneId: 'Asia/Kolkata'`. Use for features that read `navigator.geolocation` or format dates/numbers by locale.

### Time control
Use `page.clock` APIs (install/fast-forward) for timers, session timeouts and relative dates instead of waiting.

### Cross-browser
Projects for firefox/webkit (+ `channel: 'msedge'`) only when the user asks; default is chromium.

## R13 - One-command bootstrap (`init.mjs`)

`node .github/playwright-e2e/init.mjs [--lang ts|js] [--port n] [--start "cmd"] [--api-prefix /api] [--name folder] [--no-install] [--skip-browser] [--no-verify] [--verify-mcp] [--force] [--dry-run] [--dump-templates <dir>]` (run from the app root; `/e2e-init` runs it).
- **Detects:** TS vs JS (tsconfig or .ts/.tsx), package manager (lockfile), bundler (Vite/Next/CRA), start script (`dev` > `start` > `serve`), port (flag in script, vite config, framework default), SSO libraries (flagged, not automated).
- **Creates** (never overwrites without `--force`; safe to re-run): the final structure inside `playwright-framework/` (own `package.json`; the template is embedded in `init.mjs`, view it with `--dump-templates`), `.env` from `.env.example`, `.vscode/mcp.json` (merged), installs `@playwright/test dotenv typescript@5 @types/node` and Chromium (TypeScript is pinned to 5.x: TS 7 no longer exposes the compiler API used for the JS conversion); JS mode transpiles the TS skeleton and drops tsconfig/typecheck.
- **Verifies:** `playwright test --list`, a smoke test that starts the app and opens the browser, an informational typecheck (TS, never blocks), and (with `--verify-mcp`) the MCP server's tool list. Exit code 1 if any verification FAILs.
- Verified on a React/Vite app in TS and JS mode. NOT verified: CRA/Next.js apps, monorepos, Windows, pnpm/yarn-only machines.
- Large apps: group pages per feature (e.g. `pages/employees/`) only inside the existing top-level folders.

## R14 - Worked example (verified): Login + Employees

Built with this kit on a demo React/Vite app: 19 tests passing in mock mode (incl. smoke), 0 unmocked API calls, typecheck clean (no lint step), stable with `--repeat-each=3` and parallel workers, mutation-tested. Paths are relative to `playwright-framework/`. Copy the SHAPE (layering, naming, stateful mocks, scenario-ID titles, `capture()` in page helpers, POM-only specs), not the names. Each file starts with a `#### FILE` marker.

#### FILE `pages/login.page.ts`
```ts
// e2e/pages/LoginPage.ts
import { expect } from '@playwright/test';
import { BasePage } from './base.page';
import { EmployeesPage } from './employees.page';

export class LoginPage extends BasePage {
  readonly path = '/login';
  readonly username = this.page.getByLabel('Username');
  readonly password = this.page.getByLabel('Password');
  readonly submit = this.page.getByRole('button', { name: 'Login' });
  readonly errorBanner = this.page.getByTestId('login-error-banner');

  async login(username: string, password: string): Promise<EmployeesPage> {
    await this.fillAndSubmit(username, password);
    return new EmployeesPage(this.page);
  }

  async loginExpectingFailure(username: string, password: string): Promise<void> {
    await this.fillAndSubmit(username, password);
  }

  async expectErrorShown(message: string | RegExp): Promise<void> {
    await expect(this.errorBanner).toContainText(message);
    await this.capture('Login error shown'); // evidence
  }

  async expectOnLoginPage(): Promise<void> {
    await expect(this.page).toHaveURL(/\/login$/);
    await expect(this.submit).toBeVisible();
    await this.capture('On login page');
  }

  private async fillAndSubmit(username: string, password: string): Promise<void> {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}
```

#### FILE `pages/employees.page.ts`
```ts
// e2e/pages/EmployeesPage.ts
import { expect } from '@playwright/test';
import { BasePage } from './base.page';
import { EmployeeForm } from '../components/employee-form.component';
import { LoginPage } from './login.page';

export class EmployeesPage extends BasePage {
  readonly path = '/employees';
  readonly heading = this.page.getByRole('heading', { name: 'Employees' });
  readonly welcome = this.page.getByTestId('employees-welcome');
  readonly searchBox = this.page.getByPlaceholder('Search employees');
  readonly addButton = this.page.getByRole('button', { name: 'Add Employee' });
  readonly logoutButton = this.page.getByRole('button', { name: 'Logout' });
  readonly rows = this.page.getByTestId(/^employee-row-/);
  readonly errorBanner = this.page.getByTestId('employees-error-banner');
  readonly loading = this.page.getByTestId('employees-loading');
  readonly emptyState = this.page.getByTestId('employees-empty-state');
  readonly nextButton = this.page.getByRole('button', { name: 'Next' });
  readonly previousButton = this.page.getByRole('button', { name: 'Previous' });
  readonly pageIndicator = this.page.getByTestId('employees-page-indicator');
  readonly form = new EmployeeForm(this.page);

  async expectLoaded(): Promise<void> {
    await expect(this.heading).toBeVisible();
    await expect(this.welcome).toContainText('Welcome');
    await this.capture('Employees page loaded');
  }

  async search(term: string): Promise<void> {
    await this.searchBox.fill(term);
  }

  async openAddForm(): Promise<EmployeeForm> {
    await this.addButton.click();
    await this.form.expectOpen();
    await this.capture('Add employee form opened');
    return this.form;
  }

  rowByName(name: string) {
    return this.rows.filter({ hasText: name });
  }

  async deleteEmployee(id: number): Promise<void> {
    await this.page.getByTestId(`employee-delete-button-${id}`).click();
  }

  async goToNextPage(): Promise<void> {
    await this.nextButton.click();
  }

  async logout(): Promise<LoginPage> {
    await this.logoutButton.click();
    return new LoginPage(this.page);
  }

  async expectRowCount(count: number): Promise<void> {
    await expect(this.rows).toHaveCount(count);
  }

  async expectEmployeeListed(name: string): Promise<void> {
    await expect(this.rowByName(name)).toBeVisible();
    await this.capture(`Employee listed: ${name}`);
  }

  async expectEmployeeNotListed(name: string): Promise<void> {
    await expect(this.rowByName(name)).toHaveCount(0);
    await this.capture(`Employee not listed: ${name}`);
  }
}
```

#### FILE `components/employee-form.component.ts`
```ts
// e2e/components/EmployeeForm.ts - "Add employee" dialog
import { expect } from '@playwright/test';
import { BaseComponent } from './base.component';

export type NewEmployee = { name: string; email: string; department?: string };

export class EmployeeForm extends BaseComponent {
  readonly root = this.page.getByRole('dialog', { name: 'Add employee' });
  readonly name = this.root.getByLabel('Name');
  readonly email = this.root.getByLabel('Email');
  readonly department = this.root.getByLabel('Department');
  readonly save = this.root.getByRole('button', { name: 'Save' });
  readonly cancel = this.root.getByRole('button', { name: 'Cancel' });
  readonly nameError = this.root.getByTestId('employee-form-name-error');
  readonly emailError = this.root.getByTestId('employee-form-email-error');
  readonly serverError = this.root.getByTestId('employee-form-server-error');

  async fill(e: NewEmployee): Promise<void> {
    await this.name.fill(e.name);
    await this.email.fill(e.email);
    if (e.department) await this.department.selectOption(e.department);
  }

  async submit(): Promise<void> {
    await this.save.click();
  }

  async close(): Promise<void> {
    await this.cancel.click();
  }

  async expectOpen(): Promise<void> {
    await expect(this.root).toBeVisible();
  }

  async expectClosed(): Promise<void> {
    await expect(this.root).toBeHidden();
  }
}
```

#### FILE `fixtures/custom.fixture.ts`
```ts
// fixtures/custom.fixture.ts - custom fixtures. Page objects are instantiated ONLY here.
import { test as base, expect } from '@playwright/test';
import { ApiMock } from '../utils/mockApi';
import { installBaselineMocks } from './mocks/baseline.mocks';
import { AppPage } from '../pages/app.page';
import { LoginPage } from '../pages/login.page';
import { EmployeesPage } from '../pages/employees.page';

type Fixtures = {
  apiMock: ApiMock;
  appPage: AppPage;
  loginPage: LoginPage;
  employeesPage: EmployeesPage;
  // register one fixture per page/component used by specs
};

export const test = base.extend<Fixtures>({
  // auto: unmocked-call guard + baseline mocks are active in every test (mock mode only)
  apiMock: [
    async ({ page }, use) => {
      const api = new ApiMock(page);
      await api.guardUnmocked();
      await installBaselineMocks(api);
      await use(api);
      if (!api.tolerateUnmocked) expect(api.unmocked, 'API calls without a mock').toEqual([]);
    },
    { auto: true },
  ],
  appPage: async ({ page }, use) => { await use(new AppPage(page)); },
  loginPage: async ({ page }, use) => { await use(new LoginPage(page)); },
  employeesPage: async ({ page }, use) => { await use(new EmployeesPage(page)); },
});

export { expect };
```

#### FILE `fixtures/auth.setup.ts`
```ts
// e2e/auth.setup.ts - logs in once through the UI (mocked API in mock mode) and saves storage state.
import { test as setup } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ApiMock } from '../utils/mockApi';
import { installBaselineMocks } from './mocks/baseline.mocks';
import { installEmployeeMocks } from './mocks/employees.mocks';
import { credential } from '../config/environment';
import { LoginPage } from '../pages/login.page';
import { AUTH_STATE_PATH } from '../utils/constants';

setup('authenticate', async ({ page }) => {
  fs.mkdirSync(path.dirname(AUTH_STATE_PATH), { recursive: true });
  const api = new ApiMock(page);
  await api.guardUnmocked();
  await installBaselineMocks(api);
  await installEmployeeMocks(api); // post-login landing page (/employees) loads the list

  const loginPage = new LoginPage(page);
  await loginPage.goto();
  const employees = await loginPage.login(credential('E2E_USERNAME'), credential('E2E_PASSWORD'));
  await employees.expectLoaded();
  await page.context().storageState({ path: AUTH_STATE_PATH });
});
```

#### FILE `fixtures/mocks/baseline.mocks.ts`
```ts
// e2e/mocks/baseline.ts - calls the app makes on every page load / after login.
import type { ApiMock } from '../../utils/mockApi';
import { readJson } from '../../utils/fileReader';

const loginOk = readJson<{ token: string; user: { name: string; role: string } }>('mocks/baseline/POST_auth_login.200.json');
const meOk = readJson<{ name: string; role: string }>('mocks/baseline/GET_me.200.json');

export async function installBaselineMocks(api: ApiMock): Promise<void> {
  // derived from: src/api.ts login(); src/auth.tsx signIn() reads token + user
  await api.mock('POST', /\/api\/auth\/login$/, { body: loginOk });
  // derived from: src/auth.tsx AuthProvider effect -> api.me() when a token exists
  await api.mock('GET', /\/api\/me$/, { body: meOk });
}
```

#### FILE `fixtures/mocks/employees.mocks.ts`
```ts
// e2e/mocks/employees.ts - mocks for the Employees feature (stateful per test).
import type { ApiMock } from '../../utils/mockApi';
import { springError, springPage } from '../../utils/helpers';
import { readJson } from '../../utils/fileReader';

type Row = { id: number; name: string; email: string; department: string };
const seed = readJson<Row[]>('mocks/employees/GET_employees.200.json');
const created = readJson<Row>('mocks/employees/POST_employees.201.json');
const conflict = readJson<unknown>('mocks/employees/POST_employees.409.json');
const serverError = readJson<unknown>('mocks/employees/GET_employees.500.json');
const LIST = /\/api\/employees(\?.*)?$/;
const ONE = /\/api\/employees\/\d+$/;

/**
 * Default happy-path mocks with in-memory state so add/delete behave realistically.
 * derived from: src/api.ts listEmployees (GET ?search&page&size -> Spring Page<T>),
 *               addEmployee (POST -> 201 entity), deleteEmployee (DELETE /{id} -> 204).
 */
export async function installEmployeeMocks(api: ApiMock): Promise<void> {
  const rows: Row[] = seed.map((r) => ({ ...r }));
  let nextId = 100;

  await api.mockFn('GET', LIST, ({ url }) => {
    const search = (url.searchParams.get('search') ?? '').toLowerCase();
    const page = Number(url.searchParams.get('page') ?? 0);
    const size = Number(url.searchParams.get('size') ?? 5);
    const hits = rows.filter((e) => e.name.toLowerCase().includes(search) || e.email.toLowerCase().includes(search));
    return { body: springPage(hits.slice(page * size, page * size + size), page, size, hits.length) };
  });
  await api.mockFn('POST', LIST, ({ body }) => {
    const row = { ...created, ...(body as Partial<Row>), id: nextId++ };
    rows.push(row);
    return { status: 201, body: row };
  });
  await api.mockFn('DELETE', ONE, ({ url }) => {
    const id = Number(url.pathname.split('/').pop());
    const i = rows.findIndex((r) => r.id === id);
    if (i >= 0) rows.splice(i, 1);
    return { status: 204 };
  });
}

/** Error / empty / slow states: always mocked, also in live mode. Register AFTER installEmployeeMocks. */
export const forceEmployeeList = {
  empty: (api: ApiMock) => api.force('GET', LIST, { body: springPage([], 0, 5, 0) }),
  serverError: (api: ApiMock) => api.force('GET', LIST, { status: 500, body: serverError }),
  slow: (api: ApiMock, delayMs = 1500) =>
    api.force('GET', LIST, { delayMs, body: springPage(seed.slice(0, 5), 0, 5, seed.length) }),
};
export const forceDuplicateEmail = (api: ApiMock) => api.force('POST', LIST, { status: 409, body: conflict });
export const forceDeleteFails = (api: ApiMock) =>
  api.force('DELETE', ONE, { status: 500, body: springError(500, 'Unexpected error', '/api/employees/1', 'Internal Server Error') });
```

#### FILE `tests/login.spec.ts`
```ts
// e2e/tests/login/login.spec.ts - spec only talks to page objects (from fixtures); one explicit test per scenario
import { test, expect } from '../fixtures/custom.fixture';
import { credential } from '../config/environment';
import { springError } from '../utils/helpers';
import { installEmployeeMocks } from '../fixtures/mocks/employees.mocks';
import { readJson } from '../utils/fileReader';

const { wrongPassword, emptyCredentials } = readJson<Record<'wrongPassword' | 'emptyCredentials', { username: string; password: string }>>('users.json');

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Login @smoke', () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
  });

  test('F1-01 valid user reaches the dashboard', async ({ loginPage, apiMock }) => {
    await installEmployeeMocks(apiMock); // the post-login landing page loads the employee list
    const dashboard = await loginPage.login(credential('E2E_USERNAME'), credential('E2E_PASSWORD'));
    await dashboard.expectLoaded();
  });

  test('F1-02 wrong password shows an error', async ({ loginPage, apiMock }) => {
    await apiMock.force('POST', /\/api\/auth\/login$/, {
      status: 401,
      body: springError(401, 'Bad credentials', '/api/auth/login', 'Unauthorized'),
    });
    await loginPage.loginExpectingFailure(wrongPassword.username, wrongPassword.password);
    await loginPage.expectErrorShown(/invalid|bad credentials/i);
    await expect(loginPage.submit).toBeEnabled();
  });

  test('F1-03 empty credentials show required-field errors', async ({ loginPage }) => {
    await loginPage.loginExpectingFailure(emptyCredentials.username, emptyCredentials.password);
    await loginPage.expectErrorShown(/required/i);
  });
});
```

#### FILE `tests/employees.spec.ts`
```ts
// e2e/tests/employees/employees.spec.ts - scenarios F2-xx from e2e/COVERAGE.md
import { test, expect } from '../fixtures/custom.fixture';
import { installEmployeeMocks, forceEmployeeList, forceDuplicateEmail, forceDeleteFails } from '../fixtures/mocks/employees.mocks';
import { readJson } from '../utils/fileReader';

const { newHire } = readJson<{ newHire: { name: string; email: string; department: string } }>('employees.json');

test.describe('Employees @regression', () => {
  test.beforeEach(async ({ apiMock }) => {
    await installEmployeeMocks(apiMock);
  });

  test('F2-01 lists the first page of employees @smoke', async ({ employeesPage }) => {
    await employeesPage.goto();
    await employeesPage.expectLoaded();
    await employeesPage.expectRowCount(5);
    await employeesPage.expectEmployeeListed('Asha Rao');
  });

  test('F2-02 search filters the list and sends the search term', async ({ employeesPage, apiMock }) => {
    await employeesPage.goto();
    await employeesPage.search('asha');
    await employeesPage.expectRowCount(1);
    await employeesPage.expectEmployeeListed('Asha Rao');
    await expect.poll(() => apiMock.requestsTo('GET', /search=asha/).length).toBeGreaterThan(0);
  });

  test('F2-03 adds an employee and sends the entered data', async ({ employeesPage, apiMock }) => {
    await employeesPage.goto();
    const form = await employeesPage.openAddForm();
    await form.fill(newHire);
    await form.submit();
    await form.expectClosed();
    await expect.poll(() => apiMock.requestsTo('POST', /\/api\/employees$/)[0]?.body).toMatchObject(newHire);
    await employeesPage.search(newHire.name);
    await employeesPage.expectEmployeeListed(newHire.name);
  });

  test('F2-04 name is required when adding', async ({ employeesPage, apiMock }) => {
    await employeesPage.goto();
    const form = await employeesPage.openAddForm();
    await form.fill({ name: '', email: newHire.email });
    await form.submit();
    await expect(form.nameError).toHaveText('Name is required');
    expect(apiMock.requestsTo('POST', /\/api\/employees$/)).toHaveLength(0);
  });

  test('F2-05 email must be valid when adding', async ({ employeesPage }) => {
    await employeesPage.goto();
    const form = await employeesPage.openAddForm();
    await form.fill({ name: newHire.name, email: 'not-an-email' });
    await form.submit();
    await expect(form.emailError).toHaveText('Enter a valid email');
  });

  test('F2-06 duplicate email shows the server message and keeps the form open', async ({ employeesPage, apiMock }) => {
    await forceDuplicateEmail(apiMock);
    await employeesPage.goto();
    const form = await employeesPage.openAddForm();
    await form.fill(newHire);
    await form.submit();
    await expect(form.serverError).toHaveText('Email already exists');
    await form.expectOpen();
  });

  test('F2-07 shows the empty state when there are no employees', async ({ employeesPage, apiMock }) => {
    await forceEmployeeList.empty(apiMock);
    await employeesPage.goto();
    await expect(employeesPage.emptyState).toHaveText('No employees found');
    await employeesPage.expectRowCount(0);
  });

  test('F2-08 shows an error banner when loading fails', async ({ employeesPage, apiMock }) => {
    await forceEmployeeList.serverError(apiMock);
    await employeesPage.goto();
    await expect(employeesPage.errorBanner).toContainText('Something went wrong while loading employees');
  });

  test('F2-09 deletes an employee', async ({ employeesPage, apiMock }) => {
    await employeesPage.goto();
    await employeesPage.expectEmployeeListed('Asha Rao');
    await employeesPage.deleteEmployee(1);
    await employeesPage.expectEmployeeNotListed('Asha Rao');
    expect(apiMock.requestsTo('DELETE', /\/api\/employees\/1$/)).toHaveLength(1);
  });

  test('F2-10 shows an error when delete fails', async ({ employeesPage, apiMock }) => {
    await forceDeleteFails(apiMock);
    await employeesPage.goto();
    await employeesPage.deleteEmployee(1);
    await expect(employeesPage.errorBanner).toHaveText('Could not delete employee');
    await employeesPage.expectEmployeeListed('Asha Rao');
  });

  test('F2-11 paginates to the next page', async ({ employeesPage }) => {
    await employeesPage.goto();
    await expect(employeesPage.pageIndicator).toHaveText('Page 1 of 2');
    await expect(employeesPage.previousButton).toBeDisabled();
    await employeesPage.goToNextPage();
    await expect(employeesPage.pageIndicator).toHaveText('Page 2 of 2');
    await employeesPage.expectRowCount(2);
    await expect(employeesPage.nextButton).toBeDisabled();
  });

  test('F2-12 shows a loading indicator while employees load', async ({ employeesPage, apiMock }) => {
    await forceEmployeeList.slow(apiMock);
    await employeesPage.goto();
    await expect(employeesPage.loading).toBeVisible();
    await expect(employeesPage.loading).toBeHidden();
    await employeesPage.expectRowCount(5);
  });

  test('F2-13 logout returns to the login page', async ({ employeesPage }) => {
    await employeesPage.goto();
    const login = await employeesPage.logout();
    await login.expectOnLoginPage();
  });
});

test.describe('Employees access @smoke', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('F2-14 unauthenticated user is redirected to login', async ({ employeesPage, loginPage }) => {
    await employeesPage.goto();
    await loginPage.expectOnLoginPage();
  });
});
```

#### FILE `test-data/users.json`
```json
{
  "wrongPassword": { "username": "unknown.user", "password": "wrong-password" },
  "emptyCredentials": { "username": "", "password": "" }
}
```

#### FILE `test-data/employees.json`
```json
{
  "newHire": { "name": "Priya Sharma", "email": "priya.sharma@example.com", "department": "Finance" }
}
```

#### FILE `test-data/mocks/baseline/GET_me.200.json`
```json
{ "name": "Test User", "role": "ADMIN" }
```

#### FILE `test-data/mocks/baseline/POST_auth_login.200.json`
```json
{ "token": "fake-jwt-token", "user": { "name": "Test User", "role": "ADMIN" } }
```

#### FILE `test-data/mocks/employees/GET_employees.200.json`
```json
[
  { "id": 1, "name": "Asha Rao", "email": "asha.rao@example.com", "department": "Engineering" },
  { "id": 2, "name": "Bilal Khan", "email": "bilal.khan@example.com", "department": "HR" },
  { "id": 3, "name": "Chitra Iyer", "email": "chitra.iyer@example.com", "department": "Finance" },
  { "id": 4, "name": "Dev Patel", "email": "dev.patel@example.com", "department": "Engineering" },
  { "id": 5, "name": "Esha Nair", "email": "esha.nair@example.com", "department": "HR" },
  { "id": 6, "name": "Farhan Ali", "email": "farhan.ali@example.com", "department": "Finance" },
  { "id": 7, "name": "Gita Menon", "email": "gita.menon@example.com", "department": "Engineering" }
]
```

#### FILE `test-data/mocks/employees/POST_employees.201.json`
```json
{ "id": 100, "name": "New Hire", "email": "new.hire@example.com", "department": "Engineering" }
```

#### FILE `test-data/mocks/employees/POST_employees.409.json`
```json
{ "timestamp": "2026-12-18T10:00:00", "status": 409, "error": "Conflict", "message": "Email already exists", "path": "/api/employees" }
```

#### FILE `test-data/mocks/employees/GET_employees.500.json`
```json
{ "timestamp": "2026-12-18T10:00:00", "status": 500, "error": "Internal Server Error", "message": "Unexpected error", "path": "/api/employees" }
```

#### FILE `COVERAGE.md`
```md
# E2E Scenario Coverage

Status: planned -> automated(mock|live) -> passing | failing | blocked(reason)
Mocked-from-code scenarios are unverified against the live backend until run with `E2E_API_MODE=live`.

## Login  (automated 3 / 3)

| ID | Category | Scenario | Code evidence | Test | Status |
|----|----------|----------|---------------|------|--------|
| F1-01 | Happy | Valid login lands on Employees | Login.tsx onSubmit -> nav('/employees') | login.spec: valid user reaches the dashboard | passing (mock) |
| F1-02 | API-error | 401 shows "Invalid credentials" | Login.tsx catch status 401 | login.spec: wrong password shows an error | passing (mock) |
| F1-03 | Validation | Empty fields show required message | Login.tsx onSubmit guard | login.spec: empty credentials | passing (mock) |

## Employees  (automated 14 / 14)

| ID | Category | Scenario | Code evidence | Test | Status |
|----|----------|----------|---------------|------|--------|
| F2-01 | Happy | First page lists 5 employees | Employees.tsx load(), size=5 | F2-01 | passing (mock) |
| F2-02 | Happy | Search filters + sends `search` param | Employees.tsx search input -> api.listEmployees | F2-02 | passing (mock) |
| F2-03 | Happy | Add employee sends payload, closes form, appears in list | AddForm.submit -> api.addEmployee | F2-03 | passing (mock) |
| F2-04 | Validation | Name required | AddForm.submit `Name is required` | F2-04 | passing (mock) |
| F2-05 | Validation | Valid email required | AddForm.submit EMAIL_RE | F2-05 | passing (mock) |
| F2-06 | API-error | 409 shows server message, form stays open | AddForm catch status 409 | F2-06 | passing (mock) |
| F2-07 | Empty | Empty list shows empty state | Employees.tsx content.length === 0 | F2-07 | passing (mock) |
| F2-08 | API-error | List 500 shows error banner | Employees.tsx load().catch | F2-08 | passing (mock) |
| F2-09 | Happy | Delete removes the row (DELETE called) | Employees.tsx remove() | F2-09 | passing (mock) |
| F2-10 | API-error | Delete failure shows banner, row stays | Employees.tsx remove().catch | F2-10 | passing (mock) |
| F2-11 | Navigation | Pagination Next/Previous + disabled states | Employees.tsx nav block | F2-11 | passing (mock) |
| F2-12 | UI-state | Loading indicator while fetching | Employees.tsx loading flag | F2-12 | passing (mock) |
| F2-13 | Navigation | Logout returns to login | Employees.tsx signOut / auth.tsx | F2-13 | passing (mock) |
| F2-14 | Permission | Unauthenticated user redirected to /login | auth.tsx Protected | F2-14 | passing (mock) |

Not automated (reason): role-based differences (no role logic in the UI code); Department select behaviour beyond payload (no logic).
```
