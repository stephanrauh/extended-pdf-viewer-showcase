import type { Page } from '@playwright/test';
import { test, expect, usingBleedingEdge } from '../fixtures';
import { PdfViewerPage } from '../poms/pdf-viewer.page';

// The generated text-layer fonts (newTextLayerMode, pdf.js PR 22549) exist only
// in the bleeding-edge bundle; the stable one has no font cache to test.
test.skip(!usingBleedingEdge, 'needs the text-layer fonts of the bleeding-edge bundle');

/**
 * T69 — the text-layer font cache survives garbage collection.
 *
 * With `newTextLayerMode` 1 (the default since pdf.js PR 22549), every text layer
 * loads generated fonts (`g_d<doc>_tf<n>`) into `document.fonts`. Text layers of
 * the same document share them through a static cache with a reference count;
 * cancelling the last layer that uses a font removes it again.
 *
 * Upstream keyed that cache (a WeakMap) by `document.fonts`. WebKit doesn't keep
 * the JS wrapper of a FontFaceSet alive when no script holds it: after a GC, the
 * next `document.fonts` is a new object, the WeakMap entry is gone, and
 * `TextLayer.cancel()` threw `undefined is not an object (evaluating
 * 'fontCache.delete')` (mozilla/pdf.js issue 22572; first seen as T65 failing on
 * WebKit). The fork keys the cache by the document instead.
 *
 * The test drives `pdfjsLib.TextLayer` directly, on a second copy of the PDF, so
 * its fonts (`g_d1_…`) are not shared with the viewer's own text layers and the
 * reference count is exactly the two layers created here. It never keeps a
 * reference to `document.fonts` between steps: holding the wrapper would keep it
 * alive and hide the bug.
 *
 * Only WebKit can fail the old code; Chromium and Firefox keep the wrapper. The
 * test runs everywhere anyway, as a check of the reference counting.
 */

const PDF = '/assets/pdfs/Portugues-para-principiantes.pdf';
const PAGE = 9;

/**
 * Allocates garbage in separate tasks until the engine has collected the
 * FontFaceSet wrapper, or gives up after `maxRounds`. A WeakMap sentinel tells
 * whether `document.fonts` is still the wrapper of before; being weak, it
 * doesn't keep that wrapper alive. Returns true when the wrapper was replaced.
 */
async function collectFontSetWrapper(page: Page, maxRounds = 60): Promise<boolean> {
  await page.evaluate(() => {
    const w = window as unknown as { __t69Sentinel: WeakMap<object, true> };
    w.__t69Sentinel = new WeakMap();
    w.__t69Sentinel.set(document.fonts, true);
  });
  for (let i = 0; i < maxRounds; i++) {
    const replaced = await page.evaluate(() => {
      let junk: unknown[] | null = [];
      for (let j = 0; j < 200_000; j++) junk.push({ j, s: `x${j}` });
      junk = null;
      const w = window as unknown as { __t69Sentinel: WeakMap<object, true> };
      return !w.__t69Sentinel.has(document.fonts);
    });
    if (replaced) return true;
  }
  return false;
}

