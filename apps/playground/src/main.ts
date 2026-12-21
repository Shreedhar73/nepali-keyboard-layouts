import "./style.css";

import {
  PENDING_IKAR,
  applyEdit,
  attach,
  convert,
  finalize,
  setValue,
  typeKey,
  type LayoutId,
  type TypingOptions,
} from "@shreedhar/nepali-keyboard-layouts";

import { createKeyboard } from "./keyboard.ts";
import { SAMPLES } from "./samples.ts";

type Mode = LayoutId | "english";

const MODES: ReadonlyArray<{ id: Mode; name: string; hint: string }> = [
  { id: "romanized", name: "Romanized", hint: "phonetic — k → क, ka → का" },
  { id: "traditional", name: "Traditional", hint: "Unicode order — s then l → कि" },
  { id: "preeti", name: "Preeti", hint: "Preeti order — l then s → कि, s d { → कर्म" },
  { id: "english", name: "English", hint: "keys pass through" },
];

const STORAGE_KEY = "nkl-playground";
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      mode?: Mode;
      asciiDigits?: boolean;
    };
  } catch {
    return {};
  }
})();

const state = {
  mode: (MODES.some((m) => m.id === saved.mode) ? saved.mode : "preeti") as Mode,
  asciiDigits: saved.asciiDigits ?? false,
  tab: "practice" as "practice" | "write" | "convert",
  sample: 0,
  startedAt: 0,
  typed: 0,
  mistakes: 0,
};

const layout = (): LayoutId | null => (state.mode === "english" ? null : state.mode);
const options = (): TypingOptions => ({ digits: state.asciiDigits ? "ascii" : "devanagari" });

document.querySelector("#app")!.innerHTML = `
  <header class="top">
    <div>
      <h1>नेपाली किबोर्ड</h1>
      <p class="lede">Romanized, Traditional and <strong>real Preeti</strong> typing that produces Unicode.
        <span class="muted">Ctrl+Space cycles the layout.</span></p>
    </div>
  </header>

  <section class="controls" aria-label="Layout">
    <div class="segmented" role="radiogroup" id="modes"></div>
    <label class="toggle"><input type="checkbox" id="ascii" /> ASCII digits (0–9)</label>
  </section>
  <p class="mode-hint" id="mode-hint"></p>

  <nav class="tabs" role="tablist">
    <button role="tab" data-tab="practice">अभ्यास · Practice</button>
    <button role="tab" data-tab="write">स्वतन्त्र लेखन · Free write</button>
    <button role="tab" data-tab="convert">Preeti → Unicode</button>
  </nav>

  <section class="panel" data-panel="practice">
    <div class="target" id="target" aria-live="polite"></div>
    <textarea id="practice-input" rows="2" placeholder="माथिको वाक्य यहाँ टाइप गर्नुहोस्…" spellcheck="false" autocomplete="off"></textarea>
    <div class="stats">
      <span><b id="wpm">0</b> WPM</span>
      <span><b id="accuracy">100</b>% accuracy</span>
      <span><b id="progress">0</b>% done</span>
      <span class="spacer"></span>
      <button type="button" id="restart" class="ghost">Restart</button>
      <button type="button" id="next" class="primary">Next sentence →</button>
    </div>
  </section>

  <section class="panel" data-panel="write" hidden>
    <textarea id="write-input" rows="7" placeholder="जे मन लाग्छ लेख्नुहोस्…" spellcheck="false"></textarea>
    <div class="stats">
      <span><b id="chars">0</b> characters</span>
      <span><b id="words">0</b> words</span>
      <span class="spacer"></span>
      <button type="button" id="clear" class="ghost">Clear</button>
      <button type="button" id="copy" class="primary">Copy</button>
    </div>
  </section>

  <section class="panel" data-panel="convert" hidden>
    <label class="field-label" for="convert-input">Legacy Preeti text (as ASCII, e.g. pasted from an old Word file)</label>
    <textarea id="convert-input" rows="4" spellcheck="false" placeholder="g]kfn ;'Gb/ b]z xf]."></textarea>
    <label class="field-label" for="convert-output">Unicode</label>
    <textarea id="convert-output" rows="4" readonly></textarea>
    <div class="stats"><span class="spacer"></span><button type="button" id="copy-converted" class="primary">Copy</button></div>
  </section>

  <section id="keyboard" aria-label="On-screen keyboard"></section>

  <footer class="muted">
    <code>@shreedhar/nepali-keyboard-layouts</code> · Preeti keys marked “verify” in the source still need confirming by a Preeti typist.
  </footer>
`;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const practiceInput = $<HTMLTextAreaElement>("#practice-input");
const writeInput = $<HTMLTextAreaElement>("#write-input");
const convertInput = $<HTMLTextAreaElement>("#convert-input");
const convertOutput = $<HTMLTextAreaElement>("#convert-output");
let lastField: HTMLTextAreaElement = practiceInput;

// ---- layout picker ---------------------------------------------------------

const modesEl = $("#modes");
for (const mode of MODES) {
  const button = document.createElement("button");
  button.type = "button";
  button.role = "radio";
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

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode: state.mode, asciiDigits: state.asciiDigits }));
  } catch {
    /* storage unavailable: preference just does not persist */
  }
}

