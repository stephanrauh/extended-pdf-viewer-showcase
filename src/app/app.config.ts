import { ApplicationConfig, importProvidersFrom } from '@angular/core';
import { provideClientHydration, withNoIncrementalHydration } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { HttpClient, provideHttpClient, withFetch, withInterceptorsFromDi } from '@angular/common/http';
import { NgxExtendedPdfViewerModule } from 'ngx-extended-pdf-viewer';
import { MarkdownModule } from 'ngx-markdown';
import { routes } from './app-routing.module';

/** Shared by the browser (main.ts) and the prerendering at build time (main.server.ts). */
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptorsFromDi(), withFetch()),
    importProvidersFrom(NgxExtendedPdfViewerModule, MarkdownModule.forRoot({ loader: HttpClient })),
    // Incremental hydration (on by default since Angular 22) replays early clicks with inline scripts on every prerendered page, which our CSP (script-src 'self') blocks.
    provideClientHydration(withNoIncrementalHydration()),
  ],
};
