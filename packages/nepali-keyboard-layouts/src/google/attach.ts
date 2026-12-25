import { setValue } from "../dom.ts";
import { keyFromEvent } from "../physical.ts";
import { cached, fetchSuggestions } from "./fetch.ts";
import { addDefaultStyle } from "./style.ts";

type Editable = HTMLInputElement | HTMLTextAreaElement;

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

export interface SuggestionOptions {
  /**
   * Whether to suggest at all, read on every keystroke so switching it needs no
   * re-attach. While it is false nothing is sent to Google. Default true.
   */
  enabled?: boolean | (() => boolean);
  /** Called with `true` when Google cannot be reached and `false` once it answers again. */
  onError?: (failed: boolean) => void;
  /** Where the list is added. Default: the dialog the field is in, else `<body>`. */
  container?: HTMLElement;
}

export interface Suggestions {
  /** Type text at the caret, for an on-screen keyboard. */
  type(text: string): void;
  /** Look at the text again after changing it from outside. */
  update(): void;
  /** Remove the list and all listeners. */
  detach(): void;
}

let lists = 0;

const DEBOUNCE_MS = 60;
const LATIN_TAIL = /[A-Za-z]+$/;
const LATIN = /[A-Za-z]/;
/** A full stop straight after Nepali text (but not a digit) is a purna viram. */
const NEPALI_BEFORE_STOP = /[\u0900-\u0963\u0970-\u097F]$/;

/**
 * Let people type a Nepali word the way it sounds (`krishi`) and pick it
 * (कृषि) from a list. Space or punctuation takes the highlighted word, Enter
 * takes it without a space, the arrows choose and Escape keeps the English
 * letters.
 *
 * **Every word typed is sent to Google.** Do not use it on fields that can hold
 * private information. Password fields are always left alone.
 */
