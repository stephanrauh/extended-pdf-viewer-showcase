// Captures the "exploded" viewer for the UI coverage map: one screenshot per
// part of the viewer (toolbar, secondary menu, sidebar, find bar, editor tool
// panels, dialogs), plus the box of every element with an id in it.
//
// The responsive toolbar hides most buttons at any given width, so the script
// sets every `show*` input - first to 'always-visible' (every button in the
// toolbar), then to 'always-in-secondary-menu' (every button in the menu). It
// uses the e2e harness route /e2e/viewer, which only exists in development
// builds, so it needs `ng serve`.
//
//   node e2e/coverage/capture-anatomy.mjs [baseUrl]     (default http://localhost:4300)
//
// Output: e2e/coverage/out/anatomy.json + e2e/coverage/out/anatomy/*.png
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.argv[2] ?? 'http://localhost:4300';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(path.join(OUT, 'anatomy'), { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1920, height: 2000 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  localStorage.setItem('ngx-extended-pdf-viewer.simple.minifiedJSLibraries', 'false');
  localStorage.setItem('showcase.viewer', 'bleeding-edge');
});
const page = await context.newPage();
const panels = [];
const placed = new Set();

async function open(route) {
  await page.goto(BASE + route);
  await page.waitForSelector('.page canvas', { timeout: 60_000 });
  await page.waitForTimeout(800);
}

/**
 * Screenshots the union of the boxes of `selectors` (plus `pad`) and records
 * every visible element with an id inside it.
 */
async function panel(id, title, selectors, { trigger, pad = 6, note, maxH } = {}) {
  const data = await page.evaluate(
    ({ selectors, pad, maxH }) => {
      const roots = selectors.map((s) => document.querySelector(s)).filter((e) => e && e.getBoundingClientRect().width > 0);
      if (!roots.length) return null;
      const rs = roots.map((e) => e.getBoundingClientRect());
      const x = Math.max(0, Math.min(...rs.map((r) => r.left)) - pad);
      const y = Math.max(0, Math.min(...rs.map((r) => r.top)) - pad);
      const w = Math.max(...rs.map((r) => r.right)) + pad - x;
      const h = Math.min(Math.max(...rs.map((r) => r.bottom)) + pad - y, maxH ?? Infinity);
      const generated = /^(pdfjs_internal_id_|page\d|thumbnailContainer|pdfjs_internal_editor_)/;
      const interactive = 'button, input, select, textarea, a[href], [role=button], [role=menuitem], [role=tab], [role=checkbox], [role=radio], [tabindex]:not([tabindex="-1"])';
      const visible = (e) => {
        const r = e.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        const cs = getComputedStyle(e);
        return cs.visibility !== 'hidden' && cs.opacity !== '0';
      };
      const els = [];
      for (const root of roots) {
        for (const e of [root, ...root.querySelectorAll('[id]')]) {
          if (!e.id || generated.test(e.id)) continue;
          // Styled checkboxes hide the <input> and show its <label>, which forwards the click.
          const shown = visible(e) ? e : e.labels?.[0] && visible(e.labels[0]) ? e.labels[0] : null;
          if (!shown) continue;
          const r = shown.getBoundingClientRect();
          if (r.right < x || r.bottom < y || r.left > x + w || r.top > y + h) continue;
          const label =
            e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('placeholder') ||
            (e.labels && e.labels[0]?.textContent) || e.textContent || '';
          els.push({
            key: e.id,
            label: label.replace(/\s+/g, ' ').trim().slice(0, 60),
            interactive: e.matches(interactive),
            x: Math.round(r.left - x), y: Math.round(r.top - y), w: Math.round(r.width), h: Math.round(r.height),
          });
        }
      }
      return { clip: { x, y, width: w, height: h }, els };
    },
    { selectors, pad, maxH },
  );
  if (!data) {
    console.log(`  ✗ ${id}: nothing visible for ${selectors.join(', ')}`);
    return null;
  }
  // An element shown in two panels gets its dots in the first one only.
  const els = data.els.filter((e) => !placed.has(e.key));
  els.forEach((e) => placed.add(e.key));
  const file = `anatomy/${id}.png`;
  await page.screenshot({ path: path.join(OUT, file), clip: data.clip });
  const p = { id, title, img: file, w: Math.round(data.clip.width), h: Math.round(data.clip.height), trigger, note, elements: els };
  panels.push(p);
  console.log(`  ✓ ${id}: ${els.length} elements (${els.filter((e) => e.interactive).length} interactive)`);
  return p;
}

