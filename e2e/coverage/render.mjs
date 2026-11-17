// Builds the self-contained UI coverage page from anatomy.json (capture-anatomy.mjs)
// and ui-coverage.json (the reporter): e2e/coverage/out/ui-coverage.html
import { readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(DIR, 'out');
const anatomy = JSON.parse(readFileSync(path.join(OUT, 'anatomy.json'), 'utf8'));
const coverage = JSON.parse(readFileSync(path.join(OUT, 'ui-coverage.json'), 'utf8'));
const images = Object.fromEntries(
  anatomy.panels.map((p) => [p.img, 'data:image/png;base64,' + readFileSync(path.join(OUT, p.img)).toString('base64')]),
);
// JSON in a <script>: keep "</script>" in a test title from closing the tag.
const inline = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const html = readFileSync(path.join(DIR, 'report-template.html'), 'utf8')
  .replace('/*__ANATOMY__*/null', () => inline(anatomy))
  .replace('/*__COVERAGE__*/null', () => inline(coverage))
  .replace('/*__IMAGES__*/null', () => inline(images));
// ui-coverage.html opens in a browser as it is; the .artifact.html variant leaves
// out the document skeleton, which the claude.ai artifact host adds itself.
const file = path.join(OUT, 'ui-coverage.html');
writeFileSync(
  file,
  '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>\n' +
    html + '\n</body></html>\n',
);
writeFileSync(path.join(OUT, 'ui-coverage.artifact.html'), html);
console.log(`→ ${file} (${Math.round(html.length / 1024)} KB)`);
