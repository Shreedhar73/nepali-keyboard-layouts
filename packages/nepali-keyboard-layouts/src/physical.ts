/**
 * Physical keys, independent of the operating system's keyboard layout.
 *
 * Every layout in this library is defined on US-QWERTY characters (`s` is क in
 * Preeti, `k` is क in Romanized). If the typist has a Nepali layout selected in
 * Windows or macOS, the browser's `key` / `InputEvent.data` is already
 * Devanagari and would never match. `KeyboardEvent.code` names the physical
 * key instead (`KeyS`), so reading it makes the library work the same whatever
 * system layout is active.
 */

/** Unshifted and shifted US-QWERTY character for each physical key code. */
const US_KEYS: Readonly<Record<string, readonly [string, string]>> = {
  Backquote: ["`", "~"],
  Digit1: ["1", "!"],
  Digit2: ["2", "@"],
  Digit3: ["3", "#"],
  Digit4: ["4", "$"],
  Digit5: ["5", "%"],
  Digit6: ["6", "^"],
  Digit7: ["7", "&"],
  Digit8: ["8", "*"],
  Digit9: ["9", "("],
  Digit0: ["0", ")"],
  Minus: ["-", "_"],
  Equal: ["=", "+"],
  BracketLeft: ["[", "{"],
  BracketRight: ["]", "}"],
  Backslash: ["\\", "|"],
  IntlBackslash: ["\\", "|"],
  Semicolon: [";", ":"],
  Quote: ["'", '"'],
  Comma: [",", "<"],
  Period: [".", ">"],
  Slash: ["/", "?"],
};

/** The parts of a `KeyboardEvent` this module reads. */
export interface PhysicalKeyEvent {
  code: string;
  key?: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
  keyCode?: number;
  getModifierState?: (key: string) => boolean;
}

/**
 * The US-QWERTY character for a physical key, or `null` when the key is not a
 * typing key this library should take over: shortcuts (Ctrl, Cmd, Alt, AltGr),
 * IME composition, and keys with no physical code (most mobile keyboards),
 * which are left to `beforeinput`.
 *
 * Letters follow Shift and Caps Lock like a US keyboard; other keys follow Shift.
 */
export function keyFromCode(code: string, shift: boolean, capsLock = false): string | null {
  const pair = usPair(code);
  if (!pair) return null;
  const upper = code.startsWith("Key") ? shift !== capsLock : shift;
  return pair[upper ? 1 : 0];
}

function usPair(code: string): readonly [string, string] | undefined {
  if (/^Key[A-Z]$/.test(code)) return [code.slice(3).toLowerCase(), code.slice(3)];
  return US_KEYS[code];
}

/** {@link keyFromCode} for a keyboard event, with the safety checks applied. */
export function keyFromEvent(event: PhysicalKeyEvent): string | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.isComposing || event.keyCode === 229 || event.key === "Process") return null;
  const pair = usPair(event.code);
  if (!pair) return null;
  // The system layout already gave one of this key's US characters: trust it
  // (it knows Shift and Caps Lock best, and synthetic events may omit them).
  if (event.key === pair[0] || event.key === pair[1]) return event.key;
  // Anything else (Devanagari from a Nepali layout, a dead key, …): the
  // physical key decides.
  const caps = event.getModifierState?.("CapsLock") ?? false;
  return keyFromCode(event.code, event.shiftKey, caps);
}
