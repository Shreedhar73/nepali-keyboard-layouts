<!-- Generated from packages/nepali-keyboard-layouts/README.md by `npm run readme`. Edit that file instead. -->

# nepali-keyboard-layouts

[![npm](https://img.shields.io/npm/v/nepali-keyboard-layouts)](https://www.npmjs.com/package/nepali-keyboard-layouts)
[![license](https://img.shields.io/npm/l/nepali-keyboard-layouts)](LICENSE)

Let people type **Nepali** in any `<input>` or `<textarea>` with the keyboard habits they already have: **Preeti**, **Traditional** or **Romanized**. What lands in the field, and in your database, is always normal **Unicode** Nepali.

**[Try it in the live demo →](https://shreedhar73.github.io/nepali-keyboard-layouts/)**

- No dependencies and no network requests, about 14 KB (4 KB gzipped), ESM and CommonJS, TypeScript types included.
- Works with plain HTML, React, Vue, Svelte, Angular and form libraries.
- Real Preeti behaviour: ि before its letter, reph after the syllable, half forms on Shift.
- Optional, as a separate import: [type by sound with Google suggestions](#type-by-sound-with-google-suggestions).

---

## Contents

1. [Quick start](#quick-start)
2. [Which layout should I use?](#which-layout-should-i-use)
3. [Examples](#examples): plain JavaScript, React, Vue, plain HTML
4. [Recipes](#recipes): switch layout, English mode, ASCII digits, save text, convert old Preeti text, on-screen keyboard, type by sound with Google
5. [FAQ and troubleshooting](#faq-and-troubleshooting)
6. [API reference](#api-reference)
7. [How Preeti differs from Traditional](#how-preeti-differs-from-traditional)
8. [This repository](#this-repository)

---

## Quick start

**1. Install**

```sh
npm install nepali-keyboard-layouts
```

**2. Attach it to a field**

```ts
import { attach } from "nepali-keyboard-layouts";

attach(document.querySelector("textarea")!, { layout: "preeti" });
```

**3. Type.** With `layout: "preeti"`, typing `g]kfn` gives **नेपाल**.

That's it. The field holds Unicode text, so you read and save `textarea.value` as usual.

---

## Which layout should I use?

| `layout` | For people who… | Typing `कि` | Typing `नेपाल` |
|---|---|---|---|
| `"preeti"` | learned on the **Preeti font** (most typists in Nepal offices) | `l` `s` (ि first) | `g]kfn` |
| `"traditional"` | use the **Nepali Traditional Unicode** layout (Windows / MPP) | `s` `l` (letter first) | `g]kfn` |
| `"romanized"` | think in English letters; each key types one letter or sign | `k` `i` | `nepal` |
| `null` | want plain English for a while | – | – |

Not sure? Offer a choice and remember it. Most people who say "traditional" actually mean **Preeti**; see the [FAQ](#faq-and-troubleshooting).

Romanized maps each key to one fixed letter or sign, so the vowel *a* is never typed for a plain consonant: `kml` → कमल, while `kamal` → कामाल.

---

## Examples

### Plain JavaScript

```ts
import { attach } from "nepali-keyboard-layouts";

const input = document.querySelector<HTMLInputElement>("#name")!;
const detach = attach(input, { layout: "preeti" });

// later, to turn it off:
detach();
```

### React

`attach` writes to the field the way a real keystroke does, so your `onChange` and state stay in sync. Keep the layout in a ref so switching it needs no re-attach.

```tsx
import { useEffect, useRef, useState } from "react";
import { attach, finalize, type LayoutId } from "nepali-keyboard-layouts";

export function NepaliInput({ layout }: { layout: LayoutId | null }) {
  const ref = useRef<HTMLInputElement>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const [value, setValue] = useState("");

  useEffect(() => attach(ref.current!, { layout: () => layoutRef.current }), []);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        console.log("save", finalize(value));
      }}
    >
      <input ref={ref} value={value} onChange={(e) => setValue(e.target.value)} />
    </form>
  );
}
```

Works the same with React Hook Form, Formik and other libraries that listen to `input` / `onChange`.

### Vue 3

```vue
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from "vue";
import { attach, type LayoutId } from "nepali-keyboard-layouts";

const props = defineProps<{ layout: LayoutId | null }>();
const text = ref("");
const el = ref<HTMLTextAreaElement>();
let detach = () => {};

onMounted(() => (detach = attach(el.value!, { layout: () => props.layout })));
onBeforeUnmount(() => detach());
</script>

<template>
  <textarea ref="el" v-model="text" />
</template>
```

### Plain HTML, no build step

```html
<textarea id="note"></textarea>

<script type="module">
  import { attach } from "https://esm.sh/nepali-keyboard-layouts";
  attach(document.getElementById("note"), { layout: "preeti" });
</script>
```

---

## Recipes

### Let the user switch layout

Pass a function. It is read on every keystroke, so a switch takes effect immediately.

```ts
let layout: LayoutId | null = "preeti";
attach(field, { layout: () => layout });

layoutPicker.addEventListener("change", () => (layout = layoutPicker.value as LayoutId));
```

### Switch to English for a moment

Return `null` and keys type as printed.

```ts
let nepali = true;
attach(field, { layout: () => (nepali ? "preeti" : null) });
// e.g. toggle `nepali` on Ctrl+Space
```

### Keep digits as 0–9

Phone numbers, amounts and IDs often need ASCII digits. With `digits: "ascii"`, the keys that would type १२३ type 123 instead.

```ts
attach(phoneField, { layout: "preeti", digits: "ascii" });
```

In Preeti the number row types letters (`5` → छ), and digits are on Shift. `digits: "ascii"` changes only those Shift digits: `!@#` (Shift + 1, 2, 3) types `123`.

### Save the text

`attach` cleans up when the field loses focus. If a form can be submitted with Enter while the field still has focus, pass the value through `finalize` before saving:

```ts
import { finalize } from "nepali-keyboard-layouts";

form.addEventListener("submit", () => save(finalize(field.value)));
```

`finalize` only matters for Preeti: right after `l`, the ि is waiting for its letter (see [pending ikar](#what-is-the-pending-ikar)).

### Convert old Preeti documents

Text copied out of an old Word file in the Preeti font is plain ASCII. `convert` turns it into Unicode:

```ts
import { convert } from "nepali-keyboard-layouts";

convert("g]kfn ;'Gb/ b]z xf] .", "preeti"); // "नेपाल सुन्दर देश हो ।"
```

### Build an on-screen keyboard

`keyLabel` tells you what a key types in a layout:

```ts
import { keyLabel } from "nepali-keyboard-layouts";

keyLabel("preeti", "s");       // "क"
keyLabel("preeti", "l");       // "ि"
keyLabel("romanized", "k");    // "क"
```

### Handle keys yourself

If you already have your own key handling, use the engine directly. It never touches the DOM.

```ts
import { typeKey, applyEdit, backspaceWidth } from "nepali-keyboard-layouts";

const edit = typeKey("preeti", textBeforeCaret, key); // { deleteBefore, insert } or null
if (edit) ({ text, caret } = applyEdit(text, caret, edit));

// Backspace: remove a waiting ikar in one go
const width = backspaceWidth(textBeforeCaret);
```

### Type by sound with Google suggestions

For people who know no Nepali layout: they type `krishi`, see a list, and Space puts in कृषि.

> **Every word typed is sent to Google.** Do not use this on fields that can hold names, addresses, health details or anything else private, and tell your users. It is a separate import, so the rest of this library never uses the network.

```ts
import { attachSuggestions } from "nepali-keyboard-layouts/google";

const suggestions = attachSuggestions(document.querySelector("textarea")!);

// later, to turn it off:
suggestions.detach();
```

Use it **instead of** `attach` on a field, or switch between them: return `null` from `layout` while `enabled` returns `true`.

| Key | What it does |
|---|---|
| Space or punctuation | Take the highlighted word |
| Enter | Take it without a space |
| ↑ ↓ or a click | Choose another word |
| Esc | Keep the English letters |

A `.` after a Nepali word becomes `।`. Pasted text is never sent, and password fields are left alone. When Google cannot be reached, the text stays as typed.

No API key is needed, because this is the address Google's own demo page uses. It is also undocumented: Google may change, limit or stop it without notice, so do not depend on it for anything critical. If your site sends a Content Security Policy, allow `https://inputtools.google.com` in `connect-src`.

**Options:** `enabled` (boolean or function, read on every keystroke), `onError(failed)`, and `container` (where the list is added; by default the dialog around the field, else `<body>`).

**Colours and size** are CSS variables. For anything else, write rules for `.nkl-suggestions`; yours always win.

```css
:root {
  --suggest-ink: #1b1f3b;     /* text */
  --suggest-bg: #ffffff;      /* background */
  --suggest-on-ink: #ffffff;  /* selected text */
  --suggest-on-bg: #1d3a8a;   /* selected background */
  --suggest-size: 20px;
}
```

In React: `useEffect(() => { const s = attachSuggestions(ref.current!); return s.detach; }, []);`

---

## FAQ and troubleshooting

### Is the saved text Unicode or Preeti?

Always Unicode. Preeti is only the *way of typing*. Any database, search, sort or PDF tool handles the result, and nobody needs the Preeti font to read it.

### My users type and get जाे instead of जो

They are typing Preeti keystrokes with `layout: "traditional"`. The two layouts put many letters on the same keys, but Traditional does not join ा + े into ो, and its `,` types ऽ. Set `layout: "preeti"` for them.

### Does it work with React / controlled inputs?

Yes. Values are written through the browser's native setter and an `input` event is fired, which is what React, Vue and form libraries listen to.

### Does it break paste, autocomplete or mobile keyboards?

No. Only single typed keys are handled. Paste, autofill, deletion and IME composition (most phone keyboards) pass through untouched.

### What is the pending ikar?

In Preeti you type ि *before* its letter. After `l`, the ि waits for the next letter. While it waits it is stored as `ZWNJ + ि` (`PENDING_IKAR`), so it is visible and no hidden state is needed. It never stays behind:

- A key that can't take it (space, punctuation) settles it as a plain ि.
- Backspace removes it in one go.
- Leaving the field settles it; `finalize(text)` does the same for text you save yourself.

### My users have a Nepali keyboard layout selected in Windows or macOS

That is fine. `attach` reads the physical key (`KeyboardEvent.code`), not the character the system layout produced, so `S` is क in Preeti whether Windows is set to English, Nepali Traditional or anything else. Turn it off with `physicalKeys: false`. Mobile on-screen keyboards report no physical key, so there the typed character is used as before. If you handle keys yourself, use `keyFromEvent(event)` in `keydown` the same way.

### Which browsers?

Any browser with `beforeinput`: current Chrome, Edge, Safari and Firefox.

---

## API reference

| Export | What it does |
|---|---|
| `attach(element, options)` | Make an `<input>` or `<textarea>` type Nepali. Returns a `detach()` function. |
| `typeKey(layout, beforeCaret, key, options?)` | The edit one keystroke makes: `{ deleteBefore, insert }`, or `null` if the key is not handled. |
| `applyEdit(text, caret, edit, selectionEnd?)` | Apply an edit to a string. Returns `{ text, caret }`. |
| `backspaceWidth(beforeCaret)` | How many characters Backspace should remove (a pending ikar goes as one). |
| `finalize(text)` | Settle a pending Preeti ikar. Call before saving text. |
| `convert(keys, layout, options?)` | Run a string of keystrokes through a layout. With `"preeti"` it converts legacy Preeti text. |
| `keyLabel(layout, key, options?)` | What a key types, for on-screen keyboards. |
| `setValue(element, value)` | Set a field's value so React and form libraries notice. |
| `keyFromEvent(event)` | The US-QWERTY character for the physical key pressed, whatever the system layout; `null` for shortcuts, IME and mobile keys. Use it in your own `keydown` handler. |
| `keyFromCode(code, shift, capsLock?)` | The same from a `KeyboardEvent.code` such as `"KeyS"`. |
| `LAYOUTS` | `["romanized", "traditional", "preeti"]` |
| `ROMANIZED`, `TRADITIONAL`, `PREETI` | The raw key maps. |
| `PENDING_IKAR`, `PREETI_SPECIAL_KEYS` | The pending-ikar marker and the keys Preeti treats specially. |

**`attach` options**

| Option | Type | Default | Effect |
|---|---|---|---|
| `layout` | `LayoutId \| null \| () => LayoutId \| null` | required | The layout. A function is read on every keystroke. `null` means English. |
| `digits` | `"devanagari" \| "ascii"` | `"devanagari"` | `"ascii"` types 0–9 instead of ०–९. |
| `finalizeOnBlur` | `boolean` | `true` | Settle a pending ikar when the field loses focus. |
| `physicalKeys` | `boolean` | `true` | Read the physical key, so the system keyboard layout does not matter. |

Types: `LayoutId`, `TypingOptions`, `Edit`, `AttachOptions`, `PhysicalKeyEvent`.

**`nepali-keyboard-layouts/google`** (sends typed words to Google)

| Export | What it does |
|---|---|
| `attachSuggestions(element, options?)` | Suggest Nepali words for English letters. Returns `{ type(text), update(), detach() }`; `type` is for on-screen keyboards. |
| `fetchSuggestions(word, signal?)` | Just the words, best first: `await fetchSuggestions("krishi")` → `["कृषि", …]`. Throws when Google cannot be reached. |

Types: `SuggestionOptions`, `Suggestions`.

---

## How Preeti differs from Traditional

The Traditional Unicode layout shares many key positions with Preeti, but it is **not** Preeti. **Preeti is typed the way a word looks; Traditional is typed the way it sounds.**

Preeti began as a 1993 *font*: each key draws a shape, and the text underneath is plain ASCII (`sdhf]/L`), so it only reads as Nepali where the font is installed. Traditional is a real Unicode keyboard (the "Nepali" layout built into Windows and macOS). With this library both store the same Unicode, so a Preeti typist and a Traditional typist end up saving the identical `कमजोरी`.

| | Preeti | Traditional |
|---|---|---|
| ि | before the letter: `ls` → कि | after the letter, in sound order |
| Reph | after the syllable: `sd{` → कर्म | र, ्, then the letter |
| ओ, ो, औ | built from parts: `cf]` → ओ, `hf]` → जो | own keys; ा + े does not join |
| Half letters | own shapes, completed with `f`: `if` → ष | ् plus the letter |
| Number row | letters: `1` → ज्ञ, `5` → छ, `0` → ण् | digits १–० |
| Special keys | `m` reshapes the letter before it | none; `,` types ऽ |

Preeti typists notice these differences straight away:

- **Typing order.** Preeti types ि *before* its letter (`ls` → कि) and the reph *after* its syllable (`sd{` → कर्म).
- **Shift gives half forms.** `S` → क्, `D` → म्, `Z` → श्.
- **The number row is letters.** `5` → छ, `6` → ट. The digits are on Shift: `!` → १.
- **`m` is a modifier.** `km` → फ, `em` → झ, `pm` → ऊ, `qm` → क्र.
- **Vowels are built from parts.** `cf` → आ, `cf]` → ओ, `kf]` → पो.
- **A half form plus `f` gives the full letter.** `if` → ष, `If` → क्ष, `0f` → ण. The `f` is required, before a vowel sign too: कृषि is `s[lif`, not `s[li`. This was checked against the original Preeti font (v1.0, 1993), which draws `i` without the vertical line, and against a corpus of about 23,000 Preeti-typed words, where कृषि appears as `s[lif` and never as `s[li`. `s[li` gives कृष्ि here, exactly the broken shape the font shows.

A per-key mapping such as nepalify's cannot do the ordering rules. This library reads the text before the caret, so it can.

## Status and caveats

- The Preeti key map was cross-checked against the `mapmeld/preeti` converter. Three keys disagree between published charts and are marked `verify` in [`src/layouts/preeti.ts`](packages/nepali-keyboard-layouts/src/layouts/preeti.ts): `` ` ``, `<` and `>`. Corrections from Preeti typists are welcome.
- Extended Preeti glyphs reached with Alt codes (å, Í and others) are not supported, because they cannot be typed on a standard keyboard.

## This repository

| Folder | What it is |
|---|---|
| [`packages/nepali-keyboard-layouts`](packages/nepali-keyboard-layouts) | The npm package. |
| [`apps/playground`](apps/playground) | The [live demo](https://shreedhar73.github.io/nepali-keyboard-layouts/). Every push to `main` deploys it to GitHub Pages. Its उच्चारण tab sends the words typed there to Google for suggestions. |

```sh
npm install
npm test          # library unit tests
npm run dev       # demo at the URL Vite prints
npm run build     # library dist + demo dist
npm run readme    # rebuild this README from the package README
```

### Publishing a new version

```sh
cd packages/nepali-keyboard-layouts
npm version patch   # or minor / major
npm publish         # runs typecheck, tests and build first; publishes publicly
git push --follow-tags
```

## License

MIT. The Romanized and Traditional maps come from [nepalify](https://github.com/suvash/nepalify) (ISC); see [`NOTICE`](packages/nepali-keyboard-layouts/NOTICE).
