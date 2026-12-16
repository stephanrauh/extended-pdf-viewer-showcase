The `<pdf-shy-button>` allows you to benefit from seamless integration into the toolbar and the secondary menu. A typical shy button
looks like so:
```html
<pdf-shy-button
  [cssClass]="'always-in-secondary-menu' | responsiveCSSClass"
  title="Infinite scroll"
  primaryToolbarId="infiniteScroll"
  l10nId="infinite_scroll"
  [toggled]="pageViewMode == 'infinite-scroll'"
  [toggleButton]="true"
  [action]="onClick"
  l10nLabel="pdfjs-infinite-scroll-button-label"
  [order]="3400"
  [closeOnClick]="false"
  image="<svg xmlns='http://www.w3.org/2000/svg' 
          height= '24' viewBox= '0 -960 960 960' 
          width='24'>
           <path d= '...'/>
         </svg>"
>
</pdf-shy-button>
```

The clumsy `[cssClass]` definition allows you to define the breakpoint using a shortcut. Legal values are `always-visible` , `always-in-secondary-menu` , `xxs` , `xs` , `sm` , `md` , `lg` , `xl`, `xxl`, and `xxxl`. `xxxl` means the button is only visible in the toolbar on very large screens, while `xxs` means it's visible on fairly small screens.

The two `l10n` attributes use the translation tables of pdf.js. They're useless for you unless you can use one of the
pre-defined texts of the `viewer.properties` file. In most cases, `[title]` should do the trick just as well.

`[order]` determines where the button appears in the secondary menu. The default buttons use increments of 100, so you can insert 99 custom menu items between two default menu items. If the button shows in the toolbar, its position is determined by the position in the source code (plus CSS - in other words, it's exactly the behavior you'd expect).

`[toggled]` highlights the button. Tell screen readers what the highlight means: add `[toggleButton]="true"` if the button switches something on and off (it's announced as "pressed" or "not pressed"), or set `ariaControls` (and `ariaHasPopup`) to the id of the popup the button opens (it's announced as "expanded" or "collapsed"). Without either, `[toggled]` is only a visual effect.

The `[action]` attribute is a bit tricky. You can't use `this` in the event listener method because the event listener is used both for the toolbar (`this` is available here) and the secondary menu (`this` is undefined here). I'm sure I've selected a clumsy solution, but here's my current approach:

```ts
export class PdfInfiniteScrollComponent implements OnDestroy {
  @Input() 
  public pageViewMode: PageViewModeType;

  @Output()
  public pageViewModeChange = new EventEmitter<PageViewModeType>();

  public onClick?: () => void;

  constructor() {
    const emitter = this.pageViewModeChange;
    this.onClick = () => {
      setTimeout(() => {
           emitter.emit('infinite-scroll');
      });
    };
  }

  public ngOnDestroy(): void {
    this.onClick = undefined;
  }
}
```
The key idea is to define the event listener in the constructor, where you can capture `this` in a constant.
