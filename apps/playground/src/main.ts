import "./style.css";

import {
  applyEdit,
  attach,
  backspaceWidth,
  finalize,
  setValue,
  typeKey,
  type LayoutId,
  type TypingOptions,
} from "nepali-keyboard-layouts";

import { createBySound } from "./by-sound.ts";
import { createKeyboard, fingerFor } from "./keyboard.ts";
import { nextKey, settled } from "./next-key.ts";
import { SAMPLES } from "./samples.ts";
import { createSuggestionStyle } from "./suggestion-style.ts";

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
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { mode?: Mode };
  } catch {
    return {};
  }
})();

const state = {
  mode: (MODES.some((m) => m.id === saved.mode) ? saved.mode : "traditional") as Mode,
  tab: "practice" as "practice" | "write" | "sound",
  sample: 0,
  startedAt: 0,
  finishedAt: 0,
};

/** The by-sound tab types English letters, whichever layout is picked. */
const layout = (): LayoutId | null => (state.tab === "sound" || state.mode === "english" ? null : state.mode);
const options = (): TypingOptions => ({});

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode: state.mode }));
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
  <header class="toolbar">
    <h1 class="sr-only">आकार · Nepali keyboard</h1>
    <nav class="tabs" role="tablist" aria-label="Screens">
      <button role="tab" data-tab="practice">अभ्यास</button>
      <button role="tab" data-tab="write">लेखन</button>
      <button role="tab" data-tab="sound">उच्चारण</button>
    </nav>
    <div class="tools">
      <span class="modes-label" id="modes-label">किबोर्ड</span>
      <div class="modes" role="radiogroup" aria-labelledby="modes-label" id="modes"></div>
      <button type="button" id="theme" class="theme">${SUN}${MOON}</button>
    </div>
  </header>


  <main class="stage">
    <section class="panel practice" data-panel="practice">
      <div class="lesson" id="lesson">
        <div class="lesson-head">
          <dl class="stats">
            <div><dt>गति</dt><dd class="speed"><span id="wpm">0</span> wpm</dd></div>
            <div><dt>शुद्धता</dt><dd class="acc"><span id="accuracy">100</span>%</dd></div>
            <div><dt>समय</dt><dd id="time">00:00</dd></div>
          </dl>
        </div>
        <div class="target-row">
          <p class="target" id="target"></p>
          <button type="button" class="chip" id="shuffle" title="Another sentence" aria-label="Another sentence"><span>वाक्य <span id="lesson-no">१</span>/<span id="lesson-of"></span></span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 14 4 4-4 4"></path><path d="m18 2 4 4-4 4"></path><path d="M2 18h2a4 4 0 0 0 3.3-1.7l5.4-7.6A4 4 0 0 1 16 7h6"></path><path d="M2 6h2a4 4 0 0 1 3.6 2.2"></path><path d="M22 18h-6a4 4 0 0 1-3.3-1.8l-.4-.5"></path></svg></button>
        </div>
        <div class="typed-wrap">
          <div class="typed" id="typed" aria-hidden="true"></div>
          <textarea id="practice-input" class="type-in" rows="1" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Type the sentence above"></textarea>
        </div>
        <div class="track"><div class="fill" id="fill"></div></div>
        <p class="next" id="next" aria-live="polite"><span class="next-dev" id="next-dev"></span><span id="next-text"></span></p>
      </div>
    </section>

    <section class="panel write" data-panel="write" hidden>
      <textarea id="write-input" class="sheet" rows="4" placeholder="जे मन लाग्छ लेख्नुहोस्…" spellcheck="false" aria-label="Free writing"></textarea>
      <div class="row">
        <span class="muted"><b id="chars">0</b> characters · <b id="words">0</b> words</span>
        <span class="row-actions"><button type="button" id="clear" class="btn quiet">Clear</button><button type="button" id="copy" class="btn">Copy text</button></span>
      </div>
    </section>

    <section class="panel write" data-panel="sound" hidden>
      <div class="sound-wrap">
        <textarea id="sound-input" class="sheet" rows="4" placeholder="namaste → नमस्ते" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Type Nepali by sound" aria-describedby="sound-note" aria-autocomplete="list" aria-controls="sound-list" aria-expanded="false"></textarea>
        <ul id="sound-list" class="suggestions" role="listbox" aria-label="Suggestions" hidden></ul>
      </div>
      <div class="row">
        <span class="muted" id="sound-note">Type Nepali in English letters, then press <b>Space</b>. Words you type here are sent to Google for suggestions, so do not enter private information.</span>
        <span class="row-actions"><details class="style-box" id="style-box"><summary class="btn quiet">Style</summary><div class="style-panel" id="style-panel" role="group" aria-label="Suggestion list style"></div></details><button type="button" id="sound-clear" class="btn quiet">Clear</button><button type="button" id="sound-copy" class="btn">Copy text</button></span>
      </div>
      <p class="sound-error" id="sound-error" role="status"></p>
    </section>
  </main>

  <section class="kb-area" aria-label="Keyboard">
    <div id="keyboard"></div>
  </section>
