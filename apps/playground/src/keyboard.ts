import {
  PREETI_SPECIAL_KEYS,
  keyLabel,
  type LayoutId,
  type TypingOptions,
} from "@shreedhar/nepali-keyboard-layouts";

/** US QWERTY: [event.code, base key, shifted key]. */
export type KeyDef = readonly [code: string, base: string, shift: string];
export type Special = readonly [code: string, label: string, grow: number];

export const ROWS: ReadonlyArray<ReadonlyArray<KeyDef | Special>> = [
  [
    ["Backquote", "`", "~"], ["Digit1", "1", "!"], ["Digit2", "2", "@"],
    ["Digit3", "3", "#"], ["Digit4", "4", "$"], ["Digit5", "5", "%"],
    ["Digit6", "6", "^"], ["Digit7", "7", "&"], ["Digit8", "8", "*"],
    ["Digit9", "9", "("], ["Digit0", "0", ")"], ["Minus", "-", "_"],
    ["Equal", "=", "+"], ["Backspace", "⌫", 2],
  ],
  [
    ["Tab", "Tab", 1.5], ["KeyQ", "q", "Q"], ["KeyW", "w", "W"], ["KeyE", "e", "E"],
    ["KeyR", "r", "R"], ["KeyT", "t", "T"], ["KeyY", "y", "Y"], ["KeyU", "u", "U"],
    ["KeyI", "i", "I"], ["KeyO", "o", "O"], ["KeyP", "p", "P"],
    ["BracketLeft", "[", "{"], ["BracketRight", "]", "}"], ["Backslash", "\\", "|"],
  ],
  [
    ["CapsLock", "Caps", 1.8], ["KeyA", "a", "A"], ["KeyS", "s", "S"], ["KeyD", "d", "D"],
    ["KeyF", "f", "F"], ["KeyG", "g", "G"], ["KeyH", "h", "H"], ["KeyJ", "j", "J"],
    ["KeyK", "k", "K"], ["KeyL", "l", "L"], ["Semicolon", ";", ":"],
    ["Quote", "'", '"'], ["Enter", "Enter", 2.2],
  ],
  [
    ["ShiftLeft", "Shift", 2.4], ["KeyZ", "z", "Z"], ["KeyX", "x", "X"], ["KeyC", "c", "C"],
    ["KeyV", "v", "V"], ["KeyB", "b", "B"], ["KeyN", "n", "N"], ["KeyM", "m", "M"],
    ["Comma", ",", "<"], ["Period", ".", ">"], ["Slash", "/", "?"], ["ShiftRight", "Shift", 2.4],
  ],
  [["Space", "", 8]],
];

export const isSpecial = (k: KeyDef | Special): k is Special => typeof k[2] === "number";

export interface KeyboardHandlers {
  /** A printable key was clicked; `key` is the ASCII key that was "pressed". */
  onKey(key: string): void;
  onBackspace(): void;
}

export interface Keyboard {
  render(layout: LayoutId | null, options: TypingOptions): void;
  setShift(on: boolean): void;
  flash(code: string): void;
}

export function createKeyboard(root: HTMLElement, handlers: KeyboardHandlers): Keyboard {
  let shift = false;
  let stickyShift = false;
  let layout: LayoutId | null = null;
  let options: TypingOptions = {};
  const keys = new Map<string, HTMLButtonElement>();

  root.classList.add("keyboard");
  root.replaceChildren(
    ...ROWS.map((row) => {
      const rowEl = document.createElement("div");
      rowEl.className = "kb-row";
      for (const def of row) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "kb-key";
        button.dataset.code = def[0];
        // Keep focus in the text field while clicking keys.
        button.addEventListener("mousedown", (e) => e.preventDefault());
        if (isSpecial(def)) {
          button.classList.add("kb-special");
          button.style.flexGrow = String(def[2]);
          button.textContent = def[1];
          if (def[0] === "Space") button.classList.add("kb-space");
          button.addEventListener("click", () => {
            if (def[0] === "Backspace") handlers.onBackspace();
            else if (def[0] === "Space") handlers.onKey(" ");
            else if (def[0] === "Enter") handlers.onKey("\n");
            else if (def[0].startsWith("Shift") || def[0] === "CapsLock") {
              stickyShift = !stickyShift;
              paint();
            }
          });
        } else {
          button.addEventListener("click", () => {
            handlers.onKey(shift || stickyShift ? def[2] : def[1]);
            if (stickyShift) {
              stickyShift = false;
              paint();
            }
          });
        }
        button.addEventListener("animationend", () => button.classList.remove("is-pressed"));
        keys.set(def[0], button);
        rowEl.append(button);
      }
      return rowEl;
    }),
  );

  function label(key: string): string {
    if (!layout) return key;
    return keyLabel(layout, key, options) ?? key;
  }

  function paint() {
    const shifted = shift || stickyShift;
    root.classList.toggle("is-shifted", shifted);
    for (const row of ROWS) {
      for (const def of row) {
        if (isSpecial(def)) {
          if (def[0].startsWith("Shift")) keys.get(def[0])!.classList.toggle("is-on", shifted);
          continue;
        }
        const button = keys.get(def[0])!;
        const active = shifted ? def[2] : def[1];
        const other = shifted ? def[1] : def[2];
        const special = layout === "preeti" ? PREETI_SPECIAL_KEYS[active] : undefined;
        const legend = (cls: string, text: string) => {
          const el = document.createElement("span");
          el.className = cls;
          el.textContent = text;
          return el;
        };
        const typed = label(active);
        button.replaceChildren(
          legend("cap-key", active),
          legend("cap-main", typed),
          legend("cap-alt", layout ? label(other) : ""),
        );
        button.classList.toggle("is-latin", typed === active);
        button.classList.toggle("is-special-key", Boolean(special));
        button.title = special ?? `${active} → ${label(active)}`;
      }
    }
  }

  return {
    render(nextLayout, nextOptions) {
      layout = nextLayout;
      options = nextOptions;
      paint();
    },
    setShift(on) {
      if (on === shift) return;
      shift = on;
      paint();
    },
    flash(code) {
      const button = keys.get(code);
      if (!button) return;
      button.classList.remove("is-pressed");
      void button.offsetWidth;
      button.classList.add("is-pressed");
      window.setTimeout(() => button.classList.remove("is-pressed"), 300);
    },
  };
}
