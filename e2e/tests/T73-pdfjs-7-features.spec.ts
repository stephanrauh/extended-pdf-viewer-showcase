import type { Page } from '@playwright/test';
import { test, expect, usingBleedingEdge } from '../fixtures';

// pdf.js 7.0 (the bleeding-edge bundle) only. The stable 6.5 bundle has none of these features.
test.skip(!usingBleedingEdge, 'tests features of pdf.js 7.0, which only the bleeding-edge bundle has');

/**
 * T73 — what pdf.js 7.0 brings, seen through ngx-extended-pdf-viewer.
 *
 * - The thumbnail view selects pages with a selection rectangle (mozilla/pdf.js PR 22743).
 *   pdf.js only turns it on with split and merge, so the tests set [enableSplitMerge].
 *   The rectangle's styles live in the library's views_manager.scss, a copy of
 *   pdf.js's views_manager.css: without them, it would be an invisible, unpositioned div.
 * - Shift+click and Shift+Space select a range of pages in the thumbnail view (mozilla/pdf.js
 *   PR 22773). The range starts at the current page or at the last thumbnail used, so the
 *   library's own click and arrow key handlers must not navigate first.
 * - The text layer is rebuilt: generated fonts carry the PDF's own glyph widths, the
 *   spans are laid out in page units, and the whole layer is zoomed with CSS `zoom`.
 *   The library's CSS for the 7.0 text layer must keep it exactly on the page, also in browsers
 *   that predate the standardized CSS zoom (Chrome 116 and 126 in the browser matrix).
 * - CMaps ship Brotli-compressed (`.bcmap.br`), and pdf.js decompresses them itself.
 */

