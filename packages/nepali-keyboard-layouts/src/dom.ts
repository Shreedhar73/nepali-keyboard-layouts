import { PENDING_IKAR, applyEdit, finalize, typeKey, type LayoutId, type TypingOptions } from "./engine.ts";

type Editable = HTMLInputElement | HTMLTextAreaElement;

export interface AttachOptions extends TypingOptions {
  /**
   * The active layout, read on every keystroke so a mode switch needs no
   * re-attach. Return `null` to let keys through untouched (English).
   */
  layout: LayoutId | null | (() => LayoutId | null);
  /** Turn a leftover pending Preeti ikar into ि when the field loses focus. Default true. */
  finalizeOnBlur?: boolean;
}

/**
 * Make an `<input>` or `<textarea>` type Nepali.
 *
 * Listens to `beforeinput`, so paste, IME composition, autofill and deletion
 * pass through untouched. The new value is written through the native value
 * setter and announced with a bubbling `input` event, which is what React,
 * Vue and plain listeners all observe; a controlled React input keeps working.
 *
 * @returns a function that detaches the listeners
 */
export function attach(element: Editable, options: AttachOptions): () => void {
  const readLayout = () =>
    typeof options.layout === "function" ? options.layout() : options.layout;

  function onBeforeInput(event: Event) {
    if (!(event instanceof InputEvent)) return;
    if (event.inputType === "deleteContentBackward") return deletePendingIkar(event);
    if (event.inputType !== "insertText" || event.data == null) return;
    if (event.isComposing || !event.cancelable) return;
    const layout = readLayout();
    if (!layout) return;

    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? start;

    // `data` can hold several characters (e.g. some mobile keyboards); fold them.
    let text = element.value.slice(0, start);
    let handled = false;
    for (const key of event.data) {
      const edit = typeKey(layout, text, key, options);
      if (edit) handled = true;
      text = edit ? applyEdit(text, text.length, edit).text : text + key;
    }
    if (!handled) return;

    event.preventDefault();
    setValue(element, text + element.value.slice(end));
    element.setSelectionRange(text.length, text.length);
  }

  /** Backspace over a pending ikar removes its ZWNJ too, never leaving it stray. */
  function deletePendingIkar(event: InputEvent) {
    const start = element.selectionStart ?? 0;
    if (start !== element.selectionEnd || !event.cancelable) return;
    const before = element.value.slice(0, start);
    if (!before.endsWith(PENDING_IKAR)) return;
    event.preventDefault();
    const caret = start - PENDING_IKAR.length;
    setValue(element, element.value.slice(0, caret) + element.value.slice(start));
    element.setSelectionRange(caret, caret);
  }

  function onBlur() {
    const next = finalize(element.value);
    if (next !== element.value) setValue(element, next);
  }

  element.addEventListener("beforeinput", onBeforeInput);
  const blur = options.finalizeOnBlur !== false;
  if (blur) element.addEventListener("blur", onBlur);
  return () => {
    element.removeEventListener("beforeinput", onBeforeInput);
    if (blur) element.removeEventListener("blur", onBlur);
  };
}

/** Set the value so framework value-trackers notice, then fire `input`. */
export function setValue(element: Editable, value: string): void {
  const proto = Object.getPrototypeOf(element) as object;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(element, value);
  else element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
}
