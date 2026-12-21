/**
 * Nepali Traditional Unicode layout, typed in Unicode (logical) order:
 * consonant first, then ि. Derived from nepalify (ISC), see NOTICE.
 *
 * Shares many key positions with Preeti but is NOT Preeti: Shift gives full
 * letters and conjuncts rather than half forms, the number row gives digits,
 * and nothing is reordered. Use the `preeti` layout for Preeti typists.
 */
export const TRADITIONAL: Readonly<Record<string, string>> = {
  a: "ब", b: "द", c: "अ", d: "म", e: "भ", f: "ा", g: "न", h: "ज", i: "ष",
  j: "व", k: "प", l: "ि", m: "ः", n: "ल", o: "य", p: "उ", q: "त्र", r: "च",
  s: "क", t: "त", u: "ग", v: "ख", w: "ध", x: "ह", y: "थ", z: "श",

  A: "आ", B: "ौ", C: "ऋ", D: "ङ्ग", E: "ऐ", F: "ँ", G: "द्द", H: "झ",
  I: "क्ष", J: "ो", K: "फ", L: "ी", M: "ड्ड", N: "द्य", O: "इ", P: "ए",
  Q: "त्त", R: "द्व", S: "ङ्क", T: "ट्ट", U: "ऊ", V: "ॐ", W: "ड्ढ",
  X: "ह्य", Y: "ठ्ठ", Z: "क्क",

  "0": "०", "1": "१", "2": "२", "3": "३", "4": "४",
  "5": "५", "6": "६", "7": "७", "8": "८", "9": "९",

  "!": "ज्ञ", "@": "ई", "#": "घ", "$": "द्ध", "%": "छ", "^": "ट",
  "&": "ठ", "*": "ड", "(": "ढ", ")": "ण",
  "`": "ञ", "~": "॥", "-": "औ", _: "ओ", "+": "\u200C", "=": "\u200D",
  "[": "र्", "{": "ृ", "]": "े", "}": "ै", "\\": "्", "|": "ं",
  ",": "ऽ", "<": "ङ", ".": "।", ">": "श्र", "/": "र", "?": "रु",
  ";": "स", ":": "ट्ठ", "'": "ु", '"': "ू",
};
