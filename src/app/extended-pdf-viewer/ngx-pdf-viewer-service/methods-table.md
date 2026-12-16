| Method                            | Category            | Description                                                                                  |
| --------------------------------- | ------------------- | -------------------------------------------------------------------------------------------- |
| find()                            | Search/Find Methods | Search for text in the PDF with various options (case sensitivity, whole words, regex, etc.) |
| findNext()                        | Search/Find Methods | Navigate to the next search result                                                           |
| findPrevious()                    | Search/Find Methods | Navigate to the previous search result                                                       |
| print()                           | Print Methods       | Print the PDF with optional page range specification                                         |
| setPrintRange()                   | Print Methods       | Set which pages should be included in print                                                  |
| removePrintRange()                | Print Methods       | Remove print range restrictions                                                              |
| isInPDFPrintRange()               | Print Methods       | Check if a page is within the print range                                                    |
| filteredPageCount()               | Print Methods       | Get count of pages that will be printed                                                      |
| getPageAsLines()                  | Text Extraction     | Extract text from a page organized by lines with position data                               |
| getPageAsText()                   | Text Extraction     | Extract plain text content from a page                                                       |
| getPageAsCanvas()                 | Image/Canvas Export | Export a page (or a cropped region) as an HTML canvas; optional cropBox and rotation override |
| getPageAsImage()                  | Image/Canvas Export | Export a page (or a cropped region) as a PNG data URL; optional cropBox and rotation override |
| getCurrentDocumentAsBlob()        | Document Operations | Get the current PDF document as a blob                                                       |
| getFormData()                     | Document Operations | Extract form field data from the PDF                                                         |
| addPageToRenderQueue()            | Page Rendering      | Add a specific page to the rendering queue                                                   |
| isRenderQueueEmpty()              | Page Rendering      | Check if the rendering queue is empty                                                        |
| hasPageBeenRendered()             | Page Rendering      | Check if a page has been rendered                                                            |
| renderPage()                      | Page Rendering      | Ensure a page is rendered (waits if necessary)                                               |
| currentlyRenderedPages()          | Page Rendering      | Get list of currently rendered page numbers                                                  |
| numberOfPages()                   | Page Rendering      | Get total number of pages in the document                                                    |
| getCurrentlyVisiblePageNumbers()  | Page Rendering      | Get page numbers currently visible in viewport                                               |
| listLayers()                      | Layer Management    | Get list of PDF layers (optional content)                                                    |
| toggleLayer()                     | Layer Management    | Show/hide a specific PDF layer                                                               |
| scrollPageIntoView()              | Navigation          | Scroll to a specific page and position                                                       |
| getCurrentPage()                  | Navigation          | Get current page number (1-based)                                                            |
| getPageCount()                    | Navigation          | Get total page count                                                                         |
| currentPageIndex()                | Navigation          | Get current page index (0-based)                                                             |
| deletePages()                     | Page Operations     | Delete pages, e.g. `deletePages(3)` or `deletePages([1, [8, 10]])` (page 1 and pages 8 to 10) |
| extractPages()                    | Page Operations     | Build a new document from pages of the current document and of other PDF files, and show it in the viewer |
| mergeDocument()                   | Page Operations     | Insert another PDF file or an image into the current document, optionally only some of its pages, e.g. `mergeDocument(file, { insertAfterPage: 3 })` |
| getSerializedAnnotation()         | Annotations         | Get a single editor annotation by its temporary `id` or by the `customId` you assigned |
| movePage()                        | Navigation          | Move a page to a different position (requires pdfDefaultOptions.enablePageReordering = true)                          |
| getSerializedAnnotations()        | Annotations         | Get all editor and form annotations in serialized format                                              |
| addEditorAnnotation()             | Annotations         | Add a new editor annotation                                                                  |
| removeEditorAnnotations()         | Annotations         | Remove editor annotations (optionally filtered)                                              |
| addImageToAnnotationLayer()       | Annotations         | Add an image as a stamp annotation. Targets a specific page's annotation _editor_ layer, so wait for `(annotationEditorLayerRendered)` of that page — not `(annotationLayerRendered)`. Calling it before the editor layer exists logs `"Cannot read properties of undefined (reading 'deserialize')"` and adds nothing (#2656). |
| addHighlightToAnnotationLayer()   | Annotations         | Add a highlight annotation. Same timing rule as `addImageToAnnotationLayer()`: wait for `(annotationEditorLayerRendered)` of the target page. |
| switchAnnotationEdtorMode()       | Annotations         | Switch annotation editor mode. When activating a mode at startup, listen to `(annotationEditorLayerRendered)` rather than `(pagesLoaded)` or `(pageRendered)` — the editor layer is created after `pageRendered` fires, so calling it earlier leaves the cursor active but drawing unresponsive until the mode is toggled again. |
| editorFontSize (property)         | Annotation Editor   | Set font size for text annotations                                                           |
| editorFontColor (property)        | Annotation Editor   | Set font color for text annotations                                                          |
| editorInkColor (property)         | Annotation Editor   | Set ink color for drawing annotations                                                        |
| editorInkOpacity (property)       | Annotation Editor   | Set ink opacity for drawing annotations                                                      |
| editorInkThickness (property)     | Annotation Editor   | Set ink thickness for drawing annotations                                                    |
| editorHighlightColor (property)   | Annotation Editor   | Set highlight color                                                                          |
| editorHighlightDefaultColor (property) | Annotation Editor   | Set default highlight color                                                                  |
| editorHighlightShowAll (property) | Annotation Editor   | Show/hide all highlights                                                                     |
| editorHighlightThickness (property) | Annotation Editor   | Set highlight thickness                                                                      |
| setEditorProperty()               | Annotation Editor   | Set any editor property by type                                                              |
| ngxExtendedPdfViewerInitialized (property) | Properties          | Whether the PDF viewer has been initialized                                                  |
| secondaryMenuIsEmpty (property)   | Properties          | Whether the secondary menu is empty                                                          |
