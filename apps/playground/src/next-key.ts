import {
  PENDING_IKAR,
  applyEdit,
  finalize,
  typeKey,
  type LayoutId,
  type TypingOptions,
} from "@shreedhar/nepali-keyboard-layouts";

import { CHAR_KEYS } from "./keyboard.ts";

export interface NextKey {
  code: string;
  key: string;
  shift: boolean;
}

/** The typed text as the reader sees it: a waiting Preeti ikar is not there yet. */
export function settled(value: string): string {
  return finalize(value.endsWith(PENDING_IKAR) ? value.slice(0, -PENDING_IKAR.length) : value);
}

const CANDIDATES: ReadonlyArray<NextKey> = [
  ...CHAR_KEYS.flatMap(({ code, base, shift }) => [
    { code, key: base, shift: false },
    { code, key: shift, shift: true },
  ]),
  { code: "Space", key: " ", shift: false },
];

function type(layout: LayoutId | null, value: string, key: string, options: TypingOptions) {
  const edit = layout ? typeKey(layout, value, key, options) : null;
  return applyEdit(value, value.length, edit ?? { deleteBefore: 0, insert: key }).text;
}

/**
 * Which key to press next to keep typing `target`. Tries every key through the
 * real engine, so it follows each layout's rules, including Preeti's order
 * (ि before its letter, reph after the syllable, vowels from parts), where
 * the right key may only make sense one keystroke later.
 */
export function nextKey(
  layout: LayoutId | null,
  value: string,
  target: string,
  options: TypingOptions,
): NextKey | null {
  const typed = settled(value);
  if (typed === target) return null;
  // Progress counts from what already matches, so a Preeti vowel built in
  // parts (अ, then आ, then ओ) is not mistaken for an error halfway.
  let base = 0;
  while (base < typed.length && typed[base] === target[base]) base++;
  const BACKSPACE: NextKey = { code: "Backspace", key: "Backspace", shift: false };

  const gain = (text: string) => {
    const s = settled(text);
    return target.startsWith(s) ? s.length - base : -1;
  };

  // Score each key by the best progress it allows within two strokes, so a
  // Preeti ikar (l) beats a consonant that would type the letters out of order.
  // Keys whose result can't lead back onto the target are skipped early.
  const promising = (text: string) => {
    const s = settled(text);
    return target.startsWith(s.slice(0, Math.max(base, s.length - 2)));
  };
  let best: NextKey | null = null;
  let bestScore = 0;
  let bestNow = -1;
  for (const c of CANDIDATES) {
    const first = type(layout, value, c.key, options);
    if (!promising(first)) continue;
    const now = gain(first);
    let score = now;
    for (const d of CANDIDATES) {
      score = Math.max(score, gain(type(layout, first, d.key, options)));
    }
    const better =
      score > bestScore ||
      (score === bestScore && score > 0 && (now > bestNow || (now === bestNow && best?.shift && !c.shift)));
    if (better) {
      best = c;
      bestScore = score;
      bestNow = now;
    }
  }
  if (best) return best;
  if (typed.length > base) return BACKSPACE;

  // Three strokes, only when nothing shorter works: Preeti's ओ is c f ].
  for (const c of CANDIDATES) {
    const first = type(layout, value, c.key, options);
    if (!promising(first)) continue;
    for (const d of CANDIDATES) {
      const second = type(layout, first, d.key, options);
      if (!promising(second)) continue;
      for (const e of CANDIDATES) {
        if (gain(type(layout, second, e.key, options)) > 0) return c;
      }
    }
  }
  return null;
}
