import { Directive, inject, OnInit } from '@angular/core';
import { NgxExtendedPdfViewerComponent } from 'ngx-extended-pdf-viewer';

@Directive({
  selector: 'ngx-extended-pdf-viewer',
  standalone: true,
})
export class SetMinifiedLibraryUsageDirective implements OnInit {
  private pdfViewer = inject(NgxExtendedPdfViewerComponent);

  ngOnInit() {
    if (typeof location === 'undefined') {
      return; // prerendering: the browser runs this again when it starts the page
    }
    this.pdfViewer.minifiedJSLibraries.set(location.hostname !== 'localhost');
  }
}
