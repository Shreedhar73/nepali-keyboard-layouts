import { keyFromEvent } from "nepali-keyboard-layouts";

import { cached, fetchSuggestions } from "./google.ts";

/** The English-letter word being typed, and what is offered for it. */
interface Active {
  start: number;
  word: string;
  options: string[];
  /** The word `options` belongs to; behind `word` while a request is running. */
  optionsFor: string;
  selected: number;
}

/** A finished word whose suggestions had not arrived yet. */
interface Waiting {
  start: number;
  word: string;
}

export interface BySound {
  /** Type text at the caret, as the on-screen keyboard does. */
  type(text: string): void;
  /** Look at the text again after it was changed from outside. */
  update(): void;
}

const DEBOUNCE_MS = 60;
const LATIN_TAIL = /[A-Za-z]+$/;
const LATIN = /[A-Za-z]/;
/** A full stop straight after Nepali text (but not a digit) is a purna viram. */
const NEPALI_BEFORE_STOP = /[\u0900-\u0963\u0970-\u097F]$/;

/**
 * Type a Nepali word the way it sounds and pick it from a list. Space or
 * punctuation takes the highlighted word, Enter takes it without a space, the
 * arrows choose and Escape keeps the English letters.
 */
export function createBySound(
  field: HTMLTextAreaElement,
  list: HTMLElement,
  handlers: { onError(failed: boolean): void },
): BySound {
  let active: Active | null = null;
  /** Start of a word Escape was pressed on: leave it alone until it ends. */
  let dismissed: number | null = null;
  let waiting: Waiting[] = [];
  let request: AbortController | null = null;
  let timer = 0;

  const ready = (a: Active) => a.optionsFor === a.word && a.options.length > 0;

  function close() {
    window.clearTimeout(timer);
    request?.abort();
    request = null;
    active = null;
    render();
  }

  /** Replace a finished word, keeping the caret where the person left it. */
  function replaceWord(start: number, word: string, next: string) {
    const { value, selectionStart, selectionEnd } = field;
    const end = start + word.length;
    let tail = value.slice(end);
    if (next !== word && tail.startsWith(".")) tail = `।${tail.slice(1)}`;
    const shift = next.length - word.length;
    const move = (at: number) => (at >= end ? at + shift : Math.min(at, start + next.length));
    field.value = value.slice(0, start) + next + tail;
    field.setSelectionRange(move(selectionStart), move(selectionEnd));
    for (const other of waiting) if (other.start > start) other.start += shift;
    if (active && active.start > start) active.start += shift;
    if (dismissed !== null && dismissed > start) dismissed += shift;
  }

  /** The word ended before its suggestions came: convert it when they do. */
  async function convertLater(start: number, word: string) {
    const entry: Waiting = { start, word };
    waiting.push(entry);
    let best: string | undefined;
    try {
      best = (await fetchSuggestions(word))[0];
      handlers.onError(false);
    } catch {
      handlers.onError(true);
    }
    const stillWanted = waiting.includes(entry);
    waiting = waiting.filter((w) => w !== entry);
    if (!best || !stillWanted) return;
    // Edited in the meantime? Then it is no longer ours to change.
    const { value } = field;
    const end = entry.start + word.length;
    if (value.slice(entry.start, end) !== word) return;
    if (LATIN.test(value[entry.start - 1] ?? "") || LATIN.test(value[end] ?? "")) return;
    replaceWord(entry.start, word, best);
    render();
  }

  function finish(a: Active, index = a.selected) {
    close();
    if (ready(a)) replaceWord(a.start, a.word, a.options[index]);
    else void convertLater(a.start, a.word);
  }

  /** Find the word at the caret and ask for suggestions. */
  function update() {
    const caret = field.selectionStart;
    const word = field.value.slice(0, caret).match(LATIN_TAIL)?.[0];
    const start = caret - (word?.length ?? 0);
    if (!word || dismissed !== start) dismissed = null;
    if (!word || dismissed === start || caret !== field.selectionEnd || LATIN.test(field.value[caret] ?? "")) {
      return close();
    }
    // Keep showing the last list until the new one arrives, so it does not flicker.
    const same = active?.start === start ? active : null;
    active = { start, word, options: same?.options ?? [], optionsFor: same?.optionsFor ?? "", selected: 0 };

    window.clearTimeout(timer);
    request?.abort();
    request = null;
    const known = cached(word);
    if (known) return show(word, known);
    render();
    timer = window.setTimeout(() => void load(word), DEBOUNCE_MS);
  }

  async function load(word: string) {
    const controller = new AbortController();
    request = controller;
    try {
      const words = await fetchSuggestions(word, controller.signal);
      handlers.onError(false);
      // A late answer to an earlier word is not shown for this one.
      if (!controller.signal.aborted) show(word, words);
    } catch {
      if (controller.signal.aborted) return;
      handlers.onError(true);
      close();
    }
  }

  function show(word: string, words: string[]) {
    if (!active || active.word !== word) return;
    active.options = [...new Set([...words, word])];
    active.optionsFor = word;
    active.selected = 0;
    render();
  }

  /** After typing: did that end the word, or continue it? */
  function typed(text: string) {
    const caret = field.selectionStart;
    if (text === "." && NEPALI_BEFORE_STOP.test(field.value.slice(0, caret - 1))) {
      field.value = `${field.value.slice(0, caret - 1)}।${field.value.slice(caret)}`;
      field.setSelectionRange(caret, caret);
    }
    const a = active;
    const ended =
      a !== null &&
      !LATIN.test(text) &&
      field.value.slice(a.start, caret - text.length) === a.word &&
      field.value.slice(caret - text.length, caret) === text;
    if (ended) finish(a);
    else update();
  }

  function type(text: string) {
    const { selectionStart: start, selectionEnd: end, value } = field;
    field.value = value.slice(0, start) + text + value.slice(end);
    field.setSelectionRange(start + text.length, start + text.length);
    typed(text);
  }

  function render() {
    const a = active;
    const open = a !== null && a.options.length > 0;
    list.hidden = !open;
    field.setAttribute("aria-expanded", String(open));
    if (!open) {
      field.removeAttribute("aria-activedescendant");
      return;
    }
    list.replaceChildren(
      ...a.options.map((option, i) => {
        const item = document.createElement("li");
        item.id = `${list.id}-${i}`;
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", String(i === a.selected));
        item.textContent = option;
        // Choosing with the mouse must not take focus from the text.
        item.addEventListener("mousedown", (e) => e.preventDefault());
        item.addEventListener("click", () => {
          if (active !== a || !ready(a)) return;
          finish(a, i);
          field.focus();
        });
        return item;
      }),
    );
    field.setAttribute("aria-activedescendant", `${list.id}-${a.selected}`);
    place(a.start);
  }

  /** Put the list under the word, using a hidden copy of the field to measure it. */
  function place(start: number) {
    const css = getComputedStyle(field);
    const copy = document.createElement("div");
    for (const name of ["font", "letter-spacing", "padding", "border", "box-sizing", "line-height"]) {
      copy.style.setProperty(name, css.getPropertyValue(name));
    }
    copy.style.cssText += `;position:absolute;visibility:hidden;top:0;left:0;white-space:pre-wrap;overflow-wrap:break-word;width:${field.offsetWidth}px`;
    copy.textContent = field.value.slice(0, start);
    const mark = document.createElement("span");
    mark.textContent = field.value.slice(start) || ".";
    copy.append(mark);
    field.parentElement!.append(copy);
    const rect = mark.getClientRects()[0];
    const origin = copy.getBoundingClientRect();
    const left = rect.left - origin.left;
    const bottom = rect.bottom - origin.top - field.scrollTop;
    copy.remove();
    list.style.left = `${Math.max(0, Math.min(left, field.offsetWidth - list.offsetWidth))}px`;
    list.style.top = `${Math.min(bottom, field.offsetHeight) + 4}px`;
  }

  field.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (active && active.options.length > 0) {
      const count = active.options.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        active.selected = (active.selected + (e.key === "ArrowDown" ? 1 : count - 1)) % count;
        return render();
      }
      if (e.key === "Enter") {
        e.preventDefault();
        return finish(active);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        dismissed = active.start;
        return close();
      }
    }
    // The physical key decides, so a Nepali system keyboard still types English letters here.
    const key = keyFromEvent(e);
    if (key !== null && key !== e.key) {
      e.preventDefault();
      type(key);
    }
  });

  field.addEventListener("input", (e) => {
    const event = e as InputEvent;
    if (event.inputType === "insertText" && event.data) return typed(event.data);
    if (event.inputType === "insertLineBreak") return typed("\n");
    // Android keyboards compose the word; a delete changes it. Look it up again.
    if (event.inputType === "insertCompositionText" || event.inputType?.startsWith("delete")) update();
    // Pasted or dropped text is not sent to Google.
    else close();
  });
  // Leaving the field, or moving the caret away, never inserts anything.
  field.addEventListener("blur", close);
  field.addEventListener("click", close);
  field.addEventListener("keyup", (e) => {
    if (active && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) close();
  });

  return { type, update };
}
