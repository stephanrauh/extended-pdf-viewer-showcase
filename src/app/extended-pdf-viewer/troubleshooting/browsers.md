# Browsers and mobile devices

## Which browsers are supported?

The library ships two builds of pdf.js and picks one when it initializes:

- The **modern build** needs a very recent browser, because it uses the newest built-in JavaScript functions without polyfills. The <a href="/extended-pdf-viewer/browser-support">browser support page</a> lists the functions the library checks.
- The **legacy build** is slower and larger, but it reaches back to roughly Chrome and Edge 80, Firefox 78, and Safari 13.1 (iOS 13.4). Older browsers are out of scope.

Internet Explorer is not supported. Version 7.3.2 was the last one to run on IE11. The details are on the <a href="/extended-pdf-viewer/browser-support">browser support page</a>.

## The viewer fails on an older browser

Typical symptoms: the viewer stays gray or blank, mostly on iPhones and iPads that haven't been updated (e.g. iOS 16) and on old Android WebViews, and the console shows `TypeError: Promise.withResolvers is not a function`. Similar messages about other new built-in functions, such as `Promise.try` or `Iterator`, have the same cause.

The modern build calls these functions without checking whether they exist. `Promise.withResolvers()` arrived with Safari 17.4, so every iOS version before that lacks it (on iOS, all browsers use Safari's engine). The library detects which build the browser needs and sends such browsers to the legacy build. If you still see the error:

1. Update ngx-extended-pdf-viewer to the latest version. The detection has been improved several times for older browsers (e.g. in 23.1.1 for Safari 16 and 17, and in 31.0.0-alpha.2 for #3273).
2. If your application uses zone.js, update it, too. Old versions of zone.js delete `Promise.withResolvers` even from browsers that support it. Since version 21.3.3, the library installs a polyfill, but updating zone.js fixes the cause.
3. As a last resort, force the legacy build with `[forceUsingLegacyES5]="true"`. It's slower and larger, so use it only if the detection fails.

## Mobile devices

- Mobile browsers have less memory. That's why the viewer limits the canvas size to 5 megapixels on mobile devices (see "Pages with huge images" in the tab "Display and layout").
- If the buttons are too small to tap, use `[mobileFriendlyZoom]`, e.g. `[mobileFriendlyZoom]="'150%'"`. See <a href="/extended-pdf-viewer/mobile">mobile devices</a>.
- On iOS, the select tool is the default cursor tool; on other devices, it's the hand tool.
