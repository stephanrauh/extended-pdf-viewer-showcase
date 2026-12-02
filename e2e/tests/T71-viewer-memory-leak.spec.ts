import type { CDPSession, Page } from '@playwright/test';
import { test, expect } from '../fixtures';

/**
 * T71 — a destroyed viewer is released from memory.
 *
 * Applications show a viewer in a dialog or a tab and destroy it again. Every viewer destroyed this way must
 * become garbage: its component, its DOM and its listeners. Two leaks kept all of them alive, so the memory of
 * the tab grew with every viewer (about 3,000 DOM nodes and 120 listeners each):
 *
 * - stephanrauh/ngx-extended-pdf-viewer#3320 (since 32.0.0): the form hooks of a new viewer were written into the
 *   link service of the destroyed viewer whose module it reused, and the hooks were never removed again.
 * - stephanrauh/ngx-extended-pdf-viewer#2329 (all versions): pdf.js aborts its global AbortController only in
 *   testingClose(), so the listeners registered with its signal (e.g. the PDFViewer's) were never removed.
 * - #3320, too: the editor classes outlive the viewer, and their static `eventBus` and `AnnotationEditor._l10n`
 *   kept the first viewer (its l10n holds the viewer's DOM).
 *
 * The test shows and destroys the viewer CYCLES times, then counts the `<ngx-extended-pdf-viewer>` elements left in
 * the JS heap after garbage collections (DevTools protocol, so Chromium only).
 *
 * The count is not 1 (the live viewer):
 * - pdf.js keeps a closed viewer for 30 s: its rendering queue cleans up after an idle timeout (CLEANUP_TIMEOUT in
 *   web/pdf_rendering_queue.js), and the pending timer keeps the viewer reachable until it has fired. So the test
 *   polls for up to RELEASE_TIMEOUT.
 * - In development mode, Angular's injector profiler (setupFrameworkInjectorProfiler) records the context of the
 *   first injection of every token - and with it the first viewer, forever. A production build doesn't keep it.
 *   FIXED_COST allows for it.
 * With the #3320 or #2329 leak, every destroyed viewer stays: CYCLES + 1 elements.
 */

const CYCLES = 8;
const FIXED_COST = 1;
const RELEASE_TIMEOUT = 45_000;

type Lifecycle = { show(): void; destroy(): void; loads(): number };

async function waitUntilLoaded(page: Page, loadsBefore: number): Promise<void> {
  await page.waitForFunction(
    (before) => (window as unknown as { __lifecycle: Lifecycle }).__lifecycle.loads() > before,
    loadsBefore,
    { timeout: 30_000 },
  );
  await page.locator('ngx-extended-pdf-viewer .page canvas').first().waitFor({ state: 'visible', timeout: 30_000 });
}

/** Collects garbage, then counts the `<ngx-extended-pdf-viewer>` elements still in the JS heap. */
async function viewerElementsInHeap(cdp: CDPSession): Promise<number> {
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  const objectGroup = 't71';
  const { result: prototype } = await cdp.send('Runtime.evaluate', { expression: 'HTMLElement.prototype', objectGroup });
  // queryObjects finds the objects with the prototype in their prototype chain, detached elements included.
  // They include prototypes like HTMLDivElement.prototype, whose `localName` getter throws: only count elements.
  const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: prototype.objectId!, objectGroup });
  const { result, exceptionDetails } = await cdp.send('Runtime.callFunctionOn', {
    objectId: objects.objectId!,
    functionDeclaration: `function () {
      return this.filter((object) => {
        try {
          return object.localName === 'ngx-extended-pdf-viewer';
        } catch {
          return false; // a prototype: "Illegal invocation"
        }
      }).length;
    }`,
    returnByValue: true,
  });
  await cdp.send('Runtime.releaseObjectGroup', { objectGroup });
  if (exceptionDetails || typeof result.value !== 'number') {
    throw new Error(`counting the viewer elements failed: ${exceptionDetails?.exception?.description ?? JSON.stringify(result)}`);
  }
  return result.value;
}

test('destroyed viewers are released from memory (#3320, #2329)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'counts heap objects through the Chrome DevTools protocol');
  test.setTimeout(180_000);
  const cdp = await page.context().newCDPSession(page);

  await page.goto('/e2e/lifecycle', { waitUntil: 'domcontentloaded' });
  await waitUntilLoaded(page, 0);

  for (let cycle = 1; cycle <= CYCLES; cycle++) {
    await page.evaluate(() => (window as unknown as { __lifecycle: Lifecycle }).__lifecycle.destroy());
    await expect(page.locator('ngx-extended-pdf-viewer')).toHaveCount(0);
    const loadsBefore = await page.evaluate(() => (window as unknown as { __lifecycle: Lifecycle }).__lifecycle.loads());
    await page.evaluate(() => (window as unknown as { __lifecycle: Lifecycle }).__lifecycle.show());
    await waitUntilLoaded(page, loadsBefore);
    await page.waitForTimeout(500); // let the viewer settle, the way a user reads before closing the dialog
  }

  const counts: number[] = [];
  await expect
    .poll(
      async () => {
        const count = await viewerElementsInHeap(cdp);
        counts.push(count);
        return count;
      },
      { timeout: RELEASE_TIMEOUT, intervals: [5_000] },
    )
    .toBeLessThanOrEqual(1 + FIXED_COST);

  const dom = await cdp.send('Memory.getDOMCounters');
  test.info().annotations.push({
    type: 'memory',
    description: `viewer elements in the heap while polling: ${counts.join(', ')}; DOM nodes ${dom.nodes}, JS listeners ${dom.jsEventListeners}`,
  });
});
