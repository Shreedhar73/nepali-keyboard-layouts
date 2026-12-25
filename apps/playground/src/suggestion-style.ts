/**
 * Colours and text size of the suggestion list. Each choice is one CSS variable
 * on the page; a variable that is not set follows the light or dark theme.
 */
const COLOURS = [
  { name: "--suggest-ink", label: "Text", of: "option", property: "color" },
  { name: "--suggest-bg", label: "Background", of: "list", property: "backgroundColor" },
  { name: "--suggest-on-ink", label: "Selected text", of: "selected", property: "color" },
  { name: "--suggest-on-bg", label: "Selected background", of: "selected", property: "backgroundColor" },
] as const;
const SIZE = "--suggest-size";
const STORAGE_KEY = "nkl-suggestion-style";

type Choices = Record<string, string>;

function load(): Choices {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    const valid = ([name, value]: [string, unknown]) =>
      typeof value === "string" &&
      (name === SIZE ? /^(1[4-9]|2\d|3[0-2])px$/.test(value) : COLOURS.some((c) => c.name === name) && /^#[0-9a-f]{6}$/i.test(value));
    return Object.fromEntries(Object.entries(stored ?? {}).filter(valid)) as Choices;
  } catch {
    return {};
  }
}

/** Fill `panel` with the controls and a preview, and apply the saved choices. */
export function createSuggestionStyle(panel: HTMLElement): void {
  let choices = load();
  const page = document.documentElement;

  panel.innerHTML = `
    <ul class="nkl-suggestions preview" aria-hidden="true"><li aria-selected="true">कृषि</li><li aria-selected="false">कृषी</li></ul>
    ${COLOURS.map((c) => `<label>${c.label}<input type="color" data-name="${c.name}"></label>`).join("")}
    <label>Text size<input type="range" min="14" max="32" data-name="${SIZE}"></label>
    <button type="button" class="btn quiet">Reset</button>`;
  const [selected, option] = panel.querySelectorAll<HTMLElement>("li");
  const parts = { list: panel.querySelector<HTMLElement>("ul")!, selected, option };
  const inputs = [...panel.querySelectorAll<HTMLInputElement>("input")];

  function apply() {
    for (const { name } of [...COLOURS, { name: SIZE }]) {
      if (choices[name]) page.style.setProperty(name, choices[name]);
      else page.style.removeProperty(name);
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(choices));
    } catch {
      /* the choice lasts for this visit only */
    }
  }

  /** Show what is on screen now, whether it was chosen or comes from the theme. */
  function sync() {
    const behind = channels(getComputedStyle(parts.list).backgroundColor);
    for (const input of inputs) {
      const colour = COLOURS.find((c) => c.name === input.dataset.name);
      input.value = colour
        ? toHex(channels(getComputedStyle(parts[colour.of])[colour.property]), behind)
        : String(parseFloat(getComputedStyle(parts.list).fontSize));
    }
  }

  for (const input of inputs) {
    input.addEventListener("input", () => {
      choices[input.dataset.name!] = input.type === "range" ? `${input.value}px` : input.value;
      apply();
    });
  }
  panel.querySelector("button")!.addEventListener("click", () => {
    choices = {};
    apply();
    sync();
  });
  panel.closest("details")!.addEventListener("toggle", sync);
  new MutationObserver(sync).observe(page, { attributeFilter: ["data-theme"] });
  apply();
}

/** `rgb(…)` or `rgba(…)` as computed by the browser. */
const channels = (css: string): number[] => (css.match(/[\d.]+/g) ?? ["0", "0", "0"]).map(Number);

/** A colour input has no transparency, so mix it with what is behind it. */
function toHex([r, g, b, alpha = 1]: number[], behind: number[]): string {
  const mix = [r, g, b].map((c, i) => Math.round(c * alpha + behind[i] * (1 - alpha)));
  return `#${mix.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}