`;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const practiceInput = $<HTMLTextAreaElement>("#practice-input");
const writeInput = $<HTMLTextAreaElement>("#write-input");
const soundInput = $<HTMLTextAreaElement>("#sound-input");
const FIELDS = { practice: practiceInput, write: writeInput, sound: soundInput };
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

function setMode(mode: Mode) {
  state.mode = mode;
  persist();
  refresh();
}

// ---- type by sound ------------------------------------------------------------------

const bySound = createBySound(soundInput, $("#sound-list"), {
  onError(failed) {
    $("#sound-error").textContent = failed ? "Could not get suggestions from Google. Words stay as you typed them." : "";
  },
});
soundInput.addEventListener("focus", () => (lastField = soundInput));
$("#sound-clear").addEventListener("click", () => {
  setValue(soundInput, "");
  soundInput.focus();
});
$("#sound-copy").addEventListener("click", (e) => copy(soundInput.value, e.currentTarget as HTMLButtonElement));

const styleBox = $<HTMLDetailsElement>("#style-box");
createSuggestionStyle($("#style-panel"));
document.addEventListener("click", (e) => {
  if (!styleBox.contains(e.target as Node)) styleBox.open = false;
});
styleBox.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  styleBox.open = false;
  styleBox.querySelector("summary")!.focus();
});

// ---- keyboard ---------------------------------------------------------------------

const keyboard = createKeyboard($("#keyboard"), {
  onKey(key) {
    const field = lastField;
    if (field === soundInput) {
      bySound.type(key);
      field.focus();
      return;
    }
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
    if (field === soundInput) bySound.update();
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
    if (state.tab === "sound") return;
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
    if (state.finishedAt) nextSentence();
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
    lastField = FIELDS[state.tab];
    lastField.focus();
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
// The chip deals the sentences in a shuffled round: each once, then a fresh shuffle.
function shuffled(): number[] {
  const order = SAMPLES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
let round = shuffled();
let dealt = 0;
function nextSentence() {
  dealt++;
  if (dealt >= round.length) {
    const last = round[round.length - 1];
    round = shuffled();
    // Never the same sentence twice in a row across rounds.
    if (round[0] === last) [round[0], round[1]] = [round[1], round[0]];
    dealt = 0;
  }
  loadSample(round[dealt]);
}
const shuffleButton = $("#shuffle");
shuffleButton.addEventListener("mousedown", (e) => e.preventDefault());
shuffleButton.addEventListener("click", (e) => {
  e.stopPropagation();
  nextSentence();
  practiceInput.focus();
});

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

  $("#lesson-no").textContent = toNe(dealt + 1);
  $("#lesson-of").textContent = toNe(SAMPLES.length);
  $("#fill").style.width = `${Math.round((correct / total) * 100)}%`;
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

function looksLikePreeti(typed: string, target: string): boolean {
  return /ा[ेै]|[ेै]ा|अा/.test(typed) || (typed.includes("ऽ") && !target.includes("ऽ"));
}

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
  // Preeti keystrokes in another layout leave tell-tale pieces: ा then े for ो
  // (Preeti builds ो from both), अा for आ, or ऽ where the sentence has a comma.
  if (state.mode !== "preeti" && looksLikePreeti(typed, target)) {
    keyboard.setNext(null);
    dev.textContent = "प्री";
    text.innerHTML = "";
    text.append("This looks like Preeti typing. ");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "to-preeti";
    button.textContent = "Switch to Preeti";
    button.addEventListener("mousedown", (e) => e.preventDefault());
    button.addEventListener("click", () => {
      setMode("preeti");
      loadSample(state.sample);
      practiceInput.focus();
    });
    text.append(button);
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
  $(".tools").classList.toggle("no-layouts", state.tab === "sound");
  keyboard.render(layout(), options());
  renderPractice();
}

loadSample(round[0]);
renderWrite();
refresh();
practiceInput.focus();
