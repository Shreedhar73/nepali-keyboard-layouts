import { ROMANIZED } from "./layouts/romanized.ts";
import { TRADITIONAL } from "./layouts/traditional.ts";
import {
  PREETI,
  PREETI_IKAR_KEY,
  PREETI_MODIFIER_KEY,
  PREETI_REPH_KEY,
  PREETI_SHIFTED_DIGITS,
} from "./layouts/preeti.ts";

export type LayoutId = "romanized" | "traditional" | "preeti";

export const LAYOUTS: readonly LayoutId[] = ["romanized", "traditional", "preeti"];

export interface TypingOptions {
  /**
   * What digit keys produce. `"devanagari"` (default) follows the layout;
   * `"ascii"` keeps 0–9 as ASCII, for fields a backend parses as numbers.
   * In Preeti the digits are on Shift, so `ascii` turns Shift+1…0 into 1…0
   * while the unshifted number row keeps its letters.
   */
  digits?: "devanagari" | "ascii";
}

/** Replace `deleteBefore` code units before the caret with `insert`. */
export interface Edit {
  deleteBefore: number;
  insert: string;
}

const HALANT = "\u094D";
const IKAR = "\u093F";
const ZWNJ = "\u200C";

/**
 * A Preeti ikar waiting for its consonant, stored in the text itself as
 * ZWNJ + ि. The ZWNJ keeps ि from fusing with the previous letter while it
 * waits. Keeping the state in the text means a pure function can resolve it,
 * and a caret move or reload cannot desynchronise it. `finalize()` turns a
 * pending ikar that was never resolved into a plain ि.
 */
export const PENDING_IKAR = ZWNJ + IKAR;

const CONSONANT = "[\u0915-\u0939\u0958-\u095F]";
const MATRA = "[\u093E-\u094C\u0962\u0963]";
const SIGN = "[\u0901-\u0903]";
const IS_CONSONANT = new RegExp(`^${CONSONANT}`);
const IS_MATRA = new RegExp(`^${MATRA}$`);
const IS_SIGN = /^[\u0901\u0902]$/; // ँ ं: typed before a matra, belong after it
const SYLLABLE_AT_END = new RegExp(
  `(?:${CONSONANT}${HALANT})*${CONSONANT}(?:${MATRA}|${SIGN})*$`,
);
const TRAILING_MARKS = new RegExp(`(?:${MATRA}|${SIGN})*$`);
const IS_VOWEL_SIGN = new RegExp(`^(?:${MATRA}|${SIGN})$`);
const HALF_AT_END = new RegExp(`${CONSONANT}${HALANT}$`);
const HALF_BEFORE_PENDING = new RegExp(`(${CONSONANT})${HALANT}${PENDING_IKAR}`, "g");

/**
 * Preeti types some letters as a half form plus the ा bar (`if` → ष), but
 * typists often leave the bar off before a vowel sign (`s[li` for कृषि,
 * `i'` for षु). A vowel sign never follows a virama in real text, so a vowel
 * sign landing on a half form completes the letter: ष् + ि → षि.
 */
const halfWidth = (text: string) => (HALF_AT_END.test(text) ? 1 : 0);
const ASCII_DIGIT = /^[0-9]$/;

/** Preeti builds vowels from parts; each pair collapses into one character. */
const COMPOSE: Readonly<Record<string, string>> = {
  "अा": "आ",
  "आे": "ओ",
  "आै": "औ",
  "ाे": "ो",
  "ाै": "ौ",
  "ेा": "ो",
  "ैा": "ौ",
  "एे": "ऐ",
};

/** The Preeti `m` key reshapes the letter before it. Longest first. */
const MODIFY: ReadonlyArray<readonly [string, string]> = [
  ["त्र", "क्र"],
  ["त्त", "क्त"],
  ["उ", "ऊ"],
  ["भ", "झ"],
  ["प", "फ"],
];

const MAPS: Record<Exclude<LayoutId, "preeti">, Readonly<Record<string, string>>> = {
  romanized: ROMANIZED,
  traditional: TRADITIONAL,
};