/** Adds a pseudo element (a zone the recorder reports as `zone:...`) to the last panel. */
async function zone(p, key, label, selector) {
  if (!p) return;
  const box = await page.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }, selector);
  if (!box) return console.log(`    ✗ zone ${key}: ${selector} not found`);
  const panelBox = await page.evaluate((sels) => {
    const rs = sels.map((s) => document.querySelector(s)?.getBoundingClientRect()).filter(Boolean);
    return { x: Math.min(...rs.map((r) => r.left)), y: Math.min(...rs.map((r) => r.top)) };
  }, p.selectors);
  // The zone replaces a plain element with the same id (e.g. #viewer).
  p.elements = p.elements.filter((e) => e.key !== key);
  p.elements.push({
    key, label, interactive: true, zone: true,
    x: Math.round(box.x - panelBox.x + p.pad), y: Math.round(box.y - panelBox.y + p.pad), w: Math.round(box.w), h: Math.round(box.h),
  });
  placed.add(key);
}

async function panelWithZones(id, title, selectors, opts, zones) {
  const p = await panel(id, title, selectors, opts);
  if (!p) return;
  p.selectors = selectors;
  p.pad = opts?.pad ?? 6;
  for (const [key, label, sel] of zones) await zone(p, key, label, sel);
  delete p.selectors;
  delete p.pad;
}

async function click(selector) {
  await page.locator(selector).first().click();
  await page.waitForTimeout(500);
}

async function clickIfVisible(selector) {
  const l = page.locator(selector).first();
  if (!(await l.isVisible().catch(() => false))) return false;
  await l.click();
  await page.waitForTimeout(500);
  return true;
}

const PDF = encodeURIComponent('/assets/pdfs/The Public Domain - Enclosing the Commons of the Mind.pdf');
// Buttons the harness's `show=` shortcut doesn't cover, plus the options that make them exist at all.
const EXTRA = (mode) =>
  ['showCommentEditor', 'showMovePageButton', 'showPageFlipButton', 'showSignaturePropertiesButton', 'showZoomDropdown', 'showPageNumber', 'showPageLabel']
    .map((k) => `${k}=${mode}`)
    .join('&') + '&opt.enableSignatureEditor=true&opt.enableComment=true';
const harness = (query) => `/e2e/viewer?src=${PDF}&height=1400px&${query}`;

console.log('toolbar (every button forced visible)');
await open(harness(`show=always-visible&${EXTRA('always-visible')}&pageViewMode=book`));
await panel('toolbar', 'Toolbar — every button forced visible', ['#toolbarContainer']);

console.log('secondary menu (every button forced into the menu)');
await open(harness(`show=always-in-secondary-menu&${EXTRA('always-in-secondary-menu')}&pageViewMode=book`));
await click('#secondaryToolbarToggle');
await page.addStyleTag({ content: '#secondaryToolbar, #secondaryToolbarButtonContainer { max-height: none !important; overflow: visible !important; }' });
await page.waitForTimeout(300);
await panel('secondary', 'Secondary menu — every button forced into the menu', ['#secondaryToolbarToggle', '#secondaryToolbar'], { trigger: 'secondaryToolbarToggle' });

