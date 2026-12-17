import { ChangeDetectionStrategy, ChangeDetectorRef, Component, effect, ElementRef, NgZone, OnDestroy, inject } from '@angular/core';
import { PageRenderEvent, IPDFViewerApplication, pdfDefaultOptions, PDFNotificationService, PdfLoadedEvent, NgxExtendedPdfViewerModule } from 'ngx-extended-pdf-viewer';
import { LogService } from '../../log.service';
import { FullscreenService } from '../../services/fullscreen.service';
import { ThemeService } from '../../services/theme.service';
import { FormsModule } from '@angular/forms';
import { Ie11MarkdownComponent } from '../../shared/ie11-markdown/ie11-markdown.component';
import { DemoComponent } from '../common/demo.component';
import { AsyncPipe } from '@angular/common';
import { installPinchDiagnostics } from './pinch-diagnostics';

@Component({
    selector: 'app-simple',

    standalone: true,
    templateUrl: './simple.component.html',
    styleUrls: ['./simple.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        FormsModule,
        Ie11MarkdownComponent,
        DemoComponent,
        NgxExtendedPdfViewerModule,
        AsyncPipe,
    ],
})
export class SimpleComponent implements OnDestroy {
  logService = inject(LogService);
  fullscreenService = inject(FullscreenService);
  private themeService = inject(ThemeService);
  private cdr = inject(ChangeDetectorRef);
  private readonly removePinchDiagnostics: () => void;

  public page = 5;

  public pageLabel!: string;

  public showPdfViewer = true;

  public height = 'auto';

  public get minifiedJSLibraries() {
    try {
      if (localStorage) {
        const stored = localStorage.getItem('ngx-extended-pdf-viewer.simple.minifiedJSLibraries');
        if (stored !== null) {
          return stored === 'true';
        }
      }
    } catch /* (safariSecurityException) */ {
      // localStorage is not available on Safari
    }
    return true;
  }

  public set minifiedJSLibraries(value) {
    try {
      if (localStorage) {
        const change = value !== this.minifiedJSLibraries;
        localStorage.setItem('ngx-extended-pdf-viewer.simple.minifiedJSLibraries', String(value));
        if (change) {
          // eslint-disable-next-line no-self-assign
          location = location;
        }
      }
    } catch /* (safariSecurityException) */ {
      // localStorage is not available on Safari
    }
  }

  public get forceUsingLegacyES5() {
    if (this.minifiedJSLibraries) {
      return false;
    }
    try {
      if (localStorage) {
        return localStorage.getItem('ngx-extended-pdf-viewer.simple.ES5') === 'true';
      }
    } catch /* (safariSecurityException) */ {
      // localStorage is not available on Safari
    }
    return false;
  }
  public set forceUsingLegacyES5(value) {
    try {
      if (localStorage) {
        const change = value !== this.forceUsingLegacyES5;
        localStorage.setItem('ngx-extended-pdf-viewer.simple.ES5', String(value));
        if (change) {
          // eslint-disable-next-line no-self-assign
          location = location;
        }
      }
    } catch /* (safariSecurityException) */ {
      // localStorage is not available on Safari
    }
  }

  public time = 0;
  public currentTime = 0;
  public bottomTab: string = 'livedemo';
  public codeTab: string = 'htmltemplate';

  private startTime = new Date().getTime();
  private currentStartTime = new Date().getTime();


  private _fullscreen = false;
  private PDFViewerApplication?: IPDFViewerApplication;

  public get fullscreen(): boolean {
    return this._fullscreen;
  }

  public set fullscreen(full: boolean) {
    this._fullscreen = full;
  }

  public localStorageIsSupported() {
    try {
      if (localStorage) {
        return true;
      }
    } catch /* (safariSecurityException) */ {
      // localStorage is not available on Safari
    }
    return false;
  }

  private _selectedTab = 0;

  public set selectedTab(index: number) {
    this._selectedTab = index;
    try {
      if (localStorage) {
        localStorage.setItem('ngx-extended-pdf-viewer.simple.selectedTab', String(index));
      }
    } catch /* (safariSecurityException) */ {
      // localStorage is not available on Safari
    }
    this.cdr.markForCheck();
  }

  public get selectedTab(): number {
    return this._selectedTab;
  }

  public set theme(theme: string) {
    // Update our centralized theme service instead of local storage directly
    if (theme === 'dark' || theme === 'light') {
      this.themeService.setTheme(theme);
    }
  }

  public get theme(): string {
    // Get theme from our centralized theme service
    return this.themeService.theme();
  }

  constructor() {
    const root = inject(ElementRef<HTMLElement>).nativeElement;
    this.removePinchDiagnostics = inject(NgZone).runOutsideAngular(() => installPinchDiagnostics(root, () => this.PDFViewerApplication));
    try {
      if (localStorage) {
        this._selectedTab = Number(localStorage.getItem('ngx-extended-pdf-viewer.simple.selectedTab')) || 0;
      }
    } catch /* (safariSecurityException) */ {
      // localStorage is not available on Safari
    }
    const notificationService = inject(PDFNotificationService);

    this.startTime = new Date().getTime();

    // increase the range chunk size for testing purposes
    // In general, that's not a good idea, but if you know what you're doing, you may
    // be able to tweak performance by fine-tuning the range chunk size according to the
    // needs of your application and infrastructure
    pdfDefaultOptions.rangeChunkSize = 1024 * 256;
    effect(() => {
      this.PDFViewerApplication = notificationService.onPDFJSInitSignal();
      if (typeof document === 'undefined') {
        return; // prerendering
      }
      setTimeout(
        () =>
          document.querySelector('#primaryZoomIn')?.addEventListener('click', () => {
            console.log('zoom in ',  (new Date().getTime() - this.currentStartTime), 'ms');
          }),
        100,
      );
    });
  }

  public onUpdateFindResult(event: any): void {
    console.log('UpdateFindResult ' + event.matches);
  }

  public async getDiv(): Promise<void> {
    await this.getDivAtPosition(8, 20);
  }

  public async getDivAtPosition(page: number, position: number): Promise<void> {
    if (!this.PDFViewerApplication) {
      return;
    }
    if (!this.PDFViewerApplication.pdfViewer._pages[page].textLayer) {
      await this.PDFViewerApplication.pdfViewer._pages[page].draw();
    } else {
      // const textLayer = this.PDFViewerApplication.pdfViewer._pages[page].textLayer;
      // const divs = textLayer?.textDivs;
      // const textSnippets = textLayer?.textContentItemsStr;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public onPageRender(event: PageRenderEvent): void {
    //   this.currentStartTime = new Date().getTime();
    console.log('onPageRender', new Date().getTime() - this.currentStartTime, 'ms');
  }

  public onPageLoaded(event: unknown): void {
    console.log('Page Load', event);
  }

  public onPdfLoaded(event: PdfLoadedEvent): void {
    console.log('Loaded', event);
  }

  public onPageRendered(event: PageRenderEvent): void {
    const endTime = new Date().getTime();
    if (event.pageNumber === 5 && this.time === 0) {
      this.time = endTime - this.startTime;
    }
    this.currentTime = endTime - this.currentStartTime;
    console.log('Rendered page ' + event.pageNumber + " " + (new Date().getTime() - this.currentStartTime) + 'ms (cumulated)');
  }
  public ngOnDestroy() {
    this.removePinchDiagnostics();
    pdfDefaultOptions.rangeChunkSize = 64 * 1024; // restore the default value
  }
}
