# UI coverage map

Shows which parts of the viewer the e2e tests touch, drawn on an "exploded" viewer:
the toolbar with every button forced visible, the secondary menu with every button
forced into it, and the sidebar, find bar, editor tool panels and dialogs hanging
below on leader lines.

```bash
npm run test:e2e:ui-coverage      # whole suite, then capture + render; starts `ng serve --port 4300`
                                  # (the dev-only /e2e/viewer route) unless one is running
sh e2e/coverage/run.sh T4 T35     # selected specs
SKIP_TESTS=1 sh e2e/coverage/run.sh   # re-render only
open e2e/coverage/out/ui-coverage.html
```

One dot per test and element:

- **green (thorough):** an assertion ran after the test touched the element and before it
  touched a different one, so the test checked what the interaction did;
- **red (shallow):** the test touched the element and moved on without checking anything
  in between (typical for a menu opened only to reach an item);
- **white:** no test touches it.

Assertions are `expect(...)` steps (including `expect.poll`) and pw:api "Wait for ..." steps.

## Parts

| File | Role |
|---|---|
| `ui-coverage-recorder.ts` | Fixture (opt-in, `E2E_UI_COVERAGE=1`, wired in `../fixtures.ts`): logs every pointer, click, input and key event on a viewer element, attaches it to the test result. |
| `ui-coverage-reporter.ts` | Reporter: pairs those interactions with the test's assertions → `out/ui-coverage.json`. |
| `capture-anatomy.mjs` | Screenshots each part of the viewer and the box of every element with an id → `out/anatomy.json`, `out/anatomy/*.png`. |
| `render.mjs` + `report-template.html` | Builds the self-contained page `out/ui-coverage.html` (and `ui-coverage.artifact.html` without the document skeleton, for publishing as a claude.ai artifact). |

Elements are identified by id (or the nearest ancestor with one). Clicks inside a PDF page are
grouped into zones (canvas, text layer, annotation layer, editor layer), and clicks on thumbnails
and outline entries count as one element each. A touched element that has no place in the
drawing shows up in the "not in the drawing" list below it. A test that never touches a viewer
control (it checks rendering or calls the API) adds no dots.
