import { test } from "node:test";
import assert from "node:assert/strict";

import { keyFromCode, keyFromEvent, type PhysicalKeyEvent } from "../src/index.ts";

const key = (code: string, extra: Partial<PhysicalKeyEvent> = {}): PhysicalKeyEvent => ({
  code,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...extra,
});

test("keyFromCode gives the US-QWERTY character for a physical key", () => {
  assert.equal(keyFromCode("KeyS", false), "s");
  assert.equal(keyFromCode("KeyS", true), "S");
  assert.equal(keyFromCode("KeyS", false, true), "S"); // Caps Lock
  assert.equal(keyFromCode("KeyS", true, true), "s"); // Shift undoes Caps Lock
  assert.equal(keyFromCode("Digit5", false), "5");
  assert.equal(keyFromCode("Digit5", true), "%");
  assert.equal(keyFromCode("Digit5", false, true), "5"); // Caps Lock leaves digits alone
  assert.equal(keyFromCode("BracketLeft", true), "{");
  assert.equal(keyFromCode("Quote", false), "'");
  assert.equal(keyFromCode("Space", false), null);
  assert.equal(keyFromCode("Enter", false), null);
  assert.equal(keyFromCode("Numpad5", false), null);
});

test("keyFromEvent ignores what the OS layout produced and reads the physical key", () => {
  // Windows set to Nepali: the browser reports key "क", the physical key is still KeyS.
  assert.equal(keyFromEvent(key("KeyS", { key: "क" })), "s");
  assert.equal(keyFromEvent(key("KeyL", { key: "ि" })), "l");
});

test("keyFromEvent leaves shortcuts, IME and mobile keys alone", () => {
  assert.equal(keyFromEvent(key("KeyC", { ctrlKey: true })), null);
  assert.equal(keyFromEvent(key("KeyV", { metaKey: true })), null);
  assert.equal(keyFromEvent(key("KeyQ", { altKey: true })), null); // includes AltGr
  assert.equal(keyFromEvent(key("KeyA", { isComposing: true })), null);
  assert.equal(keyFromEvent(key("KeyA", { keyCode: 229 })), null);
  assert.equal(keyFromEvent(key("", { key: "Unidentified" })), null); // mobile
});

test("keyFromEvent trusts the reported key when it is one this physical key can make", () => {
  // Synthetic or on-screen keyboards can report "L" without shiftKey.
  assert.equal(keyFromEvent(key("KeyL", { key: "L" })), "L");
  assert.equal(keyFromEvent(key("Digit5", { key: "%" })), "%");
  assert.equal(keyFromEvent(key("KeyS", { key: "s", shiftKey: true })), "s");
});

test("keyFromEvent reads Caps Lock from the event", () => {
  const caps = { getModifierState: (k: string) => k === "CapsLock" };
  assert.equal(keyFromEvent(key("KeyS", caps)), "S");
});
