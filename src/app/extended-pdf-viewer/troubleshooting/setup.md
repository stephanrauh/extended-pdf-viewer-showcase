# Setup and installation

## Which version do I need for my Angular version?

ngx-extended-pdf-viewer supports the last four Angular versions, roughly two years of updates. The current versions require Angular 19, 20, 21, or 22. If you're stuck with Angular 17 or 18, use version 25.6.4.

The library works with both zone.js and zoneless Angular. In zoneless applications, you'll have to call `cdr.markForCheck()` every once in a while.

## Start with a configuration that works

This PDF viewer requires some configuration, and that has driven many good developers nuts. So check if `<ngx-extended-pdf-viewer>` works on your machine first. Either use the schematics described on the <a href="/extended-pdf-viewer/getting-started">getting started page</a> to create a fresh project within a few minutes, or clone this showcase:

```bash
git clone https://github.com/stephanrauh/extended-pdf-viewer-showcase.git
npm install
npm start
```

If that works and your application doesn't, compare the two configurations.

## The assets folder

The viewer needs the JavaScript files of pdf.js, the CMap files, the fonts, and the translations. They are expected in the assets folder of your application. The <a href="/extended-pdf-viewer/getting-started">getting started page</a> shows the `angular.json` configuration that copies them from `node_modules/ngx-extended-pdf-viewer/assets`. If you're using a different build system (e.g. JHipster with webpack), copy the folder with the tools of that build system.

## Running Angular in a context path or using a non-standard assets folder

Sometimes the path resolution fails. In this case, set the default option `assetsFolder` to the appropriate value. Maybe you'll even have to modify the derived options `workerSrc` and `cMapUrl`. See <a href="/extended-pdf-viewer/options">the default options</a>.

Since version 28.0.0-rc.8 (#3209), the derived options `workerSrc`, `cMapUrl`, `standardFontDataUrl`, and `sandboxBundleSrc` resolve their relative paths against `document.baseURI`, so a `<base href>` tag is applied exactly once. If you are on an older version and see a mangled worker URL with a duplicated context-path segment &mdash; for example `https://appserver/crossdomainproxy//crossdomainproxy/../pdf.worker-x.y.z.min.mjs` &mdash; set `workerSrc` to an absolute URL yourself:

```ts
import { pdfDefaultOptions } from 'ngx-extended-pdf-viewer';

// `href` is the absolute base of your assets, e.g. document.baseURI + 'assets/'
pdfDefaultOptions.workerSrc = () => href + 'pdf.worker-x.y.z.min.mjs';
```

## Don't load the worker yourself ("Setting up fake worker")

Don't add `pdf.worker-*.mjs` or `viewer-*.mjs` to the `scripts` section of your `angular.json`. The library loads these files itself, and it chooses between the modern and the legacy build depending on your user's browser.

Technically, loading `pdf.worker-*.mjs` yourself works, and with small PDF files you won't notice a difference. But pdf.js then can't start its web worker. Instead, it parses the PDF file in the main thread of your application, logging "Setting up fake worker". That's slow, and it blocks your application while pdf.js is working. See the tab "Performance" for other ways to speed up large PDF files.

## "The API version does not match the Worker version"

pdf.js consists of two parts that must have exactly the same version: the API, which runs in your application, and the worker, which parses the PDF file in the background. ngx-extended-pdf-viewer ships the API as part of `viewer-*.mjs`, loads the matching `pdf.worker-*.mjs` itself, and every file name contains the version number. So with the files of ngx-extended-pdf-viewer alone, this error hardly ever happens anymore.

If you see it nonetheless, another copy of pdf.js is involved, usually `pdfjs-dist` (see the next section). As soon as some code loads a pdf.js worker into the main thread of your application, every pdf.js on the page uses this worker instead of starting its own web worker. If that worker has a different version, you get this error. Also check whether your code sets `pdfDefaultOptions.workerSrc` to a fixed file name that has survived an update.

## Don't mix pdfjs-dist with ngx-extended-pdf-viewer

ngx-extended-pdf-viewer doesn't use Mozilla's pdf.js as it is. It uses a modified version of pdf.js, and it joins several of its files into a single large file. So you can't power the viewer with the `pdfjs-dist` package, for example by setting `GlobalWorkerOptions.workerSrc` to the worker of `pdfjs-dist`. Developers report it to work every once in a while, but in general, it's doomed to fail.

Using `pdfjs-dist` for other purposes in the same application is risky, too: importing its worker (e.g. `pdfjs-dist/build/pdf.worker.mjs`) in the main thread replaces the worker of ngx-extended-pdf-viewer, causing the error described above. Before adding `pdfjs-dist`, check whether ngx-extended-pdf-viewer already covers your use case. For example, it can <a href="/extended-pdf-viewer/export-image">export a page as an image</a> or <a href="/extended-pdf-viewer/export-text">extract the text</a>.

## The viewer isn't shown in my language

Check the network tab of the developer tools. The translations are part of the assets folder (`assets/locale`). If you only support a few languages, you can omit the other language files. That reduces the size of the installation, but it doesn't improve performance.

The attribute `[language]` is only read when the viewer is drawn initially. To switch to another language, remove the viewer from the DOM and draw it again. The <a href="/extended-pdf-viewer/i18n">i18n demo</a> shows how to do this, and how to modify a translation.

## My CSS stopped working after upgrading to version 30

Since version 30, the viewer no longer writes to your `<html>` tag. If you style the viewer from the outside with selectors like `html[dir='rtl'] ngx-extended-pdf-viewer .toolbarButton`, switch to `ngx-extended-pdf-viewer .body[dir='rtl'] .toolbarButton`. If you read `--viewer-container-height`, `--viewsManager-width` or `color-scheme` from `document.documentElement`, they now live on the viewer's own `.html` element. Custom templates passed via `[customPdfViewer]` must keep the `.html` and `.body` wrappers around `#outerContainer`.

## Content Security Policy

The viewer runs with a strict CSP. `[useInlineScripts]="false"` isn't required, but it avoids a CSP violation report. The <a href="/extended-pdf-viewer/csp">CSP demo</a> describes a minimal policy and what happens if you omit `'wasm-unsafe-eval'`.

If your policy has an `img-src` directive, add `blob:` to it, for example `img-src 'self' data: blob:`. Printing hands every page to the browser as a Blob. Without `blob:`, the console shows "Refused to load the image 'blob:https://...' because it violates the following Content Security Policy directive: "img-src 'self' data:"". Since version 26.0.0-rc.13, pdf.js then falls back to data URLs, so printing still works if `img-src` allows `data:`, but it uses noticeably more memory. If `img-src` allows neither `blob:` nor `data:`, printing fails.

## Loading PDF files from another server or behind a login

- If the PDF file is on another server, that server must send CORS headers. See <a href="/extended-pdf-viewer/range-requests">range requests</a>.
- If the server requires authentication, use `[authorization]` or `[httpHeaders]`. Note that `[authorization]` doesn't add the "Bearer " prefix for you. See <a href="/extended-pdf-viewer/keycloak">Keycloak</a>.