/**
 * Work out what one keystroke does.
 *
 * @param beforeCaret text before the caret (only its tail matters)
 * @param key a single typed character, e.g. `KeyboardEvent.key` or
 *            `InputEvent.data`
 * @returns the edit to apply, or `null` when the key is not handled and
 *          should be inserted as typed
 */
export function typeKey(
  layout: LayoutId,
  beforeCaret: string,
  key: string,
  options: TypingOptions = {},
): Edit | null {
  if (layout === "preeti") return preetiKey(beforeCaret, key, options);

  if (options.digits === "ascii" && ASCII_DIGIT.test(key)) return null;
  const out = MAPS[layout][key];
  if (out === undefined || out === key) return null;
  return { deleteBefore: 0, insert: out };
}

function preetiKey(before: string, key: string, options: TypingOptions): Edit | null {
  if (key === PREETI_IKAR_KEY) return { deleteBefore: 0, insert: PENDING_IKAR };
  if (key === PREETI_REPH_KEY) return reph(before);
  if (key === PREETI_MODIFIER_KEY) return modify(before);

  const mapped =
    options.digits === "ascii" && key in PREETI_SHIFTED_DIGITS
      ? PREETI_SHIFTED_DIGITS[key]
      : PREETI[key];
  const pending = before.endsWith(PENDING_IKAR);
  if (mapped === undefined) {
    // A key that can't take the ikar (space, Enter, …) settles it as plain ि,
    // so no invisible ZWNJ is ever left behind in the text.
    if (!pending) return null;
    const body = before.slice(0, -PENDING_IKAR.length);
    return { deleteBefore: PENDING_IKAR.length + halfWidth(body), insert: IKAR + key };
  }
  const out = mapped;

  if (pending) {
    const body = before.slice(0, -PENDING_IKAR.length);
    // `0f` style full form inside a pending cluster: ण् + ा → ण, then ि.
    if (out === "ा" && body.endsWith(HALANT)) {
      return { deleteBefore: PENDING_IKAR.length + 1, insert: IKAR };
    }
    // A letter, or a rakar/halant joining the cluster, goes before the ikar.
    const joinsCluster = out.startsWith(HALANT) && IS_CONSONANT.test(body.slice(-1));
    if (IS_CONSONANT.test(out) || joinsCluster) {
      const stillOpen = out.endsWith(HALANT);
      return {
        deleteBefore: PENDING_IKAR.length,
        insert: out + (stillOpen ? PENDING_IKAR : IKAR),
      };
    }
    // Anything else (a vowel sign, punctuation) settles the ikar first.
    return { deleteBefore: PENDING_IKAR.length + halfWidth(body), insert: IKAR + out };
  }

  const last = before.slice(-1);

  // Rakar/halant after an ikar that already resolved still joins its cluster
  // (l k | → प्रि): ि then ् is never valid Unicode, so this is unambiguous.
  if (last === IKAR && out.startsWith(HALANT) && IS_CONSONANT.test(before.slice(-2, -1))) {
    return {
      deleteBefore: 1,
      insert: out + (out.endsWith(HALANT) ? PENDING_IKAR : IKAR),
    };
  }

  // Half form + ा is the full letter: ष् + ा → ष, क्ष् + ा → क्ष.
  if (out === "ा" && last === HALANT) return { deleteBefore: 1, insert: "" };

  // Any other vowel sign on a half form completes the letter: ष् + ु → षु.
  if (IS_VOWEL_SIGN.test(out) && halfWidth(before)) return { deleteBefore: 1, insert: out };

  const composed = COMPOSE[last + out];
  if (composed) return { deleteBefore: 1, insert: composed };

  // ं/ँ typed before a matra: put the matra first, composing if it can.
  if (IS_SIGN.test(last) && IS_MATRA.test(out)) {
    const prev = before.slice(-2, -1);
    const merged = COMPOSE[prev + out];
    return merged
      ? { deleteBefore: 2, insert: merged + last }
      : { deleteBefore: 1, insert: out + last };
  }

  return out === key ? null : { deleteBefore: 0, insert: out };
}