const FLYER = '/assets/pdfs/ngx-extended-pdf-viewer-flyer.pdf';

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/e2e/viewer?${query}`);
  await expect.poll(() => page.evaluate(() => ((window as any).__ngxEvents ?? []).some((e: any) => e.name === 'pagesLoaded')), { timeout: 30_000 }).toBe(true);
}

test.describe('T73 — selecting pages with a rectangle in the thumbnail view', () => {
  const thumbnails = (page: Page) => page.locator('#thumbnailsView .thumbnail');

  async function openThumbnails(page: Page, splitMerge = true): Promise<void> {
    await open(page, `src=${FLYER}&sidebarVisible=true&enablePageReordering=true&enableSplitMerge=${splitMerge}`);
    await thumbnails(page).nth(2).waitFor();
  }

  /** the page numbers whose checkboxes are checked */
  const selectedPages = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('#thumbnailsView .thumbnail')].flatMap((thumbnail, i) =>
        (thumbnail.querySelector('input[type=checkbox]') as HTMLInputElement | null)?.checked ? [i + 1] : [],
      ),
    );

  async function check(page: Page, pageNumber: number): Promise<void> {
    await thumbnails(page)
      .nth(pageNumber - 1)
      .locator('input[type=checkbox]')
      .check();
  }

  /**
   * Presses the mouse in the empty margin left of the first thumbnail and drags to the middle of
   * the second one, so the rectangle intersects pages 1 and 2. Returns before releasing the button.
   */
  async function dragOverFirstTwoPages(page: Page): Promise<void> {
    const view = (await page.locator('#thumbnailsView').boundingBox())!;
    const first = (await thumbnails(page).nth(0).boundingBox())!;
    const second = (await thumbnails(page).nth(1).boundingBox())!;
    const x = view.x + 3;
    const y = first.y + 5;
    // the rectangle starts only on the empty area of the view, not on a thumbnail
    expect(await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.id, [x, y])).toBe('thumbnailsView');
    await page.mouse.move(x, y);
    await page.mouse.down();
    // more than the 5 pixels pdf.js needs to tell a drag from a click
    await page.mouse.move(x + 30, y + 20, { steps: 3 });
    await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2, { steps: 8 });
  }

  /** pdf.js toggles with Cmd on a Mac (Shift does, too), and with Ctrl elsewhere */
  const toggleKey = async (page: Page) => ((await page.evaluate(() => navigator.platform.includes('Mac'))) ? 'Meta' : 'Control');

  test('dragging over the thumbnails selects the pages the rectangle touches', async ({ page }) => {
    await openThumbnails(page);
    await dragOverFirstTwoPages(page);

    const rectangle = page.locator('#thumbnailsView > .selectionRectangle');
    await expect(rectangle).toHaveCount(1);
    // the library's copy of the styles: positioned in the view and tinted, not an empty div in the flow
    // pdf.js sizes the rectangle in the next animation frame
    await expect
      .poll(() => rectangle.evaluate((element) => Math.min(element.getBoundingClientRect().width, element.getBoundingClientRect().height)))
      .toBeGreaterThan(10);
    const style = await rectangle.evaluate((element) => {
      const { position, outlineStyle, backgroundColor } = getComputedStyle(element);
      return { position, outlineStyle, backgroundColor };
    });
    expect(style.position).toBe('absolute');
    expect(style.outlineStyle).toBe('solid');
    expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    await expect.poll(() => selectedPages(page)).toEqual([1, 2]);

    await page.mouse.up();
    await expect(rectangle).toHaveCount(0);
    expect(await selectedPages(page)).toEqual([1, 2]);
  });

  test('Escape restores the selection the drag started with', async ({ page }) => {
    await openThumbnails(page);
    await check(page, 3);
    await dragOverFirstTwoPages(page);
    await expect.poll(() => selectedPages(page)).toEqual([1, 2]);

    await page.keyboard.press('Escape');
    await expect(page.locator('#thumbnailsView > .selectionRectangle')).toHaveCount(0);
    await page.mouse.up();
    expect(await selectedPages(page)).toEqual([3]);
  });

  test('with Shift, the rectangle adds to the selection', async ({ page }) => {
    await openThumbnails(page);
    await check(page, 3);
    await page.keyboard.down('Shift');
    await dragOverFirstTwoPages(page);
    await page.mouse.up();
    await page.keyboard.up('Shift');

    expect(await selectedPages(page)).toEqual([1, 2, 3]);
  });

  test('with Ctrl (Cmd on a Mac), the rectangle toggles the pages it touches', async ({ page }) => {
    await openThumbnails(page);
    await check(page, 1);
    const key = await toggleKey(page);
    await page.keyboard.down(key);
    await dragOverFirstTwoPages(page);
    await page.mouse.up();
    await page.keyboard.up(key);

    expect(await selectedPages(page)).toEqual([2]);
  });

  // pdf.js focuses the thumbnail view when the drag starts, so the keyboard shortcuts act on the
  // selection. That needs tabindex="-1" on #thumbnailsView: without it, Delete went nowhere.
  test('after selecting with the rectangle, Delete deletes the selected pages', async ({ page }) => {
    await openThumbnails(page);
    await dragOverFirstTwoPages(page);
    await page.mouse.up();
    expect(await selectedPages(page)).toEqual([1, 2]);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('thumbnailsView');

    await page.keyboard.press('Delete');
    await expect(page.locator('#viewsManagerStatusUndo')).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as any).__ngxApp.pdfViewer.pagesCount)).toBe(8);
  });

  test('without [enableSplitMerge], dragging over the thumbnails draws no rectangle', async ({ page }) => {
    await openThumbnails(page, false);
    const view = (await page.locator('#thumbnailsView').boundingBox())!;
    const first = (await thumbnails(page).nth(0).boundingBox())!;
    await page.mouse.move(view.x + 3, first.y + 5);
    await page.mouse.down();
    await page.mouse.move(view.x + 60, first.y + 200, { steps: 8 });

    await expect(page.locator('.selectionRectangle')).toHaveCount(0);
    await page.mouse.up();
  });
});

test.describe('T73 — selecting a range of pages with Shift in the thumbnail view', () => {
  const thumbnail = (page: Page, pageNumber: number) => page.locator('#thumbnailsView .thumbnail').nth(pageNumber - 1);
  const image = (page: Page, pageNumber: number) => thumbnail(page, pageNumber).locator('.thumbnailImageContainer');
  const checkbox = (page: Page, pageNumber: number) => thumbnail(page, pageNumber).locator('input[type=checkbox]');
  const currentPage = (page: Page) => page.evaluate(() => (window as any).__ngxApp.page as number);

  const selectedPages = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('#thumbnailsView .thumbnail')].flatMap((element, i) =>
        (element.querySelector('input[type=checkbox]') as HTMLInputElement | null)?.checked ? [i + 1] : [],
      ),
    );

  async function openThumbnails(page: Page, splitMerge = true): Promise<void> {
    await open(page, `src=${FLYER}&sidebarVisible=true&enablePageReordering=true&enableSplitMerge=${splitMerge}`);
    await thumbnail(page, 5).waitFor();
  }

  test('Shift+click on a thumbnail selects from the current page, and does not navigate', async ({ page }) => {
    await openThumbnails(page);
    await image(page, 4).click({ modifiers: ['Shift'] });

    await expect.poll(() => selectedPages(page)).toEqual([1, 2, 3, 4]);
    expect(await currentPage(page)).toBe(1);
  });

  test('a click navigates, and the next Shift+click starts there', async ({ page }) => {
    await openThumbnails(page);
    await image(page, 2).click();
    await expect.poll(() => currentPage(page)).toBe(2);
    expect(await selectedPages(page)).toEqual([]);

    await image(page, 4).click({ modifiers: ['Shift'] });
    await expect.poll(() => selectedPages(page)).toEqual([2, 3, 4]);
  });

  test('Shift+click on a checkbox selects from the last checkbox, and Shift+click on a selected page deselects', async ({ page }) => {
    await openThumbnails(page);
    await checkbox(page, 2).click();
    await checkbox(page, 5).click({ modifiers: ['Shift'] });
    await expect.poll(() => selectedPages(page)).toEqual([2, 3, 4, 5]);

    await checkbox(page, 4).click({ modifiers: ['Shift'] });
    await expect.poll(() => selectedPages(page)).toEqual([2, 3]);
  });

  test('Shift+arrow keys and Shift+Space select a range with the keyboard', async ({ page }) => {
    await openThumbnails(page);
    await image(page, 1).focus();
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
    // how far ArrowDown goes depends on the number of columns
    const focused = await page.evaluate(() => Number(document.activeElement!.getAttribute('page-number')));
    expect(focused).toBeGreaterThan(2);
    expect(await currentPage(page)).toBe(1);
    await page.keyboard.press('Shift+Space');

    await expect.poll(() => selectedPages(page)).toEqual(Array.from({ length: focused }, (_, i) => i + 1));
  });

  test('without [enableSplitMerge], Shift+click navigates like a click', async ({ page }) => {
    await openThumbnails(page, false);
    await image(page, 3).click({ modifiers: ['Shift'] });
    await expect.poll(() => currentPage(page)).toBe(3);
  });
});

test.describe('T73 — the rebuilt text layer', () => {
  /*
   * Where the text is, measured without getBoundingClientRect() on the zoomed text layer: Chrome
   * before 128 and Safari before 26.4 leave CSS zoom out of it (crbug.com/967097, WebKit bug
   * 300474), although they draw the layer in the right place. The canvas isn't zoomed, and the
   * PDF says where every text item lies on it; the browser's hit test and the highlight's position
   * (a percentage of the page) are what the user sees.
   */
  type TextItemOnScreen = { text: string; x: number; y: number };

  /** points inside the first visible text items of page 1, in client coordinates */
  const textItemsOnScreen = (page: Page): Promise<TextItemOnScreen[]> =>
    page.evaluate(async () => {
      const pageView = (window as any).__ngxApp.pdfViewer.getPageView(0);
      const [, , width, height] = pageView.pdfPage.view as number[];
      const canvas = pageView.div.querySelector('.canvasWrapper').getBoundingClientRect();
      // the part of the page the viewer shows: at 200%, most of the page is scrolled out of view
      const viewer = document.getElementById('viewerContainer')!.getBoundingClientRect();
      const visible = {
        left: Math.max(viewer.left, 0),
        top: Math.max(viewer.top, 0),
        right: Math.min(viewer.right, innerWidth),
        bottom: Math.min(viewer.bottom, innerHeight),
      };
      const { items } = await pageView.pdfPage.getTextContent();
      return items
        .filter((item: any) => item.str?.trim().length >= 6 && item.width > 20)
        .map((item: any) => ({
          text: item.str.trim() as string,
          x: canvas.left + ((item.transform[4] + item.width * 0.25) / width) * canvas.width,
          y: canvas.top + (1 - (item.transform[5] + item.height * 0.4) / height) * canvas.height,
        }))
        .filter(({ x, y }: TextItemOnScreen) => x > visible.left && y > visible.top && x < visible.right && y < visible.bottom)
        .slice(0, 8);
    });

  for (const zoom of [50, 125, 200]) {
    test(`at ${zoom}%, the text layer is zoomed as a whole and lies on the text of the page`, async ({ page }) => {
      await open(page, `src=${FLYER}&zoom=${zoom}`);
      const layer = page.locator('.page[data-page-number="1"] .textLayer');
      await layer.locator('span[style*="font-family"]').first().waitFor({ state: 'attached' });

      const state = await layer.evaluate((textLayer) => {
        const textSpans = [...textLayer.querySelectorAll<HTMLElement>('span')].filter((span) => span.style.fontFamily);
        return {
          fontsClass: textLayer.classList.contains('textLayerFonts'),
          zoom: Number(getComputedStyle(textLayer).zoom),
          scale: (window as any).__ngxApp.pdfViewer.currentScale as number,
          lineBreakElements: textLayer.querySelectorAll('br').length,
          fontFamilies: [...new Set(textSpans.map((span) => span.style.fontFamily))],
          inlineFontSizes: textSpans.every((span) => span.style.fontSize.endsWith('px')),
        };
      });

      expect(Math.round(state.scale * 100)).toBe(zoom);
      // the generated fonts are in use: every text span names one of them
      expect(state.fontsClass).toBe(true);
      expect(state.fontFamilies.length).toBeGreaterThan(0);
      for (const family of state.fontFamilies) {
        expect(family).toMatch(/^"?g_d\d+_tf\d+"?$/);
      }
      expect(state.inlineFontSizes).toBe(true);
      // one CSS zoom for the whole layer: the page scale in CSS pixels (96 per inch) per PDF unit (72 per inch)
      expect(state.zoom).toBeCloseTo((state.scale * 96) / 72, 3);
      // line breaks are characters now, not <br> elements
      expect(state.lineBreakElements).toBe(0);

      // Where the page shows a text, the text layer has the same text: that's what selecting with the
      // mouse needs. A layer of the wrong size or position puts other text, or none, under the pointer.
      const items = await textItemsOnScreen(page);
      expect(items.length).toBeGreaterThanOrEqual(3);
      const underThePointer = await page.evaluate(
        (points) =>
          points.map(({ x, y }) => {
            const span = document
              .elementsFromPoint(x, y)
              .find((element) => element.matches('.page[data-page-number="1"] .textLayer span') && !element.querySelector('span'));
            return (span?.textContent ?? '').replace(/\s+/g, ' ');
          }),
        items,
      );
      items.forEach(({ text }, i) => {
        const found = underThePointer[i];
        // no text under the pointer is a miss, not a match: "".includes() would accept it
        const matches = found.trim().length > 0 && (found.includes(text.slice(0, 6)) || text.includes(found.trim().slice(0, 6)));
        expect(matches, `"${text}" lies under "${found}"`).toBe(true);
      });
    });
  }

  for (const zoom of [50, 125, 200]) {
    test(`at ${zoom}%, dragging over a phrase in highlight mode highlights that phrase`, async ({ page }) => {
      await open(page, `src=${FLYER}&zoom=${zoom}`);
      await page.locator('.page[data-page-number="1"] .textLayer span[style*="font-family"]').first().waitFor({ state: 'attached' });
      await page.locator('#primaryEditorHighlight').click();
      await page.locator('.page[data-page-number="1"] .annotationEditorLayer').waitFor({ state: 'attached' });
      // a gesture in the same instant as the tool click gets lost (see poms/editor-gestures.ts)
      await page.waitForTimeout(150);

      // where the phrase lies, as fractions of the page, and the canvas it lies on
      const target = await page.evaluate(async () => {
        const pageView = (window as any).__ngxApp.pdfViewer.getPageView(0);
        const [, , width, height] = pageView.pdfPage.view as number[];
        const { items } = await pageView.pdfPage.getTextContent();
        const item = items.find((i: any) => i.str?.includes('Community and Ecosystem'));
        const canvas = pageView.div.querySelector('.canvasWrapper').getBoundingClientRect();
        return {
          canvas: { x: canvas.left, y: canvas.top, width: canvas.width, height: canvas.height },
          left: item.transform[4] / width,
          right: (item.transform[4] + item.width) / width,
          middle: 1 - (item.transform[5] + item.height * 0.35) / height,
        };
      });
      const { canvas } = target;
      const y = canvas.y + target.middle * canvas.height;
      await page.mouse.move(canvas.x + (target.left + 0.003) * canvas.width, y);
      await page.mouse.down();
      await page.mouse.move(canvas.x + (target.right - 0.003) * canvas.width, y, { steps: 10 });
      await page.mouse.up();

      const highlight = page.locator('.page[data-page-number="1"] .highlightEditor');
      await expect(highlight).toHaveCount(1);
      // pdf.js sizes the highlight after the mouse button is released
      const offBy = () =>
        highlight.evaluate((editor: HTMLElement, expected) => {
          const share = (value: string) => parseFloat(value) / 100;
          const { left, top, width, height } = editor.style;
          const box = { left: share(left), right: share(left) + share(width), middle: share(top) + share(height) / 2 };
          return Math.max(Math.abs(box.left - expected.left), Math.abs(box.right - expected.right), Math.abs(box.middle - expected.middle));
        }, target);
      // within half a percent of the page: pdf.js builds the highlight from the selection's boxes
      await expect.poll(offBy).toBeLessThan(0.005);
    });
  }

  test('the generated fonts are loaded, and the text is still extracted as plain text', async ({ page }) => {
    await open(page, `src=${FLYER}`);
    await page.locator('.page[data-page-number="1"] .textLayer.textLayerFonts').waitFor({ state: 'attached' });
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((font) => /^"?g_d\d+_tf\d+"?$/.test(font.family)).map((font) => font.status);
    });
    expect(fonts.length).toBeGreaterThan(0);
    expect(new Set(fonts)).toEqual(new Set(['loaded']));

    // pdf.js 7.0 returns marked-content items by default; getPageAsText() leaves them out
    const text = await page.evaluate(() => (window as any).__ngxService.getPageAsText(1) as Promise<string>);
    expect(text).toContain('Community and Ecosys');
    expect(text).toContain('ngx-extended-pdf-viewer');
  });
});

test('T73 — Brotli-compressed CMaps: a PDF with a font it does not embed shows its Japanese text', async ({ page }) => {
  const cmaps: { file: string; status: number }[] = [];
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.includes('/cmaps/')) {
      cmaps.push({ file: pathname.split('/').pop()!, status: response.status() });
    }
  });
  await open(page, 'src=/assets/pdfs/noembed-sjis.pdf');
  await page.locator('.textLayer.textLayerFonts').first().waitFor({ state: 'attached' });

  const text = await page.evaluate(() => (window as any).__ngxService.getPageAsText(1) as Promise<string>);
  expect(text).toContain('あいうえお');
  expect(cmaps.length).toBeGreaterThan(0);
  for (const { file, status } of cmaps) {
    expect(file).toMatch(/\.bcmap\.br$/);
    expect(status).toBe(200);
  }
});
