import { keyLabel, type LayoutId, type TypingOptions } from "@shreedhar/nepali-keyboard-layouts";

/**
 * The keyboard from the Kagaz / Raat artboards, built from real buttons.
 * Every colour comes from CSS variables, so the theme switch only swaps
 * variables; this module only decides kinds, legends and states.
 */

type Kind = "alpha" | "mod" | "dark" | "grave" | "space";
type Finger = "p" | "r" | "m" | "i" | "t" | "n";

/** A printable key: [code, base, shift, finger]. */
type CharKey = readonly [code: string, base: string, shift: string, finger: Finger];
/** A special key: [code, label, width in units, kind]. */
type SpecialKey = readonly [code: string, label: string, w: number, kind: Kind];

const ROWS: ReadonlyArray<ReadonlyArray<CharKey | SpecialKey>> = [
  [
    ["Backquote", "`", "~", "p"], ["Digit1", "1", "!", "p"], ["Digit2", "2", "@", "r"],
    ["Digit3", "3", "#", "m"], ["Digit4", "4", "$", "i"], ["Digit5", "5", "%", "i"],
    ["Digit6", "6", "^", "i"], ["Digit7", "7", "&", "i"], ["Digit8", "8", "*", "m"],
    ["Digit9", "9", "(", "r"], ["Digit0", "0", ")", "p"], ["Minus", "-", "_", "p"],
    ["Equal", "=", "+", "p"], ["Backspace", "⌫ Back", 2, "mod"],
  ],
  [
    ["Tab", "Tab", 1.5, "mod"], ["KeyQ", "q", "Q", "p"], ["KeyW", "w", "W", "r"],
    ["KeyE", "e", "E", "m"], ["KeyR", "r", "R", "i"], ["KeyT", "t", "T", "i"],
    ["KeyY", "y", "Y", "i"], ["KeyU", "u", "U", "i"], ["KeyI", "i", "I", "m"],
    ["KeyO", "o", "O", "r"], ["KeyP", "p", "P", "p"], ["BracketLeft", "[", "{", "p"],
    ["BracketRight", "]", "}", "p"], ["Backslash", "\\", "|", "p"],
  ],
  [
    ["CapsLock", "Caps", 1.75, "mod"], ["KeyA", "a", "A", "p"], ["KeyS", "s", "S", "r"],
    ["KeyD", "d", "D", "m"], ["KeyF", "f", "F", "i"], ["KeyG", "g", "G", "i"],
    ["KeyH", "h", "H", "i"], ["KeyJ", "j", "J", "i"], ["KeyK", "k", "K", "m"],
    ["KeyL", "l", "L", "r"], ["Semicolon", ";", ":", "p"], ["Quote", "'", '"', "p"],
    ["Enter", "Enter ↵", 2.25, "dark"],
  ],
  [
    ["ShiftLeft", "Shift", 2.25, "mod"], ["KeyZ", "z", "Z", "p"], ["KeyX", "x", "X", "r"],
    ["KeyC", "c", "C", "m"], ["KeyV", "v", "V", "i"], ["KeyB", "b", "B", "i"],
    ["KeyN", "n", "N", "i"], ["KeyM", "m", "M", "i"], ["Comma", ",", "<", "m"],
    ["Period", ".", ">", "r"], ["Slash", "/", "?", "p"], ["ShiftRight", "Shift", 2.75, "mod"],
  ],
  [
    ["ControlLeft", "Ctrl", 1.25, "mod"], ["MetaLeft", "Win", 1.25, "mod"],
    ["AltLeft", "Alt", 1.25, "mod"], ["Space", "आखर", 6.25, "space"],
    ["AltRight", "Alt", 1.25, "mod"], ["Fn", "Fn", 1.25, "dark"],
    ["ContextMenu", "Menu", 1.25, "mod"], ["ControlRight", "Ctrl", 1.25, "mod"],
  ],
];

/** The backslash key is 1.5u in the artboards. */
const WIDTHS: Readonly<Record<string, number>> = { Backslash: 1.5 };
/** Home-row bumps sit on F and J. */
const BUMPS = new Set(["KeyF", "KeyJ"]);
const LEFT_HAND = new Set([
  "Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5",
  "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG",
  "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB",
]);
const FINGER_NAMES: Readonly<Record<Finger, string>> = {
  p: "little finger", r: "ring finger", m: "middle finger", i: "index finger", t: "thumb", n: "",
};

const isChar = (k: CharKey | SpecialKey): k is CharKey => typeof k[2] === "string";

/** Every printable key, for working out which key types the next letter. */
export const CHAR_KEYS: ReadonlyArray<{ code: string; base: string; shift: string }> = ROWS.flat()
  .filter(isChar)
  .map(([code, base, shift]) => ({ code, base, shift }));

/** "left ring finger" for a key code. */
export function fingerFor(code: string): string {
  if (code === "Space") return "thumb";
  const key = ROWS.flat().find((k) => k[0] === code);
  if (!key || !isChar(key)) return "";
  return `${LEFT_HAND.has(code) ? "left" : "right"} ${FINGER_NAMES[key[3]]}`;
}

export interface KeyboardHandlers {
  onKey(key: string): void;
  onBackspace(): void;
}

export interface Keyboard {
  render(layout: LayoutId | null, options: TypingOptions): void;
  setShift(on: boolean): void;
  press(code: string): void;
  release(code: string): void;
  setNext(code: string | null): void;
}

