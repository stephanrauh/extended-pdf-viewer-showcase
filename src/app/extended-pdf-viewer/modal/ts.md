```typescript
@Component({
  selector: 'app-modal-dialog',
  standalone: true,
  templateUrl: './modal-dialog.component.html',
  imports: [NgxExtendedPdfViewerModule],
})
export class ModalDialogComponent {
  @ViewChild(NgxExtendedPdfViewerComponent, { static: false })
  private pdfViewer!: NgxExtendedPdfViewerComponent;

  @Output() closeDialog = new EventEmitter<void>();

  public onCloseClick(): void {
    // optional: stop loading and rendering before the dialog closes,
    // so you don't see "Worker was terminated" messages in the console
    this.pdfViewer?.ngOnDestroy();
    this.closeDialog.emit();
  }
}
```
