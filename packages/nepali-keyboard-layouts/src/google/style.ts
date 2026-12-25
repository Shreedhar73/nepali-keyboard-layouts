/**
 * Default look of the list. `:where()` has no specificity, so any rule of the
 * page's own for `.nkl-suggestions` wins; the `--suggest-*` variables cover the
 * common changes. A constructed sheet also works under a strict `style-src`.
 */
const CSS = `
:where(.nkl-suggestions) {
  position: fixed; z-index: 1000; margin: 0; padding: 4px; list-style: none; box-sizing: border-box;
  min-width: 120px; max-width: calc(100vw - 16px); pointer-events: auto;
  border: 1px solid GrayText; border-radius: 8px; box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.4);
  background: var(--suggest-bg, Canvas); color: var(--suggest-ink, CanvasText);
  font-size: var(--suggest-size, 18px); line-height: 1.4;
}
:where(.nkl-suggestions li) { padding: 4px 10px; border-radius: 5px; cursor: pointer; overflow-wrap: anywhere; }
:where(.nkl-suggestions li[aria-selected="true"]) {
  background: var(--suggest-on-bg, Highlight); color: var(--suggest-on-ink, HighlightText);
}`;

const styled = new WeakSet<Document>();

export function addDefaultStyle(doc: Document): void {
  if (styled.has(doc)) return;
  styled.add(doc);
  if (doc.adoptedStyleSheets) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    doc.adoptedStyleSheets = [sheet, ...doc.adoptedStyleSheets];
    return;
  }
  // Safari before 16.4, and jsdom.
  const style = doc.createElement("style");
  style.textContent = CSS;
  doc.head.prepend(style);
}
