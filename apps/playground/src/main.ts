import "./style.css";

import {
  applyEdit,
  attach,
  backspaceWidth,
  convert,
  finalize,
  setValue,
  typeKey,
  type LayoutId,
  type TypingOptions,
} from "@shreedhar/nepali-keyboard-layouts";

import { createKeyboard, fingerFor } from "./keyboard.ts";
import { nextKey, settled } from "./next-key.ts";
import { SAMPLES } from "./samples.ts";

type Mode = LayoutId | "english";
type Theme = "light" | "dark";

const MODES: ReadonlyArray<{ id: Mode; name: string }> = [
  { id: "traditional", name: "Traditional" },
  { id: "preeti", name: "Preeti" },
  { id: "romanized", name: "Romanized" },
  { id: "english", name: "English" },
];

// ---- saved preferences -------------------------------------------------------

const STORAGE_KEY = "nkl-playground";
const THEME_KEY = "akhar-theme";
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { mode?: Mode; asciiDigits?: boolean };
  } catch {
    return {};
  }
})();

const state = {
  mode: (MODES.some((m) => m.id === saved.mode) ? saved.mode : "traditional") as Mode,
  asciiDigits: saved.asciiDigits ?? false,
  tab: "practice" as "practice" | "write" | "convert",
  sample: 0,
  startedAt: 0,
  finishedAt: 0,
};

const layout = (): LayoutId | null => (state.mode === "english" ? null : state.mode);
const options = (): TypingOptions => ({ digits: state.asciiDigits ? "ascii" : "devanagari" });

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode: state.mode, asciiDigits: state.asciiDigits }));
  } catch {
    /* storage unavailable: the preference just does not persist */
  }
}

// ---- theme: system by default, the person's choice once they make one ---------

const systemDark = matchMedia("(prefers-color-scheme: dark)");
function storedTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}
function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const button = document.querySelector<HTMLButtonElement>("#theme");
  if (button) {
    button.setAttribute("aria-pressed", String(theme === "dark"));
    button.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }
}
const currentTheme = (): Theme => storedTheme() ?? (systemDark.matches ? "dark" : "light");
applyTheme(currentTheme());
systemDark.addEventListener("change", () => {
  if (!storedTheme()) applyTheme(currentTheme());
});

// ---- markup -------------------------------------------------------------------

const SUN = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" class="i-sun"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>`;
const MOON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="i-moon"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path></svg>`;

document.querySelector("#app")!.innerHTML = `
  <h1 class="sr-only">आखर · Nepali keyboard</h1>
  <header class="toolbar">
    <nav class="tabs" role="tablist" aria-label="Screens">
      <button role="tab" data-tab="practice">अभ्यास<span class="en"> · Practice</span></button>
      <button role="tab" data-tab="write">लेखन<span class="en"> · Write</span></button>
      <button role="tab" data-tab="convert">रूपान्तरण<span class="en"> · Convert</span></button>
    </nav>
    <div class="tools">
      <div class="modes" role="radiogroup" aria-label="Keyboard layout" id="modes"></div>
      <label class="digits"><input type="checkbox" id="ascii" /> ASCII 0–9</label>
      <button type="button" id="theme" class="theme">${SUN}${MOON}</button>
    </div>
  </header>


  <main class="stage">
    <section class="panel practice" data-panel="practice">
      <div class="lesson" id="lesson">
        <div class="lesson-head">
          <span class="chip">वाक्य <span id="lesson-no">१</span></span>
          <span id="lesson-label"></span>
          <span class="shortcuts">Esc restart · Enter next · Ctrl+Space layout</span>
        </div>
        <p class="target" id="target"></p>
        <div class="typed-wrap">
          <div class="typed" id="typed" aria-hidden="true"></div>
          <textarea id="practice-input" class="type-in" rows="1" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Type the sentence above"></textarea>
        </div>
        <div class="progress">
          <div class="track"><div class="fill" id="fill"></div></div>
          <span id="count"></span>
        </div>
      </div>
      <div class="stats">
        <div class="stat"><div class="stat-label">गति<span class="en"> · Speed</span></div><div class="stat-value speed"><span id="wpm">0</span> <small>wpm</small></div></div>
        <div class="stat"><div class="stat-label">शुद्धता<span class="en"> · Accuracy</span></div><div class="stat-value acc"><span id="accuracy">100</span><small>%</small></div></div>
        <div class="stat"><div class="stat-label">समय<span class="en"> · Time</span></div><div class="stat-value time" id="time">00:00</div></div>
        <div class="next" id="next" aria-live="polite"><span class="next-dev" id="next-dev"></span><span id="next-text"></span></div>
      </div>
    </section>

    <section class="panel write" data-panel="write" hidden>
      <textarea id="write-input" class="sheet" rows="4" placeholder="जे मन लाग्छ लेख्नुहोस्…" spellcheck="false" aria-label="Free writing"></textarea>
      <div class="row">
        <span class="muted"><b id="chars">0</b> characters · <b id="words">0</b> words</span>
        <span class="row-actions"><button type="button" id="clear" class="btn quiet">Clear</button><button type="button" id="copy" class="btn">Copy text</button></span>
      </div>
    </section>

    <section class="panel convert" data-panel="convert" hidden>
      <div class="field"><label for="convert-input">Old Preeti text, as it pastes from a Word file</label>
        <textarea id="convert-input" class="sheet mono" rows="3" spellcheck="false" placeholder="g]kfn ;'Gb/ b]z xf] ."></textarea></div>
      <div class="field"><label for="convert-output">Unicode</label>
        <textarea id="convert-output" class="sheet" rows="3" readonly></textarea></div>
      <div class="row"><span></span><span class="row-actions"><button type="button" id="copy-converted" class="btn">Copy Unicode</button></span></div>
    </section>

  </main>

  <section class="kb-area" aria-label="Keyboard">
    <div id="keyboard"></div>
  </section>
