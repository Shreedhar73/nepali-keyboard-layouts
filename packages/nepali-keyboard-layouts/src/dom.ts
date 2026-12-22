import { PENDING_IKAR, applyEdit, finalize, typeKey, type LayoutId, type TypingOptions } from "./engine.ts";
import { keyFromEvent } from "./physical.ts";

type Editable = HTMLInputElement | HTMLTextAreaElement;

export interface AttachOptions extends TypingOptions {
  /**
   * The active layout, read on every keystroke so a mode switch needs no
   * re-attach. Return `null` to let keys through untouched (English).
   */
  layout: LayoutId | null | (() => LayoutId | null);
  /** Turn a leftover pending Preeti ikar into ि when the field loses focus. Default true. */
  finalizeOnBlur?: boolean;
  /**
   * Read the physical key (`KeyboardEvent.code`) so the typing is the same
   * whatever keyboard layout the operating system has selected: `S` is क in
   * Preeti even when Windows is set to Nepali. Default true. Keys without a
   * physical code (most mobile keyboards) still go through `beforeinput`.
   */
  physicalKeys?: boolean;
}

/**
 * Make an `<input>` or `<textarea>` type Nepali.
 *
 * Reads the physical key on `keydown` (see `physicalKeys`), and `beforeinput`
 * for everything else, so paste, IME composition, autofill and deletion pass
 * through untouched. The new value is written through the native value
 * setter and announced with a bubbling `input` event, which is what React,
 * Vue and plain listeners all observe; a controlled React input keeps working.
 *
 * @returns a function that detaches the listeners
 */
export function attach(element: Editable, options: AttachOptions): () => void {
  const readLayout = () =>
    typeof options.layout === "function" ? options.layout() : options.layout;

  /** Type `keys` at the caret; returns false when no key was handled. */
  function typeAtCaret(layout: LayoutId, keys: string, insertUnhandled: boolean): boolean {
    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? start;
    // `keys` can hold several characters (e.g. some mobile keyboards); fold them.
    let text = element.value.slice(0, start);
    let handled = false;
    for (const key of keys) {
      const edit = typeKey(layout, text, key, options);
      if (edit) handled = true;
      text = edit ? applyEdit(text, text.length, edit).text : text + key;
    }
    if (!handled && !insertUnhandled) return false;
    setValue(element, text + element.value.slice(end));
    element.setSelectionRange(text.length, text.length);
    return true;
  }

  function onKeyDown(event: Event) {
    if (!(event instanceof KeyboardEvent) || event.defaultPrevented) return;
    const layout = readLayout();
    if (!layout) return;
    const key = keyFromEvent(event);
    if (key == null) return;
    // The physical key decides, not the OS layout: insert even unmapped keys
    // as their US character, or a Nepali system layout would leak through.
    event.preventDefault();
    typeAtCaret(layout, key, true);
  }

  function onBeforeInput(event: Event) {
    if (!(event instanceof InputEvent)) return;
    if (event.inputType === "deleteContentBackward") return deletePendingIkar(event);
    if (event.inputType !== "insertText" || event.data == null) return;
    if (event.isComposing || !event.cancelable) return;
    const layout = readLayout();
    if (!layout) return;

    if (typeAtCaret(layout, event.data, false)) event.preventDefault();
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

  const physical = options.physicalKeys !== false;
  if (physical) element.addEventListener("keydown", onKeyDown);
  element.addEventListener("beforeinput", onBeforeInput);
  const blur = options.finalizeOnBlur !== false;
  if (blur) element.addEventListener("blur", onBlur);
  return () => {
    if (physical) element.removeEventListener("keydown", onKeyDown);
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