// ---- keyboard --------------------------------------------------------------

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
    // A pending ikar is one visible thing: delete it whole.
    const before = field.value.slice(0, start);
    const width = start !== end ? 0 : before.endsWith(PENDING_IKAR) ? PENDING_IKAR.length : 1;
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
  keyboard.flash(e.code);
});
window.addEventListener("keyup", (e) => keyboard.setShift(e.shiftKey));
window.addEventListener("blur", () => keyboard.setShift(false));

// ---- tabs ------------------------------------------------------------------

for (const tab of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
  tab.addEventListener("click", () => {
    state.tab = tab.dataset.tab as typeof state.tab;
    refresh();
    if (state.tab === "practice") practiceInput.focus();
    if (state.tab === "write") writeInput.focus();
    if (state.tab === "convert") convertInput.focus();
  });
}

// ---- practice --------------------------------------------------------------

const targetEl = $("#target");

function loadSample(index: number) {
  state.sample = (index + SAMPLES.length) % SAMPLES.length;
  state.startedAt = 0;
  state.typed = 0;
  state.mistakes = 0;
  setValue(practiceInput, "");
  practiceInput.disabled = false;
  renderPractice();
}

/** Compare typed text with the sample; a trailing pending ikar is not a mistake yet. */
function renderPractice() {
  const target = SAMPLES[state.sample];
  const raw = practiceInput.value;
  const typed = raw.endsWith(PENDING_IKAR) ? raw.slice(0, -PENDING_IKAR.length) : finalize(raw);
  const frag = document.createDocumentFragment();
  let correct = 0;
  let firstWrong = -1;
  for (let i = 0; i < target.length; i++) {
    const span = document.createElement("span");
    span.textContent = target[i];
    if (i < typed.length) {
      const ok = typed[i] === target[i];
      span.className = ok ? "ok" : "bad";
      if (ok) correct++;
      else if (firstWrong < 0) firstWrong = i;
    } else if (i === typed.length) {
      span.className = "cursor";
    }
    frag.append(span);
  }
  targetEl.replaceChildren(frag);
  targetEl.classList.toggle("done", typed === target);

  const minutes = state.startedAt ? (performance.now() - state.startedAt) / 60000 : 0;
  $("#wpm").textContent = minutes > 0.02 ? String(Math.round(correct / 5 / minutes)) : "0";
  $("#accuracy").textContent = state.typed
    ? String(Math.max(0, Math.round(((state.typed - state.mistakes) / state.typed) * 100)))
    : "100";
  $("#progress").textContent = String(Math.min(100, Math.round((correct / target.length) * 100)));
  if (typed === target) practiceInput.blur();
}

/**
 * Mistakes are judged a few characters behind the caret: Preeti rewrites its
 * tail while you type (हा becomes हो, a reph moves back over its syllable), so
 * the last characters are not final yet. Each wrong character counts once.
 */
const SETTLE = 4;
const wrong = new Set<string>();
let reached = 0;
function resetScore() {
  wrong.clear();
  reached = 0;
}
practiceInput.addEventListener("input", () => {
  if (!state.startedAt) state.startedAt = performance.now();
  const target = SAMPLES[state.sample];
  const value = finalize(practiceInput.value.replace(new RegExp(`${PENDING_IKAR}$`), ""));
  const done = value === target;
  const settled = done ? value.length : value.length - SETTLE;
  for (let i = 0; i < settled; i++) {
    if (value[i] !== target[i]) wrong.add(`${i}:${value[i]}`);
  }
  reached = Math.max(reached, value.length);
  state.typed = reached;
  state.mistakes = wrong.size;
  renderPractice();
});
$("#restart").addEventListener("click", () => {
  resetScore();
  loadSample(state.sample);
  practiceInput.focus();
});
$("#next").addEventListener("click", () => {
  resetScore();
  loadSample(state.sample + 1);
  practiceInput.focus();
});

// ---- free write ------------------------------------------------------------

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

// ---- converter -------------------------------------------------------------

convertInput.addEventListener("input", () => {
  convertOutput.value = convert(convertInput.value, "preeti", options());
});
$("#copy-converted").addEventListener("click", (e) =>
  copy(convertOutput.value, e.currentTarget as HTMLButtonElement),
);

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

// ---- render ----------------------------------------------------------------

function refresh() {
  for (const button of modesEl.querySelectorAll<HTMLButtonElement>("button")) {
    const on = button.dataset.mode === state.mode;
    button.setAttribute("aria-checked", String(on));
    button.classList.toggle("is-on", on);
  }
  $("#mode-hint").textContent = MODES.find((m) => m.id === state.mode)!.hint;
  for (const tab of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
    const on = tab.dataset.tab === state.tab;
    tab.setAttribute("aria-selected", String(on));
    tab.classList.toggle("is-on", on);
  }
  for (const panel of document.querySelectorAll<HTMLElement>("[data-panel]")) {
    panel.hidden = panel.dataset.panel !== state.tab;
  }
  // The converter always reads Preeti keys, so show the Preeti chart there.
  keyboard.render(state.tab === "convert" ? "preeti" : layout(), options());
  if (state.tab === "convert") convertOutput.value = convert(convertInput.value, "preeti", options());
}

loadSample(0);
renderWrite();
refresh();
practiceInput.focus();
