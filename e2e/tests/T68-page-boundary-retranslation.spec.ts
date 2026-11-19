import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { PdfViewerPage } from '../poms/pdf-viewer.page';

/**
 * T68 — #3316: crossing a page boundary enables or disables the paging buttons (first, previous,
 * next, last). That used to re-translate the entire viewer UI, which made scrolling stutter. Only
 * the paging buttons themselves may change; the labels of the rest of the UI stay untouched.
 */

const DOC = '/assets/pdfs/dummy-manual.pdf';

/** Starts counting the localized UI elements whose text, title or aria-label is rewritten. */
async function watchTranslations(page: Page): Promise<void> {
  await page.evaluate(() => {
    const host = document.querySelector('ngx-extended-pdf-viewer')!;
    const touched = new Set<string>();
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        const node = record.target;
        const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
        // the pages and the thumbnails render themselves; this is about the UI around them
        if (!element || element.closest('.page, .textLayer, .canvasWrapper, #thumbnailsView, #viewsManager .thumbnail')) {
          continue;
        }
        const localized = element.closest('[data-l10n-id]');
        if (localized) {
          touched.add(localized.id || localized.getAttribute('data-l10n-id')!);
        }
      }
    });
    observer.observe(host, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['title', 'aria-label', 'placeholder'],
    });
    (window as unknown as Record<string, unknown>).__retranslated = touched;
  });
}

async function retranslated(page: Page): Promise<string[]> {
  return page.evaluate(() => [...((window as unknown as Record<string, Set<string>>).__retranslated ?? [])]);
}

async function currentPage(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as Record<string, { page: number }>).__ngxApp.page);
}

test('#3316 scrolling across a page boundary does not re-translate the viewer UI', async ({ page }) => {
  const viewer = new PdfViewerPage(page);
  await viewer.goto(`/e2e/viewer?src=${DOC}`);
  await viewer.waitForFirstPageRender();
  await page.waitForTimeout(1000);
  expect(await currentPage(page)).toBe(1);

  await watchTranslations(page);
  const container = page.locator('#viewerContainer');
  const box = (await container.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // wheel down until page 2 is the current page: the first and previous buttons get enabled
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, 200);
        return currentPage(page);
      },
      { intervals: [100], timeout: 15_000 },
    )
    .toBeGreaterThanOrEqual(2);
  // the menu copies still follow the state of the buttons (while scrolling, zone.js re-renders
  // anyway; the editor test of T39 is the one that catches a stale menu)
  await expect(page.locator('#secondaryPreviousPage')).toBeEnabled();
  // ... and back to page 1, which disables them again
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, -200);
        return currentPage(page);
      },
      { intervals: [100], timeout: 15_000 },
    )
    .toBe(1);
  await expect(page.locator('#secondaryPreviousPage')).toBeDisabled();
  // the re-translation ran in a setTimeout after the page change
  await page.waitForTimeout(500);

  const touched = await retranslated(page);
  // before #3316: ~160 elements (sidebar, views manager, zoom menu, ...)
  expect(touched.length, `re-translated: ${touched.join(', ')}`).toBeLessThan(10);
});
