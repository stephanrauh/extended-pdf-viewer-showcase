# Performance and large files

## Large PDF files take long to show

By default, the viewer doesn't wait for the entire file. It loads it in chunks of 64 KB, starting with the parts it needs to show the first page, and loads the rest in the background. That makes a big difference: on a 50 Mbit/s connection, our 78 MB test file shows its first page after 6 seconds instead of 18 seconds, because the viewer needs only 2 MB of the file to do so.

That only works if your server supports range requests. pdf.js checks the response headers of the first request, and silently loads the file in one piece unless:

- the response has a `Content-Length` header,
- it has the header `Accept-Ranges: bytes`,
- it isn't compressed (no `Content-Encoding` other than `identity`),
- and the file is larger than 128 KB.

Check the network tab of the developer tools: if loading in chunks works, you see several requests with the status code 206. Note that the development server of Angular (`ng serve`) doesn't support range requests, so test with your real server. If the PDF file is on another server, it also needs the right CORS headers. See <a href="/extended-pdf-viewer/range-requests">range requests</a>.

Loading in chunks requires a URL. If you pass the PDF file as a Blob, an `ArrayBuffer` or a Base64 string, it has already been loaded completely.

## Documents with many pages

In the default scroll mode, the viewer adds a placeholder for every page of the document to the HTML page, and it renders every page that's visible, which can be many pages at a low zoom level. If you're dealing with hundreds or thousands of pages, consider `pageViewMode="single"`. In single-page mode, only the current page is part of the HTML page, and the viewer renders only that page and the next one. See <a href="/extended-pdf-viewer/page-view-mode">page view modes</a>.

## Use the web worker

pdf.js parses the PDF file in a web worker, so your application stays responsive while it's working. This is the default, so you only have to check this if the console shows the message "Setting up fake worker". In that case, the PDF file is parsed in the main thread of your application, which is much slower. The tab "Setup and installation" explains how this happens and how to fix it.

## Some PDF files are slow no matter what

Some PDF files are hard to render, and there's little the viewer can do about that. For example, the <a href="https://www.obwb.ca/newsite/wp-content/uploads/mr_93_e.pdf">Okanagan Basin Waterscape poster</a> (<a href="https://obwb.ca/library/okanagan-basin-waterscape-poster/">source</a>) is a single page, 79 MB in size. On a fast desktop computer, the viewer has loaded it after half a second, but drawing the page takes between 15 and 45 seconds in a desktop browser on a fast computer, depending on the browser. Every time you zoom, it's drawn again, which takes several seconds each time.

What's more, the file currently doesn't render reliably. With ngx-extended-pdf-viewer 32.1.4, the page often ends up black after the first rendering, and Mozilla's own viewer (pdf.js 7.0) shows it upside down on a black background. Resizing the window renders the page again, which usually fixes it. Loading in chunks doesn't help either: the viewer needs the entire file to draw the only page.