`;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const practiceInput = $<HTMLTextAreaElement>("#practice-input");
const writeInput = $<HTMLTextAreaElement>("#write-input");
const convertInput = $<HTMLTextAreaElement>("#convert-input");
const convertOutput = $<HTMLTextAreaElement>("#convert-output");
let lastField: HTMLTextAreaElement = practiceInput;
applyTheme(currentTheme());

$("#theme").addEventListener("click", () => {
  const next: Theme = currentTheme() === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* choice lasts for this visit only */
  }
  applyTheme(next);
});

// ---- layout picker --------------------------------------------------------------

const modesEl = $("#modes");
for (const mode of MODES) {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("role", "radio");
  button.dataset.mode = mode.id;
  button.textContent = mode.name;
  button.addEventListener("click", () => setMode(mode.id));
  modesEl.append(button);
}
const asciiBox = $<HTMLInputElement>("#ascii");
asciiBox.checked = state.asciiDigits;
asciiBox.addEventListener("change", () => {
  state.asciiDigits = asciiBox.checked;
  persist();
  refresh();
});

function setMode(mode: Mode) {
  state.mode = mode;
  persist();
  refresh();
}

// ---- keyboard ---------------------------------------------------------------------

const keyboard = createKeyboard($("#keyboard"), {
  onKey(key) {
    const field = lastField;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const current = layout();
    const edit = current ? typeKey(current, field.value.slice(0, start), key, options()) : null;
    const next = applyEdit(field.value, start, edit ?? { deleteBefore: 0, insert: key }, end);
    setValue(field, next.text);
    field.setSelectionRange(next.caret, next.caret);
    field.focus();
  },
  onBackspace() {
    const field = lastField;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    if (start === end && start === 0) return;
    const width = start !== end ? 0 : backspaceWidth(field.value.slice(0, start));
    const next = applyEdit(field.value, start, { deleteBefore: width, insert: "" }, end);
    setValue(field, next.text);
    field.setSelectionRange(next.caret, next.caret);
    field.focus();
  },
});

for (const field of [practiceInput, writeInput]) {
  attach(field, { layout, get digits() { return options().digits; } });
  field.addEventListener("focus", () => (lastField = field));
}

window.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.code === "Space") {
    e.preventDefault();
    const i = MODES.findIndex((m) => m.id === state.mode);
    setMode(MODES[(i + 1) % MODES.length].id);
    return;
  }
  keyboard.setShift(e.shiftKey);
  keyboard.press(e.code);

  if (state.tab !== "practice") return;
  if (e.key === "Escape") {
    e.preventDefault();
    loadSample(state.sample);
    practiceInput.focus();
    return;
  }
  if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
    // Enter never types into the sentence; when it is done, it moves on.
    e.preventDefault();
    if (state.finishedAt) loadSample(state.sample + 1);
    practiceInput.focus();
    return;
  }
  // Typing anywhere on the practice screen types into the sentence.
  const active = document.activeElement;
  const typing = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  if (!typing && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) practiceInput.focus();
});
window.addEventListener("keyup", (e) => {
  keyboard.setShift(e.shiftKey);
  keyboard.release(e.code);
});
window.addEventListener("blur", () => keyboard.setShift(false));

// ---- tabs ---------------------------------------------------------------------------

for (const tab of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
  tab.addEventListener("click", () => {
    state.tab = tab.dataset.tab as typeof state.tab;
    refresh();
    ({ practice: practiceInput, write: writeInput, convert: convertInput })[state.tab].focus();
  });
}

// ---- practice -------------------------------------------------------------------------

const targetEl = $("#target");
const segmenter = new Intl.Segmenter("ne", { granularity: "grapheme" });
const NE_DIGITS = "०१२३४५६७८९";
const toNe = (n: number) => String(n).replace(/\d/g, (d) => NE_DIGITS[Number(d)]);

/** Mistakes are judged a few characters behind the caret: Preeti rewrites its tail while you type. */
const SETTLE = 4;
const wrong = new Set<string>();
let reached = 0;

function loadSample(index: number) {
  state.sample = (index + SAMPLES.length) % SAMPLES.length;
  state.startedAt = 0;
  state.finishedAt = 0;
  wrong.clear();
  reached = 0;
  setValue(practiceInput, "");
}

practiceInput.addEventListener("input", () => {
  const target = SAMPLES[state.sample];
  const value = settled(practiceInput.value);
  if (!state.startedAt && value) state.startedAt = performance.now();
  const done = value === target;
  const settledUpTo = done ? value.length : value.length - SETTLE;
  for (let i = 0; i < settledUpTo; i++) {
    if (value[i] !== target[i]) wrong.add(`${i}:${value[i]}`);
  }
  reached = Math.max(reached, value.length);
  if (done && !state.finishedAt) state.finishedAt = performance.now();
  renderPractice();
});
$("#lesson").addEventListener("click", () => practiceInput.focus());

function renderPractice() {
  const target = SAMPLES[state.sample];
  const typed = settled(practiceInput.value);
  const done = typed === target;

  // Draw by grapheme, so a cluster like का is marked as one letter.
  const frag = document.createDocumentFragment();
  let total = 0;
  let correct = 0;
  let current = !done;
  for (const { segment, index } of segmenter.segment(target)) {
    total++;
    const end = index + segment.length;
    const span = document.createElement("span");
    span.textContent = segment;
    const part = typed.slice(index, Math.min(end, typed.length));
    if (typed.length > index && !segment.startsWith(part)) {
      span.className = "bad";
    } else if (typed.length >= end) {
      span.className = "ok";
      correct++;
    } else if (current && typed.length >= index) {
      span.className = "cur";
      current = false;
    }
    frag.append(span);
  }
  targetEl.replaceChildren(frag);
  renderTyped(typed, target);
  targetEl.classList.toggle("done", done);

  $("#lesson-no").textContent = toNe(state.sample + 1);
  $("#lesson-label").textContent = `Sentence ${state.sample + 1} of ${SAMPLES.length} · ${MODES.find((m) => m.id === state.mode)!.name}`;
  $("#fill").style.width = `${Math.round((correct / total) * 100)}%`;
  $("#count").textContent = `${correct} / ${total} letters`;
  $("#accuracy").textContent = reached ? String(Math.max(0, Math.round(((reached - wrong.size) / reached) * 100))) : "100";
  renderClock();
  renderNext();
}

/** What has been typed, letter by letter: a letter that does not match the sentence is underlined. */
const typedEl = $("#typed");
function renderTyped(typed: string, target: string) {
  const caret = document.createElement("span");
  caret.className = "caret";
  if (!typed) {
    const hint = document.createElement("span");
    hint.className = "placeholder";
    hint.textContent = "यहाँ टाइप गर्नुहोस्…";
    typedEl.replaceChildren(caret, hint);
    return;
  }
  const letters = [...segmenter.segment(typed)].map(({ segment, index }) => {
    const span = document.createElement("span");
    span.textContent = segment;
    if (!target.startsWith(segment, index)) span.className = "bad";
    return span;
  });
  typedEl.replaceChildren(...letters, caret);
}

function renderClock() {
  const end = state.finishedAt || performance.now();
  const ms = state.startedAt ? end - state.startedAt : 0;
  const seconds = Math.floor(ms / 1000);
  $("#time").textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  // Words per minute counts only what matches the sentence so far (5 characters a word).
  const target = SAMPLES[state.sample];
  const typed = settled(practiceInput.value);
  let matched = 0;
  while (matched < typed.length && typed[matched] === target[matched]) matched++;
  const minutes = ms / 60000;
  $("#wpm").textContent = minutes > 0.02 ? String(Math.round(matched / 5 / minutes)) : "0";
}
window.setInterval(() => {
  if (state.tab === "practice" && state.startedAt && !state.finishedAt) renderClock();
}, 500);

function renderNext() {
  const box = $("#next");
  const dev = $("#next-dev");
  const text = $("#next-text");
  if (state.tab !== "practice") {
    keyboard.setNext(null);
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const target = SAMPLES[state.sample];
  const typed = settled(practiceInput.value);
  if (typed === target) {
    keyboard.setNext("Enter");
    dev.textContent = "✓";
    text.innerHTML = "Done. Press <b>Enter</b> for the next sentence";
    return;
  }
  const next = nextKey(layout(), practiceInput.value, target, options());
  keyboard.setNext(next?.code ?? null);
  if (!next) {
    dev.textContent = "?";
    text.textContent = "No single key types this letter in this layout";
    return;
  }
  if (next.code === "Backspace") {
    dev.textContent = "⌫";
    text.innerHTML = "Fix the mistake: press <b>Back</b>";
    return;
  }
  let at = 0;
  while (at < typed.length && typed[at] === target[at]) at++;
  const upcoming = [...segmenter.segment(target.slice(at))][0]?.segment ?? "";
  dev.textContent = upcoming.trim() ? upcoming : "␣";
  const keyName = next.code === "Space" ? "Space" : next.shift ? `Shift + ${next.key}` : next.key.toUpperCase();
  const finger = fingerFor(next.code);
  text.innerHTML = "";
  text.append("Next: press ");
  const b = document.createElement("b");
  b.textContent = keyName;
  text.append(b);
  if (finger) {
    text.append(" with your ");
    const f = document.createElement("b");
    f.className = "finger-name";
    f.textContent = finger;
    text.append(f);
  }
}

// ---- free write ----------------------------------------------------------------------

function renderWrite() {
  const text = finalize(writeInput.value);
  $("#chars").textContent = String([...text].length);
  $("#words").textContent = String(text.trim() ? text.trim().split(/\s+/).length : 0);
}
writeInput.addEventListener("input", renderWrite);
$("#clear").addEventListener("click", () => {
  setValue(writeInput, "");
  writeInput.focus();
});
$("#copy").addEventListener("click", (e) => copy(finalize(writeInput.value), e.currentTarget as HTMLButtonElement));

// ---- converter ---------------------------------------------------------------------------

convertInput.addEventListener("input", () => {
  convertOutput.value = convert(convertInput.value, "preeti", options());
});
$("#copy-converted").addEventListener("click", (e) => copy(convertOutput.value, e.currentTarget as HTMLButtonElement));

async function copy(text: string, button: HTMLButtonElement) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied ✓";
  } catch {
    button.textContent = "Copy failed";
  }
  setTimeout(() => (button.textContent = label), 1200);
}

// ---- render -------------------------------------------------------------------------------

function refresh() {
  for (const button of modesEl.querySelectorAll<HTMLButtonElement>("button")) {
    const on = button.dataset.mode === state.mode;
    button.setAttribute("aria-checked", String(on));
    button.classList.toggle("is-on", on);
  }
  for (const tab of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
    const on = tab.dataset.tab === state.tab;
    tab.setAttribute("aria-selected", String(on));
    tab.classList.toggle("is-on", on);
  }
  for (const panel of document.querySelectorAll<HTMLElement>("[data-panel]")) {
    panel.hidden = panel.dataset.panel !== state.tab;
  }
  // The converter always reads Preeti keys, so show the Preeti legends there.
  keyboard.render(state.tab === "convert" ? "preeti" : layout(), options());
  if (state.tab === "convert") convertOutput.value = convert(convertInput.value, "preeti", options());
  renderPractice();
}

loadSample(0);
renderWrite();
refresh();
practiceInput.focus();
