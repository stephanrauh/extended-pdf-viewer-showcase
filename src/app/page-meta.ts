import { inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TROUBLESHOOTING_TOPICS } from './extended-pdf-viewer/troubleshooting/troubleshooting.component';

/** The address search engines should index. The showcase is served from here, whatever host serves it locally. */
export const CANONICAL_ORIGIN = 'https://pdfviewer.net';

const SITE_NAME = 'ngx-extended-pdf-viewer';

const HOME_TITLE = 'ngx-extended-pdf-viewer: the PDF viewer for Angular, with demos and documentation';

export const DEFAULT_DESCRIPTION =
  'ngx-extended-pdf-viewer brings Mozilla\'s pdf.js to Angular, user interface included. Live demos with source code, the attributes reference, and troubleshooting.';

/** The page names from the menu (/extended-pdf-viewer/<key>). Keep them in sync with the menu. */
const PAGE_TITLES: Record<string, string> = {
  'intro': 'What is ngx-extended-pdf-viewer?',
  'alternatives': 'Alternatives',
  'getting-started': 'Getting started',
  'security': 'Security',
  'browser-support': 'Browser support',
  'attributes': 'Attributes and events',
  'ngx-pdf-viewer-service': 'NgxPdfViewerService API',
  'css': 'Useful CSS rules',
  'options': 'Default options',
  'customization': 'Customizing the menus',
  'keycloak': 'Keycloak',
  'range-requests': 'Range requests',
  'troubleshooting': 'Troubleshooting',
  'changelog': 'Changelog',
  'simple': 'Simple demo',
  'csp': 'Content Security Policy (CSP)',
  'prerendering': 'Pre-rendering',
  'two-way-binding': 'Two-way binding',
  'base64': 'Base64 encoded files',
  'blob': 'BLOBs',
  'book-mode': 'Book mode',
  'contextmenu': 'Context menu',
  'custom-print-dialog': 'Custom print progress',
  'print-range': 'Print API / print range',
  'hiding-buttons': 'Customizing buttons',
  'disable-buttons': 'Disabling buttons',
  'responsive-design': 'Responsive design',
  'custom-sidebar': 'Custom sidebar',
  'custom-thumbnails': 'Custom thumbnails',
  'custom-toolbar': 'Custom toolbars',
  'custom-pdf-viewer': 'Custom PDF viewer',
  'display-options': 'Display options',
  'scripting': 'enable / disable JavaScript',
  'export-file': 'Export PDF as a BLOB',
  'export-image': 'Export as image',
  'export-text': 'Export as text',
  'export-annotations': 'Editor API (low level)',
  'annotation-layer-api': 'Editor API (high level)',
  'adding-arbitrary-annotations': 'Adding arbitrary annotations',
  'editor-setting': 'Editor API (settings)',
  'editor-events': 'EditorEvents',
  'eraser-undo-redo': 'Eraser, undo & redo',
  'drag-mode': 'Editor drag mode',
  'coordinates': 'Coordinate systems',
  'pages-loaded': 'Events',
  'filtering-console-log': 'Filtering console log',
  'custom-find': 'Custom find algorithm',
  'find': 'Find programmatically',
  'forms': 'Forms',
  'hidden-tabs': 'Hidden tabs & lazy routes',
  'infinite-scroll': 'Infinite scroll',
  'i18n': 'Internationalization',
  'keyboard': 'Keyboard',
  'annotation-layer': 'Layers above the PDF',
  'layers': 'Layered PDF files',
  'links': 'Links',
  'loading-indicator': 'Loading indicator',
  'loading-errors': 'Loading errors',
  'multiple-documents': 'Loading & unloading PDFs + drag\'n\'drop',
  'navigation': 'Navigation API',
  'scrolling': 'Scrolling API',
  'mobile': 'Mobile devices',
  'modal': 'Modal dialogs',
  'modify-page-order': 'Modify Page Order',
  'passwords': 'Passwords',
  'perfect-scrollbar': 'Custom scrollbar',
  'presentations': 'Presentations',
  'file-info': 'Reading metadata',
  'server-side-rendering': 'Server-side rendering',
  'page-view-mode': 'Single-page mode',
  'textlayer': 'Text layer',
  'theming': 'Theming',
  'touch-gestures': 'Touch gestures: Double-tap',
  'side-by-side': 'Two PDFs side-by-side',
  'signatures': 'Unverified signatures',
  'zoom': 'Zoom',
};

const CSP_VARIANT_TITLES: Record<string, string> = {
  'activating-csp': 'Activating CSP',
  'inline-scripts': 'Inline scripts',
  webassembly: 'WebAssembly',
};

/** Pages that have more than one address. The first one is the one to index. */
const ALIASES: Record<string, string> = {
  events: 'pages-loaded',
};

/** A page that exists to be embedded, or has a changing address, doesn't need to be found. */
const NOT_FOR_INDEXING = /^\/extended-pdf-viewer\/iframe\//;

const PREFIX = '/extended-pdf-viewer/';

function humanize(slug: string): string {
  const words = slug.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** /extended-pdf-viewer/simple?x=1#top  →  /extended-pdf-viewer/simple */
export function canonicalPath(url: string): string {
  let path = url.split('#')[0].split('?')[0];
  if (path.length > 1) {
    path = path.replace(/\/+$/, '');
  }
  if (path.startsWith(PREFIX)) {
    const rest = path.slice(PREFIX.length);
    path = PREFIX + (ALIASES[rest] ?? rest);
  }
  return path;
}

export function titleFor(path: string): string | undefined {
  if (path === '/' || path === '') {
    return HOME_TITLE;
  }
  if (!path.startsWith(PREFIX)) {
    return undefined;
  }
  const rest = path.slice(PREFIX.length);
  const [page, sub] = rest.split('/');
  const pageTitle = PAGE_TITLES[page] ?? humanize(page);

  if (page === 'troubleshooting' && sub) {
    const topic = TROUBLESHOOTING_TOPICS.find((t) => t.id === sub);
    return `${topic ? topic.title : humanize(sub)}: ${pageTitle} - ${SITE_NAME}`;
  }
  if (page === 'csp' && sub) {
    return `${CSP_VARIANT_TITLES[sub] ?? humanize(sub)}: ${pageTitle} - ${SITE_NAME}`;
  }
  return `${pageTitle} - ${SITE_NAME}`;
}

/**
 * Sets the title, the description and the canonical URL of every page. This runs during the
 * prerendering, too, so the files that crawlers read have them.
 */
@Injectable({ providedIn: 'root' })
export class PageMetaStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const path = canonicalPath(snapshot.url);
    this.title.setTitle(titleFor(path) ?? this.buildTitle(snapshot) ?? HOME_TITLE);
    this.meta.updateTag({ name: 'description', content: DEFAULT_DESCRIPTION });
    this.setCanonical(CANONICAL_ORIGIN + (path === '/' ? '/' : path));
    if (NOT_FOR_INDEXING.test(path)) {
      this.meta.updateTag({ name: 'robots', content: 'noindex' });
    } else {
      this.meta.removeTag('name="robots"');
    }
  }

  private setCanonical(href: string): void {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', href);
  }
}
