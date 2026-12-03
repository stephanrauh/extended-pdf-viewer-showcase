import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';

/**
 * T72 — viewers of separate Angular applications on one page.
 *
 * Micro-frontend shells mount, unmount and remount whole Angular applications on one page. Every application
 * has its own root injector, so it has its own instances of the library's `providedIn: 'root'` services, but the
 * page and the browser's module cache are shared.
 *
 * The browser evaluates an ES module only once per URL. Adding a `<script type="module">` for a URL it has
 * already loaded doesn't run the module again, so the module doesn't fire `ngxViewerFileHasBeenLoaded` again.
 * Until stephanrauh/ngx-extended-pdf-viewer#3322, every application had a module pool of its own (the pool gives
 * every viewer its own copy of the viewer module, #3306). A new pool started empty and asked for the viewer module
 * at its plain URL - which the browser had cached already. The viewer waited for the event forever and never showed
 * the PDF. Under a Trusted Types CSP, the second application didn't even get that far: it created the 'pdf-viewer'
 * policy a second time, which throws.
 *
 * The test covers both micro-frontend cases:
 * - restart: an application is destroyed and started again (or a second application is started after the first
 *   one has gone);
 * - side by side: two applications show a viewer at the same time.
 *
 * `/e2e/separate-apps` starts the applications with `createApplication()` (see SeparateAppsHarnessComponent).
 */

const LOAD_TIMEOUT = 30_000;

type Apps = { start(name: string): Promise<void>; stop(name: string): void; loaded(name: string): boolean };

/** Starts an application and resolves with the milliseconds until its viewer emitted `pdfLoaded`, or `null`. */
async function startAndTimeLoad(page: Page, name: string): Promise<number | null> {
  const started = Date.now();
  await page.evaluate((n) => (window as unknown as { __apps: Apps }).__apps.start(n), name);
  try {
    await page.waitForFunction((n) => (window as unknown as { __apps: Apps }).__apps.loaded(n), name, { timeout: LOAD_TIMEOUT });
    return Date.now() - started;
  } catch {
    return null;
  }
}

async function openHarness(page: Page): Promise<string[]> {
  const viewerModules: string[] = [];
  page.on('request', (request) => {
    const file = new URL(request.url()).pathname.split('/').pop()!;
    if (/^viewer-.*\.mjs$/.test(file)) {
      viewerModules.push(file + new URL(request.url()).search);
    }
  });
  await page.goto('/e2e/separate-apps');
  await page.waitForFunction(() => '__apps' in window);
  return viewerModules;
}

test('a restarted application shows its viewer (#3322)', async ({ page }) => {
  test.setTimeout(3 * LOAD_TIMEOUT);
  const viewerModules = await openHarness(page);

  const first = await startAndTimeLoad(page, 'first');
  await page.evaluate(() => (window as unknown as { __apps: Apps }).__apps.stop('first'));
  const restarted = await startAndTimeLoad(page, 'restarted');

  console.log(`T72 restart: first app ${first} ms, restarted app ${restarted ?? 'never'} ms; viewer modules requested: ${viewerModules.join(', ')}`);
  expect(first, 'the first application loads its viewer').not.toBeNull();
  expect(restarted, 'the restarted application loads its viewer').not.toBeNull();
});

test('two applications show a viewer side by side (#3322)', async ({ page }) => {
  test.setTimeout(3 * LOAD_TIMEOUT);
  const viewerModules = await openHarness(page);

  const a = await startAndTimeLoad(page, 'a');
  const b = await startAndTimeLoad(page, 'b');

  console.log(`T72 side by side: app a ${a} ms, app b ${b ?? 'never'} ms; viewer modules requested: ${viewerModules.join(', ')}`);
  expect(a, 'application a loads its viewer').not.toBeNull();
  expect(b, 'application b loads its viewer').not.toBeNull();
  await expect(page.locator('[data-app] ngx-extended-pdf-viewer .page canvas').first()).toBeVisible();
});
