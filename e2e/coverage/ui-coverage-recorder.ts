import type { Page, TestInfo } from '@playwright/test';

/**
 * UI coverage recorder. Opt-in: `E2E_UI_COVERAGE=1` (see `npm run test:e2e:ui-coverage`).
 *
 * Logs every interaction a test has with an element of <ngx-extended-pdf-viewer>
 * (pointer, click, typing, select) and attaches the list to the test result as
 * `ui-coverage.json`. The reporter (ui-coverage-reporter.ts) pairs it with the
 * test's assertions; render.mjs draws the result on the exploded viewer.
 *
 * Interactions are recorded in the page, in capture phase, so it doesn't matter
 * whether a test clicks via a POM, getByRole, a raw selector or the keyboard.
 */
export const UI_COVERAGE_ENABLED = !!process.env.E2E_UI_COVERAGE;

export interface UiInteraction {
  /** Worker clock (Date.now()), comparable with the reporter's step start times. */
  t: number;
  /** Element key: the element id, or a `zone:` key for the document and sidebar lists. */
  key: string;
  kind: 'pointer' | 'click' | 'input' | 'key';
  /** False for element.click() / dispatchEvent - not a real user gesture. */
  trusted: boolean;
}

export async function recordUiCoverage(page: Page, testInfo: TestInfo, use: () => Promise<void>): Promise<void> {
  const interactions: UiInteraction[] = [];
  await page.context().exposeBinding('__ngxUiCoverage', (_source, key: string, kind: UiInteraction['kind'], trusted: boolean) => {
    interactions.push({ t: Date.now(), key, kind, trusted });
  });
  await page.context().addInitScript(() => {
    const report = (window as unknown as { __ngxUiCoverage?: (k: string, kind: string, trusted: boolean) => void }).__ngxUiCoverage;
    // Ids pdf.js generates per document or per annotation - not part of the viewer's UI.
    const generated = /^(pdfjs_internal_id_|page\d|thumbnailContainer|pdfjs_internal_editor_)/;
    const keyOf = (target: EventTarget | null): string | null => {
      if (!(target instanceof Element)) return null;
      const viewer = target.closest('ngx-extended-pdf-viewer');
      if (!viewer) return null;
      if (target.closest('.annotationEditorLayer')) return 'zone:annotationEditorLayer';
      if (target.closest('.annotationLayer')) return 'zone:annotationLayer';
      if (target.closest('.textLayer')) return 'zone:textLayer';
      if (target.closest('.page')) return 'zone:page';
      if (target.closest('.thumbnail, .thumbnailImageContainer')) return 'zone:thumbnail';
      if (target.closest('#outlinesView .treeItem, #outlineView .treeItem')) return 'zone:outlineItem';
      if (target.closest('#attachmentsView .treeItem')) return 'zone:attachmentItem';
      if (target.closest('#layersView .treeItem')) return 'zone:layerItem';
      let el: Element | null = target;
      while (el && el !== viewer) {
        if (el.id && !generated.test(el.id)) return el.id;
        el = el.parentElement;
      }
      return null;
    };
    let last = { key: '', time: 0 };
    const on = (type: string, kind: string) =>
      window.addEventListener(
        type,
        (e) => {
          if (!report) return;
          if (kind === 'key') {
            const k = (e as KeyboardEvent).key;
            // Typing into a field is an `input`; record only keys that act (Enter, Escape, arrows, shortcuts).
            if (k.length === 1 && !(e as KeyboardEvent).ctrlKey && !(e as KeyboardEvent).metaKey) return;
          }
          const key = keyOf(e.target);
          if (!key) return;
          // One gesture fires pointerdown, click, input... - log it once.
          const now = performance.now();
          if (key === last.key && now - last.time < 400) return;
          last = { key, time: now };
          report(key, kind, e.isTrusted);
        },
        { capture: true },
      );
    on('pointerdown', 'pointer');
    on('click', 'click');
    on('input', 'input');
    on('change', 'input');
    on('keydown', 'key');
  });

  await use();

  await testInfo.attach('ui-coverage.json', {
    body: JSON.stringify(interactions),
    contentType: 'application/json',
  });
}