console.log('document and sidebar');
await open(harness(`show=always-visible&${EXTRA('always-visible')}&sidebarVisible=true&activeSidebarView=2`));
await panelWithZones('document', 'Document area', ['#viewerContainer'], { trigger: null, pad: 0, maxH: 760 }, [
  ['zone:page', 'PDF page (canvas)', '.page[data-page-number="1"] canvas'],
  ['zone:textLayer', 'Text layer (selection, find hits)', '.page[data-page-number="1"] .textLayer'],
  ['zone:annotationLayer', 'Annotation layer (links, forms)', '.page[data-page-number="1"] .annotationLayer'],
  ['zone:annotationEditorLayer', 'Editor layer (drawing, typing)', '.page[data-page-number="1"] .canvasWrapper'],
  ['viewer', 'Viewer background', '#viewer'],
]);
await clickIfVisible('#viewOutline');
await panelWithZones('sidebar-outline', 'Sidebar — outline', ['#viewsManager'], { trigger: 'viewsManagerToggleButton', maxH: 420 }, [
  ['zone:outlineItem', 'Outline entries', '#outlinesView .treeItem, #outlineView .treeItem'],
]);
await click('#viewThumbnail');
await panelWithZones('sidebar-thumbnails', 'Sidebar — thumbnails', ['#viewsManager'], { trigger: 'viewThumbnail', maxH: 420 }, [
  ['zone:thumbnail', 'Thumbnails', '.thumbnail'],
]);

console.log('find bar');
await click('#primaryViewFind');
await panel('findbar', 'Find bar', ['#findbar'], { trigger: 'primaryViewFind' });
await click('#primaryViewFind');

console.log('editor tool panels');
for (const [button, name] of [
  ['primaryEditorHighlight', 'Highlight'],
  ['primaryEditorFreeText', 'Text'],
  ['primaryEditorInk', 'Draw'],
  ['primaryEditorStamp', 'Image / stamp'],
  ['primaryEditorEraser', 'Eraser'],
  ['primaryEditorSignatureButton', 'Signature'],
  ['editorCommentButton', 'Comment'],
]) {
  if (!(await clickIfVisible('#' + button))) {
    console.log(`  ✗ ${button} not visible`);
    continue;
  }
  const toolbarId = await page.evaluate(() => {
    const t = [...document.querySelectorAll('[id$="ParamsToolbar"], #editorCommentsSidebar')].find((e) => e.getBoundingClientRect().width > 0);
    return t?.id;
  });
  if (toolbarId) await panel('params-' + button, `${name} tool options`, ['#' + toolbarId], { trigger: button });
  else console.log(`  ✗ ${button}: no options panel`);
  await click('#' + button);
}

console.log('dialogs');
await click('#documentProperties');
await panel('dialog-properties', 'Document properties', ['#documentPropertiesDialog'], { trigger: 'documentProperties' });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
if (await clickIfVisible('#primaryEditorSignatureButton')) {
  if (await clickIfVisible('#editorSignatureAddSignature')) {
    await panel('dialog-signature', 'Add signature dialog', ['#addSignatureDialog'], { trigger: 'editorSignatureAddSignature' });
    await page.keyboard.press('Escape');
  }
}

console.log('page management (sidebar actions)');
await open(`/e2e/viewer?src=/assets/pdfs/ngx-extended-pdf-viewer-flyer.pdf&sidebarVisible=true&enableSplitMerge=true`);
await page.locator('#thumbnailsView .thumbnail[page-number="1"] input[type="checkbox"]').check().catch((e) => console.log('  ✗ no thumbnail checkbox', e.message));
await page.waitForTimeout(300);
await clickIfVisible('#viewsManagerStatusActionButton');
await panel('sidebar-manage', 'Sidebar — page management', ['#viewsManager', '[id^="viewsManagerStatusAction"]'], { trigger: 'viewsManagerStatusActionButton', maxH: 420 });

console.log('password dialog');
await page.goto(BASE + harness('').replace(PDF, encodeURIComponent('/assets/pdfs/GraalVM-password-protected.pdf')));
await page.waitForSelector('#passwordDialog[open]', { timeout: 20_000 }).catch(() => {});
await page.waitForTimeout(500);
await panel('dialog-password', 'Password dialog', ['#passwordDialog']);

writeFileSync(path.join(OUT, 'anatomy.json'), JSON.stringify({ generated: new Date().toISOString(), panels }, null, 1));
console.log(`→ ${path.join(OUT, 'anatomy.json')}`);
await browser.close();
