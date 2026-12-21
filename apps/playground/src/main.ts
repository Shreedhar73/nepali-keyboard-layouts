import "./style.css";

import {
  PENDING_IKAR,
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

import { createKeyboard } from "./keyboard.ts";
import { canUse3d, createKeyboard3d } from "./keyboard3d.ts";
import { SAMPLES } from "./samples.ts";

type Mode = LayoutId | "english";

const MODES: ReadonlyArray<{ id: Mode; name: string; hint: string }> = [
  { id: "romanized", name: "Romanized", hint: "Phonetic: k → क, ka → का." },
  { id: "traditional", name: "Traditional", hint: "Letter first: s then l → कि." },
  { id: "preeti", name: "Preeti", hint: "Preeti order: l then s → कि, s d { → कर्म." },
  { id: "english", name: "English", hint: "Keys type as printed." },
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
  <header class="bar">
    <h1 tabindex="-1">आखर <span>Nepali keyboard</span></h1>
    <nav class="tabs" role="tablist">
      <button role="tab" data-tab="practice">अभ्यास<small>Practice</small></button>
      <button role="tab" data-tab="write">लेखन<small>Write</small></button>
      <button role="tab" data-tab="convert">प्रीति → युनिकोड<small>Convert</small></button>
    </nav>
  </header>

  <main class="paper">
    <section class="panel" data-panel="practice">
      <p class="target" id="target" aria-live="polite"></p>
      <textarea id="practice-input" rows="1" placeholder="यहाँ टाइप गर्नुहोस्" spellcheck="false" autocomplete="off" aria-label="Type the sentence above"></textarea>
      <div class="foot">
        <dl class="stats">
          <div><dt>WPM</dt><dd id="wpm">0</dd></div>
          <div><dt>Accuracy</dt><dd><span id="accuracy">100</span>%</dd></div>
          <div><dt>Done</dt><dd><span id="progress">0</span>%</dd></div>
        </dl>
        <div class="actions">
          <button type="button" id="restart" class="quiet">Restart</button>
          <button type="button" id="next" class="go">Next sentence</button>
        </div>
      </div>
    </section>

    <section class="panel" data-panel="write" hidden>
      <textarea id="write-input" rows="5" placeholder="जे मन लाग्छ लेख्नुहोस्…" spellcheck="false" aria-label="Free writing"></textarea>
      <div class="foot">
        <dl class="stats">
          <div><dt>Characters</dt><dd id="chars">0</dd></div>
          <div><dt>Words</dt><dd id="words">0</dd></div>
        </dl>
        <div class="actions">
          <button type="button" id="clear" class="quiet">Clear</button>
          <button type="button" id="copy" class="go">Copy text</button>
        </div>
      </div>
    </section>

    <section class="panel convert" data-panel="convert" hidden>
      <div>
        <label for="convert-input">Old Preeti text, as it pastes from a Word file</label>
        <textarea id="convert-input" rows="4" spellcheck="false" placeholder="g]kfn ;'Gb/ b]z xf] ."></textarea>
      </div>
      <div>
        <label for="convert-output">Unicode</label>
        <textarea id="convert-output" rows="4" readonly></textarea>
      </div>
      <div class="foot"><span></span><div class="actions"><button type="button" id="copy-converted" class="go">Copy Unicode</button></div></div>
    </section>
  </main>

  <section class="desk" aria-label="Keyboard">
    <div class="deck">
      <div class="switches">
        <div class="modes" role="radiogroup" aria-label="Layout" id="modes"></div>
        <label class="digits"><input type="checkbox" id="ascii" /> ASCII digits</label>
      </div>
      <p class="hint"><span id="mode-hint"></span><span class="kbd">Ctrl + Space</span> switches layout</p>
      <div id="keyboard"></div>
    </div>
    <p class="note">Output is always Unicode. Preeti keys <code>\`</code> <code>&lt;</code> <code>&gt;</code> still need checking by a Preeti typist.</p>
  </section>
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

const makeKeyboard = canUse3d() ? createKeyboard3d : createKeyboard;
const keyboard = makeKeyboard($("#keyboard"), {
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
