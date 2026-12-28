import { ApplicationConfig, importProvidersFrom } from '@angular/core';
import { provideClientHydration, withNoIncrementalHydration } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { HttpClient, provideHttpClient, withFetch, withInterceptorsFromDi } from '@angular/common/http';
import { NgxExtendedPdfViewerModule } from 'ngx-extended-pdf-viewer';
import { MarkdownModule } from 'ngx-markdown';
import { routes } from './app-routing.module';
import { PageMetaStrategy } from './page-meta';

/** Shared by the browser (main.ts) and the prerendering at build time (main.server.ts). */
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    // sets title, description and canonical URL of every page, also while prerendering
    { provide: TitleStrategy, useClass: PageMetaStrategy },
    provideHttpClient(withInterceptorsFromDi(), withFetch()),
    importProvidersFrom(NgxExtendedPdfViewerModule, MarkdownModule.forRoot({ loader: HttpClient })),
    // Incremental hydration (on by default since Angular 22) replays early clicks with inline scripts on every prerendered page, which our CSP (script-src 'self') blocks.
    provideClientHydration(withNoIncrementalHydration()),
  ],
};
