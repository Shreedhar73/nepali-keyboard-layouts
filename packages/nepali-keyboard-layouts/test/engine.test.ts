import { test } from "node:test";
import assert from "node:assert/strict";

import { PENDING_IKAR, applyEdit, backspaceWidth, convert, finalize, keyLabel, typeKey } from "../src/index.ts";

const preeti = (keys: string, digits?: "ascii") =>
  convert(keys, "preeti", digits ? { digits } : {});

test("romanized and traditional map one key to one output", () => {
  assert.equal(convert("asdf", "traditional"), "बकमा");
  assert.equal(convert("asdf", "romanized"), "ासदउ");
  // Traditional is logical order: consonant, then ि.
  assert.equal(convert("sl", "traditional"), "कि");
});

test("romanized and traditional digits follow the option", () => {
  assert.equal(convert("123", "romanized"), "१२३");
  assert.equal(convert("123", "traditional", { digits: "ascii" }), "123");
});

test("unmapped keys and existing Unicode pass through", () => {
  assert.equal(typeKey("traditional", "", " "), null);
  assert.equal(typeKey("preeti", "", " "), null);
  assert.equal(convert("नेपाल 12", "romanized", { digits: "ascii" }), "नेपाल 12");
});

test("preeti: plain words", () => {
  assert.equal(preeti("g]kfn"), "नेपाल");
  assert.equal(preeti("sfd"), "काम");
});

test("preeti: ikar is typed before its consonant", () => {
  assert.equal(preeti("ls"), "कि");
  assert.equal(preeti("dlxnf"), "महिला");
  assert.equal(preeti("ljBfno"), "विद्यालय");
  // ...and before a whole cluster: क् + त → क्ति
  assert.equal(preeti("lSt"), "क्ति");
});

test("preeti: a pending ikar is visible in the text and resolves", () => {
  assert.equal(convert("l", "preeti").length, 1); // finalize() drops the ZWNJ
  const edit = typeKey("preeti", "", "l");
  assert.deepEqual(edit, { deleteBefore: 0, insert: PENDING_IKAR });
  assert.deepEqual(typeKey("preeti", PENDING_IKAR, "s"), { deleteBefore: 2, insert: "कि" });
  assert.equal(finalize(`क${PENDING_IKAR}`), "कि");
});

test("preeti: reph is typed after its syllable", () => {
  assert.equal(preeti("sd{"), "कर्म");
  assert.equal(preeti("sfo{"), "कार्य");
  assert.equal(preeti("wd{"), "धर्म");
  assert.equal(preeti("sLlt{"), "कीर्ति");
  assert.equal(preeti("O{"), "ई");
});

test("preeti: vowels are built from parts", () => {
  assert.equal(preeti("cf"), "आ");
  assert.equal(preeti("cf]"), "ओ");
  assert.equal(preeti("cf}"), "औ");
  assert.equal(preeti("k]f"), "पो");
  assert.equal(preeti("kf]"), "पो");
  assert.equal(preeti("P]"), "ऐ");
  assert.equal(preeti("sf7df8f}+"), "काठमाडौं");
});

test("preeti: half form + f gives the full letter", () => {
  assert.equal(preeti("if"), "ष");
  assert.equal(preeti("If"), "क्ष");
  assert.equal(preeti("0f"), "ण");
  assert.equal(preeti("Sof"), "क्या");
  // inside a pending ikar
  assert.equal(preeti("l0f"), "णि");
});

test("preeti: m modifies the letter before it", () => {
  assert.equal(preeti("km"), "फ");
  assert.equal(preeti("em"), "झ");
  assert.equal(preeti("pm"), "ऊ");
  assert.equal(preeti("qm"), "क्र");
  assert.equal(preeti("Qm"), "क्त");
  assert.equal(preeti("lkm"), "फि");
  assert.equal(preeti("kfm"), "फा");
  assert.equal(preeti("sm"), "क"); // nothing to modify: m is swallowed
});

test("preeti: rakar and anusvara", () => {
  assert.equal(preeti("k|wfg"), "प्रधान");
  assert.equal(preeti("lk|"), "प्रि");
  assert.equal(preeti("x+f"), "हां");
});

test("preeti: the number row is letters, digits are on Shift", () => {
  assert.equal(preeti("5"), "छ");
  assert.equal(preeti("!@#"), "१२३");
  assert.equal(preeti("!@#", "ascii"), "123");
  assert.equal(preeti("5", "ascii"), "छ");
});

test("applyEdit replaces before the caret and keeps the tail", () => {
  assert.deepEqual(applyEdit("abXYZ", 2, { deleteBefore: 1, insert: "क" }), {
    text: "aकXYZ",
    caret: 2,
  });
  assert.deepEqual(applyEdit("abXYZ", 2, { deleteBefore: 0, insert: "-" }, 4), {
    text: "ab-Z",
    caret: 3,
  });
});

test("keyLabel", () => {
  assert.equal(keyLabel("preeti", "l"), "ि");
  assert.equal(keyLabel("preeti", "1"), "ज्ञ");
  assert.equal(keyLabel("preeti", "!", { digits: "ascii" }), "1");
  assert.equal(keyLabel("traditional", "1", { digits: "ascii" }), "1");
  assert.equal(keyLabel("romanized", "k"), "क");
});

test("preeti: a pending ikar never leaves a stray ZWNJ behind", () => {
  // A key that cannot take the ikar settles it as plain ि.
  assert.deepEqual(typeKey("preeti", PENDING_IKAR, " "), { deleteBefore: 2, insert: "ि " });
  assert.ok(!convert("l k", "preeti").includes("\u200C"));
  assert.ok(!convert("l]", "preeti").includes("\u200C"));
  // Backspace removes the pending ikar whole.
  assert.equal(backspaceWidth(`क${PENDING_IKAR}`), 2);
  assert.equal(backspaceWidth("कि"), 1);
  assert.equal(backspaceWidth(""), 0);
});

test("preeti: a vowel sign on a half form completes the letter (the f can be left off)", () => {
  // ि typed first, then a half-form key and nothing to complete it.
  assert.equal(convert("s[li", "preeti"), "कृषि");
  assert.equal(convert("s[lif", "preeti"), "कृषि");
  assert.equal(convert("Cli", "preeti"), "ऋषि");
  assert.equal(convert("kfl0", "preeti"), "पाणि");
  assert.equal(convert("s[li ", "preeti"), "कृषि ");
  // Other vowel signs on a half form.
  assert.equal(convert("i'", "preeti"), "षु");
  assert.equal(convert("if'", "preeti"), "षु");
  assert.equal(convert("I]qkf6L", "preeti"), "क्षेत्रपाटी");
  assert.equal(convert("0'", "preeti"), "णु");
  // A pending ikar settled by finalize on a half form, as on blur.
  assert.equal(finalize(`कृष्${PENDING_IKAR}`), "कृषि");
  // A half form with no vowel sign after it stays half (a conjunct).
  assert.equal(convert("lji0f'", "preeti"), "विष्णु");
  assert.equal(convert("lji0'", "preeti"), "विष्णु");
  assert.equal(convert("ljz]if0f", "preeti"), "विशेषण");
});
