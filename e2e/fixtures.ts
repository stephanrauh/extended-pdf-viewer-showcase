import { test as base, expect, type ConsoleMessage } from '@playwright/test';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as path from 'node:path';
import { recordUiCoverage, UI_COVERAGE_ENABLED } from './coverage/ui-coverage-recorder';

/**
 * Pick the pdf.js build the whole e2e suite runs against, based on the branch
 * currently checked out in the sibling `mypdf.js` repo:
 *
 *   - branch name contains "bleeding-edge"  → every test runs against the
 *     bleeding-edge build (the showcase's `assetsFolder: 'bleeding-edge'`),
 *     so the suite validates whatever engine you're developing on;
 *   - `../mypdf.js` is missing, is not a git work tree, or is on any other
 *     branch / a stable tag / detached HEAD  → default to the stable build.
 *
 * The switch is driven through the same `showcase.viewer` localStorage key the
 * app itself uses (see nav.component.ts#activateViewer), seeded below.
 */
function detectBleedingEdge(): boolean {
  // fixtures.ts lives in <showcase>/e2e, so mypdf.js is two levels up.
  const mypdfDir = path.resolve(__dirname, '../../mypdf.js');
  try {
    if (!existsSync(mypdfDir)) return false;
    const git = (args: string): string =>
      execSync(`git -C "${mypdfDir}" ${args}`, {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim();
    if (git('rev-parse --is-inside-work-tree') !== 'true') return false;
    return /bleeding-edge/i.test(git('rev-parse --abbrev-ref HEAD'));
  } catch {
    // No git, no repo, or any other failure → safe stable default.
    return false;
  }
}

/** True when the suite should exercise the bleeding-edge pdf.js build. */
export const usingBleedingEdge = detectBleedingEdge();

// eslint-disable-next-line no-console
console.log(
  `[e2e] mypdf.js → running against the ${usingBleedingEdge ? 'bleeding-edge' : 'stable'} build`,
);

type Fixtures = {
  consoleLog: ConsoleMessage[];
  pageErrors: Error[];
  failedRequests: string[];
  seedStorage: void;
  uiCoverage: void;
};

type Options = {
  /**
   * Uncaught exceptions on the page fail the test, even when every explicit
   * assertion passed. A test that deliberately provokes an exception opts the
   * matching messages out with `test.use({ allowedPageErrors: [/…/] })`.
   * Keep the list per test file and per pattern - a blanket allow hides the
   * regressions this check exists to catch.
   */
  allowedPageErrors: RegExp[];
};

/**
 * Browser notices that WebKit reports as page errors although no code threw.
 * Matched exactly, for every test - unlike `allowedPageErrors`, which is meant
 * for exceptions a test provokes on purpose.
 */
const BENIGN_PAGE_ERRORS: RegExp[] = [
  // A ResizeObserver callback changed the layout of an observed element (e.g.
  // pdf.js's find bar toggling `wrapContainers`); the remaining notifications
  // are delivered in the next frame. Chromium doesn't surface this as a page
  // error; WebKit does, intermittently.
  /^ResizeObserver loop completed with undelivered notifications\.$/,
];

export const test = base.extend<Fixtures & Options>({
  allowedPageErrors: [[], { option: true }],
  seedStorage: [
    async ({ page }, use, testInfo) => {
      // Record the build under test, so the HTML report answers "which engine
      // did this run use?" on its own. An all-green run keeps no trace and no
      // screenshot (both are retain-on-failure), and the console.log
      // attachment carries the viewer's banner, not the bundle path - so
      // without this the only evidence is the line fixtures.ts logs to stdout.
      testInfo.annotations.push({
        type: 'engine',
        description: usingBleedingEdge ? 'bleeding-edge' : 'stable',
      });

      // The showcase remembers a few demo toggles in localStorage. Seed the
      // ones whose default would break tests under a fresh-profile run.
      await page.addInitScript(() => {
        // /simple defaults this to `true`, but the fast `npm run build:lib`
        // dev build skips producing `viewer-*.min.mjs` (only the published
        // npm package ships minified). Force the unminified bundle so the
        // local dev build can serve the request.
        localStorage.setItem(
          'ngx-extended-pdf-viewer.simple.minifiedJSLibraries',
          'false',
        );
      });
      // Keep a handle on the viewer's PDFViewerApplication as `window.__ngxApp`,
      // so a test can read the viewer's state (current page, zoom, document)
      // instead of guessing it from the DOM. The library publishes it once per
      // page load on this event (see pdf-script-loader.service.ts); the object
      // survives a remount of <ngx-extended-pdf-viewer>.
      await page.addInitScript(() => {
        document.addEventListener('ngxViewerFileHasBeenLoaded', (e: Event) => {
          (window as unknown as Record<string, unknown>).__ngxApp = (e as CustomEvent).detail.PDFViewerApplication;
        });
      });
      // Align the whole suite with the checked-out mypdf.js branch: when it's
      // bleeding-edge, switch the showcase to the bleeding-edge build for every
      // test (same key the in-app viewer switch uses). On stable we leave the
      // app's own default ('assets') untouched.
      if (usingBleedingEdge) {
        await page.addInitScript(() => {
          localStorage.setItem('showcase.viewer', 'bleeding-edge');
        });
      }
      await use(undefined);
    },
    { auto: true },
  ],

  // Opt-in (E2E_UI_COVERAGE=1): logs which viewer elements the test touches,
  // for the UI coverage map (e2e/coverage/README.md).
  uiCoverage: [
    async ({ page }, use, testInfo) => {
      if (!UI_COVERAGE_ENABLED) return use(undefined);
      await recordUiCoverage(page, testInfo, () => use(undefined));
    },
    { auto: true },
  ],

  consoleLog: [
    async ({ page }, use, testInfo) => {
      const messages: ConsoleMessage[] = [];
      page.on('console', (msg) => messages.push(msg));

      await use(messages);

      if (messages.length === 0) return;
      const body = messages
        .map((m) => `[${m.type()}] ${m.text()}`)
        .join('\n');
      await testInfo.attach('console.log', {
        body,
        contentType: 'text/plain',
      });
      if (testInfo.status !== testInfo.expectedStatus) {
        // eslint-disable-next-line no-console
        console.log(
          `\n=== console.log captured for "${testInfo.title}" ===\n${body}\n=== end ===\n`,
        );
      }
    },
    { auto: true },
  ],

  pageErrors: [
    async ({ page, allowedPageErrors }, use, testInfo) => {
      const errors: Error[] = [];
      page.on('pageerror', (err) => errors.push(err));

      await use(errors);

      if (errors.length === 0) return;
      const body = errors
        .map((e) => `${e.name}: ${e.message}\n${e.stack ?? ''}`)
        .join('\n\n');
      await testInfo.attach('pageerrors.log', {
        body,
        contentType: 'text/plain',
      });
      if (testInfo.status !== testInfo.expectedStatus) {
        // eslint-disable-next-line no-console
        console.log(
          `\n=== pageerrors captured for "${testInfo.title}" ===\n${body}\n=== end ===\n`,
        );
        // The test already failed on its own; don't bury that message.
        return;
      }

      // The test's own assertions passed - but an uncaught exception on the
      // page is a bug in the viewer regardless of what the test looked at
      // (a listener that threw, a broken lazy import, a null deref after a
      // teardown). Fail here so it can't hide behind a green assertion.
      const unexpected = errors.filter(
        (e) =>
          !BENIGN_PAGE_ERRORS.some((re) => re.test(e.message)) &&
          !allowedPageErrors.some((re) => re.test(`${e.name}: ${e.message}`)),
      );
      if (unexpected.length > 0) {
        // Message plus the first few frames: enough to see *where* it threw
        // without opening the report.
        const summary = unexpected
          .map((e) => {
            const frames = (e.stack ?? '')
              .split('\n')
              .filter((l) => /^\s+at /.test(l))
              .slice(0, 3)
              .join('\n');
            return `  - ${e.name}: ${e.message.split('\n')[0]}\n${frames}`;
          })
          .join('\n');
        throw new Error(
          `${unexpected.length} uncaught page error(s) during "${testInfo.title}" ` +
            `(full stacks in the pageerrors.log attachment):\n${summary}`,
        );
      }
    },
    { auto: true },
  ],

  failedRequests: [
    async ({ page }, use, testInfo) => {
      const failed: string[] = [];
      page.on('response', (res) => {
        if (res.status() >= 400) failed.push(`${res.status()} ${res.url()}`);
      });
      page.on('requestfailed', (req) => {
        failed.push(`FAILED ${req.url()} (${req.failure()?.errorText ?? 'unknown'})`);
      });

      await use(failed);

      if (failed.length === 0) return;
      const body = failed.join('\n');
      await testInfo.attach('failed-requests.log', {
        body,
        contentType: 'text/plain',
      });
      if (testInfo.status !== testInfo.expectedStatus) {
        // eslint-disable-next-line no-console
        console.log(
          `\n=== failed requests for "${testInfo.title}" ===\n${body}\n=== end ===\n`,
        );
      }
    },
    { auto: true },
  ],
});

export { expect };