export function attachSuggestions(field: Editable, options: SuggestionOptions = {}): Suggestions {
  const doc = field.ownerDocument;
  addDefaultStyle(doc);
  const list = doc.createElement("ul");
  list.id = `nkl-suggestions-${++lists}`;
  list.className = "nkl-suggestions";
  list.hidden = true;
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Suggestions");
  field.setAttribute("aria-autocomplete", "list");
  field.setAttribute("aria-controls", list.id);

  const enabled = () =>
    field.type !== "password" &&
    !field.readOnly &&
    (typeof options.enabled === "function" ? options.enabled() : options.enabled !== false);
  const report = (failed: boolean) => {
    if (!detached) options.onError?.(failed);
  };

  let detached = false;
  /** True while this code changes the text, so its own `input` event is not read as typing. */
  let writing = false;
  let active: Active | null = null;
  /** Start of a word Escape was pressed on: leave it alone until it ends. */
  let dismissed: number | null = null;
  let waiting: Waiting[] = [];
  let request: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const caretStart = () => field.selectionStart ?? field.value.length;
  const caretEnd = () => field.selectionEnd ?? caretStart();
  /** Change the text so that React and form libraries notice. */
  function write(value: string, start: number, end = start) {
    writing = true;
    setValue(field, value);
    writing = false;
    field.setSelectionRange(start, end);
  }

  const ready = (a: Active) => a.optionsFor === a.word && a.options.length > 0;

  function close() {
    clearTimeout(timer);
    request?.abort();
    request = null;
    active = null;
    render();
  }

  /** Replace a finished word, keeping the caret where the person left it. */
  function replaceWord(start: number, word: string, next: string) {
    const { value } = field;
    const from = caretStart();
    const to = caretEnd();
    const end = start + word.length;
    let tail = value.slice(end);
    if (next !== word && tail.startsWith(".")) tail = `।${tail.slice(1)}`;
    const shift = next.length - word.length;
    const move = (at: number) => (at >= end ? at + shift : Math.min(at, start + next.length));
    write(value.slice(0, start) + next + tail, move(from), move(to));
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
      report(false);
    } catch {
      report(true);
    }
    if (detached) return;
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
    if (!enabled()) return close();
    const caret = caretStart();
    const word = field.value.slice(0, caret).match(LATIN_TAIL)?.[0];
    const start = caret - (word?.length ?? 0);
    if (!word || dismissed !== start) dismissed = null;
    if (!word || dismissed === start || caret !== caretEnd() || LATIN.test(field.value[caret] ?? "")) {
      return close();
    }
    // Keep showing the last list until the new one arrives, so it does not flicker.
    const same = active?.start === start ? active : null;
    active = { start, word, options: same?.options ?? [], optionsFor: same?.optionsFor ?? "", selected: 0 };

    clearTimeout(timer);
    request?.abort();
    request = null;
    const known = cached(word);
    if (known) return show(word, known);
    render();
    timer = setTimeout(() => void load(word), DEBOUNCE_MS);
  }

  async function load(word: string) {
    const controller = new AbortController();
    request = controller;
    try {
      const words = await fetchSuggestions(word, controller.signal);
      report(false);
      // A late answer to an earlier word is not shown for this one.
      if (!controller.signal.aborted) show(word, words);
    } catch {
      if (controller.signal.aborted) return;
      report(true);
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
    if (!enabled()) return close();
    const caret = caretStart();
    if (text === "." && NEPALI_BEFORE_STOP.test(field.value.slice(0, caret - 1))) {
      write(`${field.value.slice(0, caret - 1)}।${field.value.slice(caret)}`, caret);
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
    const { value } = field;
    const start = caretStart();
    write(value.slice(0, start) + text + value.slice(caretEnd()), start + text.length);
    typed(text);
  }

  function render() {
    const a = active;
    const open = a !== null && a.options.length > 0;
    list.hidden = !open;
    if (!open) {
      field.removeAttribute("aria-activedescendant");
      return;
    }
    if (!list.isConnected) {
      const dialog = field.closest<HTMLElement>("dialog, [popover], [role='dialog']");
      (options.container ?? dialog ?? doc.body).append(list);
    }
    list.replaceChildren(
      ...a.options.map((option, i) => {
        const item = doc.createElement("li");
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
    const box = field.getBoundingClientRect();
    const oneLine = field.tagName === "INPUT";
    const css = getComputedStyle(field);
    const copy = doc.createElement("div");
    for (const name of ["font", "letter-spacing", "word-spacing", "text-indent", "text-align", "padding", "border", "line-height"]) {
      copy.style.setProperty(name, css.getPropertyValue(name));
    }
    copy.style.position = "fixed";
    copy.style.top = copy.style.left = "0";
    copy.style.visibility = "hidden";
    copy.style.boxSizing = "border-box";
    copy.style.width = `${field.offsetWidth}px`;
    copy.style.whiteSpace = oneLine ? "pre" : "pre-wrap";
    copy.style.overflowWrap = "break-word";
    copy.textContent = field.value.slice(0, start);
    const mark = doc.createElement("span");
    mark.textContent = field.value.slice(start) || ".";
    copy.append(mark);
    doc.body.append(copy);
    const rect = mark.getClientRects()[0];
    const origin = copy.getBoundingClientRect();
    copy.remove();

    const inside = (offset: number) => Math.max(0, Math.min(offset, box.height));
    const wordTop = box.top + (oneLine ? 0 : inside(rect.top - origin.top - field.scrollTop));
    const wordBottom = box.top + (oneLine ? box.height : inside(rect.bottom - origin.top - field.scrollTop));
    const wordLeft = box.left + rect.left - origin.left - field.scrollLeft;

    // Where (0, 0) is for the list: not the window's corner inside a transformed parent.
    list.style.left = list.style.top = "0";
    const zero = list.getBoundingClientRect();
    const right = Math.min(box.right, doc.documentElement.clientWidth) - zero.width;
    const below = wordBottom + 4;
    const above = wordTop - zero.height - 4;
    const fits = below + zero.height <= innerHeight || above < 0;
    list.style.left = `${Math.max(0, box.left, Math.min(wordLeft, right)) - zero.left}px`;
    list.style.top = `${(fits ? below : above) - zero.top}px`;
  }

  function onKeyDown(event: Event) {
    const e = event as KeyboardEvent;
    if (e.isComposing || e.defaultPrevented || !enabled()) return;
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
  }

  function onInput(event: Event) {
    if (writing) return;
    const { inputType, data } = event as InputEvent;
    if (inputType === "insertText" && data) return typed(data);
    if (inputType === "insertLineBreak") return typed("\n");
    // Android keyboards compose the word; a delete changes it. Look it up again.
    if (inputType === "insertCompositionText" || inputType?.startsWith("delete")) update();
    // Pasted or dropped text is not sent to Google.
    else close();
  }

  function onKeyUp(event: Event) {
    if (active && ["ArrowLeft", "ArrowRight", "Home", "End"].includes((event as KeyboardEvent).key)) close();
  }

  function onMove() {
    if (active && !list.hidden) place(active.start);
  }

  field.addEventListener("keydown", onKeyDown);
  field.addEventListener("input", onInput);
  field.addEventListener("keyup", onKeyUp);
  // Leaving the field, or moving the caret away, never inserts anything.
  field.addEventListener("blur", close);
  field.addEventListener("click", close);
  addEventListener("scroll", onMove, true);
  addEventListener("resize", onMove);

  return {
    type,
    update,
    detach() {
      detached = true;
      waiting = [];
      close();
      field.removeEventListener("keydown", onKeyDown);
      field.removeEventListener("input", onInput);
      field.removeEventListener("keyup", onKeyUp);
      field.removeEventListener("blur", close);
      field.removeEventListener("click", close);
      removeEventListener("scroll", onMove, true);
      removeEventListener("resize", onMove);
      field.removeAttribute("aria-autocomplete");
      field.removeAttribute("aria-controls");
      list.remove();
    },
  };
}
