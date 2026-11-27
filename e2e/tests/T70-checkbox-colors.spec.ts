import { test, expect } from '../fixtures';
import { THEME_COMBOS, applyThemeContext, comboLabel } from '../poms/theme-audit';

/**
 * T70 - stephanrauh/ngx-extended-pdf-viewer#3318
 * Checkboxes and radio buttons sit on the PDF page, so their marks must be
 * readable no matter which color scheme the OS and the viewer use.
 */
const MARKS = '.buttonWidgetAnnotation:is(.checkBox, .radioButton) input';

const DEMOS = [
  { tab: 'Light theme', pdf: 'white page', fields: 8, readable: (c: number) => c < 100 },
  { tab: 'Dark theme', pdf: 'black page', fields: 4, readable: (c: number) => c > 150 },
];

for (const combo of THEME_COMBOS) {
  for (const demo of DEMOS) {
    test(`T70 marks are visible on a ${demo.pdf} (${comboLabel(combo)})`, async ({ page }) => {
      await applyThemeContext(page, combo);
      await page.goto('/extended-pdf-viewer/theming');
      await page.getByRole('button', { name: demo.tab, exact: true }).click();
      // Both PDFs use the same field names; only the count tells them apart.
      await expect(page.locator(MARKS)).toHaveCount(demo.fields, { timeout: 30_000 });

      const colors = await page.locator(MARKS).evaluateAll((inputs) =>
        inputs.map((input) => {
          (input as HTMLInputElement).checked = true;
          const mark = getComputedStyle(input, '::before').backgroundColor;
          const rim = getComputedStyle(input).borderTopColor;
          return [mark, rim].map((c) => Number(/\d+/.exec(c)?.[0]));
        }),
      );
      for (const [mark, rim] of colors) {
        expect.soft(demo.readable(mark), `mark: ${mark}`).toBe(true);
        expect.soft(demo.readable(rim), `rim: ${rim}`).toBe(true);
      }
    });
  }
}