/** For each font name: how many FontFaces of that family `document.fonts` holds, and whether one is loaded. */
async function fontFaces(page: Page, names: string[]): Promise<Record<string, { count: number; loaded: boolean }>> {
  return await page.evaluate((names) => {
    const unquote = (family: string) => family.replace(/^["']|["']$/g, '');
    const result: Record<string, { count: number; loaded: boolean }> = {};
    for (const name of names) result[name] = { count: 0, loaded: false };
    for (const face of document.fonts) {
      const entry = result[unquote(face.family)];
      if (entry) {
        entry.count++;
        entry.loaded ||= face.status === 'loaded';
      }
    }
    return result;
  }, names);
}

/** Calls `cancel()` on the named layers; returns the exception text per layer, or null. */
async function cancel(page: Page, ...layers: Array<'a' | 'b'>): Promise<Record<string, string | null>> {
  return await page.evaluate((layers) => {
    const t = (window as unknown as { __t69: Record<string, { cancel(): void }> }).__t69;
    const result: Record<string, string | null> = {};
    for (const name of layers) {
      try {
        t[name].cancel();
        result[name] = null;
      } catch (e) {
        result[name] = String(e);
      }
    }
    return result;
  }, layers);
}

test('two text layers share a font; after a GC, cancelling them releases it without throwing', async ({ page, browserName }) => {
  const viewer = new PdfViewerPage(page);
  await viewer.goto('/e2e/viewer');
  await viewer.waitForFirstPageRender();
  await page.waitForFunction(() => typeof (globalThis as { pdfjsLib?: { TextLayer?: unknown } }).pdfjsLib?.TextLayer === 'function');

  // Two text layers built from the same text content: they use the same
  // generated fonts. (Every text-content request gets fonts with new names, so
  // two separate requests, even for the same page, would share nothing.)
  const names = await page.evaluate(
    async ({ src, pageNumber }) => {
      const lib = (globalThis as unknown as { pdfjsLib: any }).pdfjsLib;
      const doc = await lib.getDocument({ url: src }).promise;
      const pdfPage = await doc.getPage(pageNumber);
      const viewport = pdfPage.getViewport({ scale: 1 });
      const textContent = await pdfPage.getTextContent({
        includeMarkedContent: true,
        disableNormalization: true,
        includeTextLayerFonts: true,
      });
      const render = async () => {
        const container = document.createElement('div');
        container.className = 'textLayer';
        container.style.visibility = 'hidden';
        document.body.append(container);
        const layer = new lib.TextLayer({ textContentSource: textContent, container, viewport });
        await layer.render();
        // the first family of each span is its generated font, e.g. `"g_d1_tf12", sans-serif`
        const families = new Set<string>();
        for (const span of container.querySelectorAll('span')) {
          const first = span.style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
          if (/^g_d\d+_tf\d+$/.test(first)) families.add(first);
        }
        return { layer, families: [...families].sort() };
      };
      const a = await render();
      const b = await render();
      (window as unknown as Record<string, unknown>).__t69 = { a: a.layer, b: b.layer, doc };
      return { a: a.families, b: b.families };
    },
    { src: PDF, pageNumber: PAGE },
  );

  expect(names.a.length, 'the text layer uses no generated fonts - is newTextLayerMode off?').toBeGreaterThan(0);
  expect(names.b, 'both layers should use the same generated fonts').toEqual(names.a);
  expect(names.a.every((name) => !name.startsWith('g_d0_')), 'fonts must not be shared with the viewer (document 0)').toBe(true);
  const fonts = names.a;

  // Each generated font is in document.fonts once, shared by both layers.
  for (const [name, face] of Object.entries(await fontFaces(page, fonts))) {
    expect(face, `font ${name} after rendering both layers`).toEqual({ count: 1, loaded: true });
  }

  const replaced = await collectFontSetWrapper(page);
  // eslint-disable-next-line no-console
  console.log(`[T69] ${browserName}: FontFaceSet wrapper replaced by GC: ${replaced}`);
  if (browserName === 'webkit') {
    // Without this precondition the test would pass without exercising the bug.
    expect(replaced, 'WebKit kept the FontFaceSet wrapper - the GC never ran, the test proves nothing').toBe(true);
  }

  // Cancelling the first layer: no exception, and the second layer keeps its fonts.
  expect(await cancel(page, 'a')).toEqual({ a: null });
  for (const [name, face] of Object.entries(await fontFaces(page, fonts))) {
    expect(face, `font ${name} after cancelling the first layer`).toEqual({ count: 1, loaded: true });
  }

  await collectFontSetWrapper(page);

  // Cancelling the second layer releases the fonts.
  expect(await cancel(page, 'b')).toEqual({ b: null });
  for (const [name, face] of Object.entries(await fontFaces(page, fonts))) {
    expect(face.count, `font ${name} should be removed with its last text layer`).toBe(0);
  }

  // Cancelling again is harmless and doesn't touch other fonts.
  expect(await cancel(page, 'a', 'b')).toEqual({ a: null, b: null });
  for (const [name, face] of Object.entries(await fontFaces(page, fonts))) {
    expect(face.count, `font ${name} after cancelling twice`).toBe(0);
  }

  // pdf.js removed `PDFDocumentProxy.destroy()` (43ce1bb49); the loading task owns the document.
  await page.evaluate(() =>
    (window as unknown as { __t69: { doc: { loadingTask: { destroy(): Promise<void> } } } }).__t69.doc.loadingTask.destroy(),
  );
});
