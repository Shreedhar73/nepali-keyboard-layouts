/**
 * Preeti key positions, the ASCII → glyph mapping of the legacy Preeti font.
 * Cross-checked against the char-map of github.com/mapmeld/preeti. Keys marked
 * `verify` disagree between published sources and should be confirmed by a
 * Preeti typist.
 *
 * Three keys are not plain characters and are handled by the engine:
 *   `l` — ि, typed BEFORE its consonant (pending ikar)
 *   `{` — reph र्, typed AFTER its syllable
 *   `m` — modifier: उ→ऊ, भ→झ, प→फ, त्र→क्र, त्त→क्त
 */
export const PREETI_IKAR_KEY = "l";
export const PREETI_REPH_KEY = "{";
export const PREETI_MODIFIER_KEY = "m";

export const PREETI: Readonly<Record<string, string>> = {
  a: "ब", b: "द", c: "अ", d: "म", e: "भ", f: "ा", g: "न", h: "ज", i: "ष्",
  j: "व", k: "प", n: "ल", o: "य", p: "उ", q: "त्र", r: "च", s: "क", t: "त",
  u: "ग", v: "ख", w: "ध", x: "ह", y: "थ", z: "श",

  // Shift gives the half form of most letters; Shift+f is not a letter.
  A: "ब्", B: "द्य", C: "ऋ", D: "म्", E: "भ्", F: "ँ", G: "न्", H: "ज्",
  I: "क्ष्", J: "व्", K: "प्", L: "ी", M: "ः", N: "ल्", O: "इ", P: "ए",
  Q: "त्त", R: "च्", S: "क्", T: "त्", U: "ग्", V: "ख्", W: "ध्", X: "ह्",
  Y: "थ्", Z: "श्",

  // The number row is letters; digits live on Shift.
  "1": "ज्ञ", "2": "द्द", "3": "घ", "4": "द्ध", "5": "छ",
  "6": "ट", "7": "ठ", "8": "ड", "9": "ढ", "0": "ण्",
  "!": "१", "@": "२", "#": "३", "$": "४", "%": "५",
  "^": "६", "&": "७", "*": "८", "(": "९", ")": "०",

  "`": "ञ", // verify
  "~": "ञ्",
  "-": "(", _: ")", "=": ".", "+": "ं",
  "[": "ृ", "]": "े", "}": "ै", "\\": "्", "|": "्र",
  ";": "स", ":": "स्", "'": "ु", '"': "ू",
  ",": ",", ".": "।", "/": "र", "?": "रु",
  "<": "?", // verify: some charts give ङ्घ
  ">": "श्र", // verify: some charts give द्र
};

/** Shift+digit keys, for `digits: "ascii"`. */
export const PREETI_SHIFTED_DIGITS: Readonly<Record<string, string>> = {
  "!": "1", "@": "2", "#": "3", "$": "4", "%": "5",
  "^": "6", "&": "7", "*": "8", "(": "9", ")": "0",
};