/** `{` typed after a syllable puts र् in front of it. */
function reph(before: string): Edit {
  if (before.endsWith("इ")) return { deleteBefore: 1, insert: "ई" };
  const match = SYLLABLE_AT_END.exec(before);
  if (!match) return { deleteBefore: 0, insert: "र" + HALANT };
  return { deleteBefore: match[0].length, insert: "र" + HALANT + match[0] };
}

/** `m` reshapes the letter before it, past any vowel signs or pending ikar. */
function modify(before: string): Edit {
  let tail = "";
  let core = before;
  if (core.endsWith(PENDING_IKAR)) {
    tail = PENDING_IKAR;
    core = core.slice(0, -tail.length);
  }
  const marks = TRAILING_MARKS.exec(core)?.[0] ?? "";
  tail = marks + tail;
  core = core.slice(0, core.length - marks.length);
  const halant = core.endsWith(HALANT) ? HALANT : "";
  core = core.slice(0, core.length - halant.length);

  for (const [from, to] of MODIFY) {
    if (core.endsWith(from)) {
      const replaced = from + halant + tail;
      return { deleteBefore: replaced.length, insert: to + halant + tail };
    }
  }
  return { deleteBefore: 0, insert: "" };
}

/** Apply an edit to a string at a caret; returns the new text and caret. */
export function applyEdit(
  text: string,
  caret: number,
  edit: Edit,
  selectionEnd: number = caret,
): { text: string; caret: number } {
  const start = Math.max(0, caret - edit.deleteBefore);
  return {
    text: text.slice(0, start) + edit.insert + text.slice(selectionEnd),
    caret: start + edit.insert.length,
  };
}

/**
 * How many code units Backspace should remove before the caret: a pending
 * ikar (ZWNJ + ि) is one visible thing and goes as a whole, so no stray ZWNJ
 * is left. Everything else is the browser's normal one-unit delete.
 */
export function backspaceWidth(beforeCaret: string): number {
  if (beforeCaret.endsWith(PENDING_IKAR)) return PENDING_IKAR.length;
  return beforeCaret.length > 0 ? 1 : 0;
}

/** Turn any unresolved pending ikar into a plain ि. */
export function finalize(text: string): string {
  return text.replace(HALF_BEFORE_PENDING, `$1${IKAR}`).split(PENDING_IKAR).join(IKAR);
}

/**
 * Type a whole string of keys. With `preeti` this is also a converter for
 * legacy Preeti-font text: paste the ASCII and get Unicode back.
 */
export function convert(keys: string, layout: LayoutId, options: TypingOptions = {}): string {
  let text = "";
  for (const key of keys) {
    const edit = typeKey(layout, text, key, options);
    text = edit ? applyEdit(text, text.length, edit).text : text + key;
  }
  return finalize(text);
}

const PREETI_LABELS: Readonly<Record<string, string>> = {
  [PREETI_IKAR_KEY]: "ि",
  [PREETI_REPH_KEY]: "र्",
  [PREETI_MODIFIER_KEY]: "m",
};

/** What a key shows on an on-screen keyboard; `undefined` if unmapped. */
export function keyLabel(
  layout: LayoutId,
  key: string,
  options: TypingOptions = {},
): string | undefined {
  if (layout === "preeti") {
    if (key in PREETI_LABELS) return PREETI_LABELS[key];
    if (options.digits === "ascii" && key in PREETI_SHIFTED_DIGITS) {
      return PREETI_SHIFTED_DIGITS[key];
    }
    return PREETI[key];
  }
  if (options.digits === "ascii" && ASCII_DIGIT.test(key)) return key;
  return MAPS[layout][key];
}

/** Keys with special behaviour, for keyboard tooltips. */
export const PREETI_SPECIAL_KEYS: Readonly<Record<string, string>> = {
  [PREETI_IKAR_KEY]: "ि — type before its letter: l s → कि",
  [PREETI_REPH_KEY]: "reph र् — type after its syllable: s d { → कर्म",
  [PREETI_MODIFIER_KEY]: "modifier: प→फ, भ→झ, उ→ऊ, त्र→क्र, त्त→क्त",
};