export function createKeyboard(root: HTMLElement, handlers: KeyboardHandlers): Keyboard {
  let layout: LayoutId | null = null;
  let options: TypingOptions = {};
  let shift = false;
  let sticky = false;
  let next: string | null = null;
  const buttons = new Map<string, HTMLButtonElement>();
  const timers = new Map<string, number>();

  root.className = "kb";
  root.innerHTML = `
    <div class="kb-scaler">
    <div class="kb-tilt">
      <div class="kb-case">
        <div class="kb-strip">
          <span class="kb-brand">आखर · AK–87 MECHANICAL</span>
          <span class="kb-hw" aria-hidden="true">
            <span class="kb-leds"><span class="led on"></span><span class="led"></span><span class="led"></span></span>
            <span class="kb-knob"></span>
          </span>
        </div>
        <div class="kb-plate"></div>
      </div>
    </div>
    <div class="kb-ground" aria-hidden="true"></div>
    </div>`;
  const plate = root.querySelector<HTMLElement>(".kb-plate")!;

  for (const row of ROWS) {
    const rowEl = document.createElement("div");
    rowEl.className = "kb-row";
    for (const def of row) {
      const code = def[0];
      const char = isChar(def);
      const kind: Kind = char ? (code === "Backquote" ? "grave" : "alpha") : def[3];
      const w = char ? (WIDTHS[code] ?? 1) : def[2];
      const finger: Finger = char ? def[3] : code === "Space" ? "t" : "n";

      const button = document.createElement("button");
      button.type = "button";
      button.className = `key k-${kind} f-${finger}`;
      button.style.setProperty("--w", String(w));
      button.dataset.code = code;
      button.innerHTML = `<span class="top"><span class="lat"></span><span class="dev"></span>${
        BUMPS.has(code) ? '<span class="bump" aria-hidden="true"></span>' : ""
      }<span class="finger" aria-hidden="true"></span></span>`;
      if (!char) {
        button.classList.add("k-label");
        button.querySelector(".dev")!.textContent = def[1];
      }
      // Clicking a key must not take focus from the text being typed.
      button.addEventListener("mousedown", (e) => e.preventDefault());
      button.addEventListener("click", () => {
        flash(code);
        if (char) {
          handlers.onKey(shift || sticky ? def[2] : def[1]);
          if (sticky) {
            sticky = false;
            paint();
          }
        } else if (code === "Backspace") handlers.onBackspace();
        else if (code === "Space") handlers.onKey(" ");
        else if (code === "Enter") handlers.onKey("\n");
        else if (code.startsWith("Shift") || code === "CapsLock") {
          sticky = !sticky;
          paint();
        }
      });
      buttons.set(code, button);
      rowEl.append(button);
    }
    plate.append(rowEl);
  }

  // Fit: keys keep the artboard's proportions (as tall as they are wide, up to
  // its 66px cap) and the whole board scales evenly into the space it is given.
  // Everything is measured from the page, so no size is assumed here.
  const sample = () => buttons.get("KeyQ")!;
  const scaler = root.querySelector<HTMLElement>(".kb-scaler")!;
  function fit() {
    const available = root.clientHeight;
    if (!available) return;
    scaler.style.transform = "";
    scaler.style.marginBottom = "";
    const css = getComputedStyle(root);
    const num = (name: string, fallback: number) => parseFloat(css.getPropertyValue(name)) || fallback;
    const unit = sample().offsetWidth;
    const tallest = Math.min(unit * num("--key-ratio", 1), num("--key-max", Infinity));
    const shortest = Math.min(unit * num("--key-ratio-min", 0.85), tallest);

    // Measure everything that is not a key row, then give the rows what is left.
    const probe = sample().offsetHeight;
    const chrome = scaler.offsetHeight - probe * ROWS.length;
    const keyH = Math.max(shortest, Math.min(tallest, (available - chrome) / ROWS.length));
    root.style.setProperty("--key-h", `${keyH}px`);

    // Still too tall at the shortest comfortable key: shrink the whole board evenly.
    const total = scaler.offsetHeight;
    if (total > available) {
      const scale = available / total;
      scaler.style.transform = `scale(${scale})`;
      scaler.style.marginBottom = `${total * (scale - 1)}px`;
    }
  }

  let frame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  }).observe(root);
  document.fonts?.ready.then(fit);

  function paint() {
    const shifted = shift || sticky;
    root.classList.toggle("is-shifted", shifted);
    for (const def of ROWS.flat()) {
      const button = buttons.get(def[0])!;
      if (!isChar(def)) {
        if (def[0].startsWith("Shift")) button.classList.toggle("is-on", shifted);
        continue;
      }
      const active = shifted ? def[2] : def[1];
      const typed = layout ? (keyLabel(layout, active, options) ?? active) : active.toUpperCase();
      button.querySelector(".lat")!.textContent = layout ? active.toUpperCase() : "";
      button.querySelector(".dev")!.textContent = typed;
      button.setAttribute("aria-label", layout ? `${active} types ${typed}` : active);
    }
  }

  function flash(code: string) {
    const button = buttons.get(code);
    if (!button) return;
    button.classList.add("down");
    window.clearTimeout(timers.get(code));
    timers.set(code, window.setTimeout(() => button.classList.remove("down"), 120));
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
    press(code) {
      const button = buttons.get(code);
      if (!button) return;
      window.clearTimeout(timers.get(code));
      button.classList.add("down");
    },
    release(code) {
      const button = buttons.get(code);
      if (!button) return;
      // Keep very quick taps visible for a moment.
      timers.set(code, window.setTimeout(() => button.classList.remove("down"), 60));
    },
    setNext(code) {
      if (code === next) return;
      if (next) buttons.get(next)?.classList.remove("next");
      next = code;
      if (code) buttons.get(code)?.classList.add("next");
    },
  };
}
