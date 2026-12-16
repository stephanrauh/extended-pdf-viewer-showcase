# What is &lt;ngx-extended-pdf-viewer&gt;?

We all know Adobe's PDF viewer. Almost certainly you've also seen PDF documents in a browser. Every modern browser supports PDF files natively.

`<ngx-extended-pdf-viewer>` brings precisely this experience to the Angular world. When I started to investigate the topic, I quickly learned that it's not easy to display a PDF file natively. There are ways to do it - but if you want to implement an application running on all platforms, things get difficult in virtually no time.

This project simply wraps Mozilla's PDF viewer, pdf.js, as an Angular component. It's the same PDF viewer Mozilla Firefox uses. In other words: it uses a battle-proven, rock-solid technology.

## Talking about the memory footprint: how bad is it?

There's no point denying it: viewing PDF files comes with a huge memory penalty. Mozilla's PDF viewer consists of two main files, the viewer and the worker, weighing in at roughly 2.8 megabytes even after minification. Gzip reduces this to roughly 700 kilobytes. Two smaller files are only loaded if you need them: the JavaScript sandbox (if you activate scripting) and the renderer (if you activate rendering in a second web worker).

However, almost every alternative I know also relies on Mozilla's PDF viewer, so you get a similar memory and bandwidth penalty.
