import { RenderMode, ServerRoute } from '@angular/ssr';
import { CSPComponent } from './extended-pdf-viewer/csp/csp.component';
import { TROUBLESHOOTING_TOPICS } from './extended-pdf-viewer/troubleshooting/troubleshooting.component';

/**
 * Static site generation: the production build renders every page of the showcase to HTML.
 * Routes with parameters list their values; the others are left to the browser.
 */
export const serverRoutes: ServerRoute[] = [
  {
    path: 'extended-pdf-viewer/csp/:variant',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => Object.keys(CSPComponent.VARIANT_TO_TAB).map((variant) => ({ variant })),
  },
  {
    path: 'extended-pdf-viewer/troubleshooting/:topic',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => TROUBLESHOOTING_TOPICS.map(({ id }) => ({ topic: id })),
  },
  // Its route guard downloads a PDF file in the browser before showing the page.
  { path: 'extended-pdf-viewer/blob', renderMode: RenderMode.Client },
  // Only shown inside the iframes of the side-by-side demo.
  { path: 'extended-pdf-viewer/iframe/:id', renderMode: RenderMode.Client },
  // Old short URLs: DefaultRoutesComponent redirects them to /extended-pdf-viewer/<path>.
  { path: ':path', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Prerender },
];
