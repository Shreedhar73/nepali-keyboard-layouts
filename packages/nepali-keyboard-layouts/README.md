# @shreedhar/nepali-keyboard-layouts

Type **Unicode Nepali** with the keystrokes you already know:

| Layout | Who it's for | कि is typed |
|---|---|---|
| `romanized` | phonetic typists (`k` → क) | `k i` |
| `traditional` | Nepali Traditional Unicode layout | `s l` (consonant first) |
| `preeti` | people who learned on the **Preeti font** | `l s` (ि first, like Preeti) |

The output is always Unicode Devanagari. Typing Preeti-style never stores Preeti ASCII.

## Why a separate Preeti layout?

The Traditional Unicode layout shares many key positions with Preeti, but it is **not** Preeti. Preeti typists notice these differences straight away:

- **Typing order.** Preeti types ि *before* its letter (`ls` → कि) and the reph *after* its syllable (`sd{` → कर्म).
- **Shift gives half forms.** `S` → क्, `D` → म्, `Z` → श्.
- **The number row is letters.** `5` → छ, `6` → ट. The digits are on Shift: `!` → १.
- **`m` is a modifier.** `km` → फ, `em` → झ, `pm` → ऊ, `qm` → क्र.
- **Vowels are built from parts.** `cf` → आ, `cf]` → ओ, `kf]` → पो.
- **A half form plus `f` gives the full letter.** `if` → ष, `If` → क्ष, `0f` → ण.

A per-key mapping such as nepalify's cannot do any of the ordering rules. This library reads the text before the caret, so it can.

## Install

```sh
npm install @shreedhar/nepali-keyboard-layouts
```

## Use

### On an input or textarea

```ts
import { attach } from "@shreedhar/nepali-keyboard-layouts";

const detach = attach(document.querySelector("textarea")!, {
  layout: () => currentLayout, // "romanized" | "traditional" | "preeti" | null (English)
  digits: "ascii",             // optional: keep 0–9 ASCII for numeric data
});
```

`attach` handles `beforeinput` and leaves paste, IME composition, autofill and deletion alone. It writes the value through the native setter and fires `input`, so **React-controlled inputs and form libraries see every change**.

### Pure engine, for your own event handling

```ts
import { typeKey, applyEdit } from "@shreedhar/nepali-keyboard-layouts";

const edit = typeKey("preeti", textBeforeCaret, "s");
// → { deleteBefore: 2, insert: "कि" } after a pending ikar, or null if unhandled
if (edit) ({ text, caret } = applyEdit(text, caret, edit));
```

### Convert legacy Preeti text

```ts
import { convert } from "@shreedhar/nepali-keyboard-layouts";

convert("g]kfn ;'Gb/ b]z xf] .", "preeti"); // "नेपाल सुन्दर देश हो ।"
```

### Keyboard labels

`keyLabel(layout, key)` returns what a key types, for building an on-screen keyboard.

## Pending ikar

After `l`, the ि waits for its consonant. While it waits, it is stored in the text as `ZWNJ + ि` (`PENDING_IKAR`), so it shows up and no hidden state is needed. The ZWNJ never stays behind on its own:
- A key that can't take the ikar (space, punctuation, a vowel sign) settles it as a plain ि.
- Backspace removes the pending pair whole. `attach` handles this for you; with your own handler, use `backspaceWidth(beforeCaret)`.
- `attach` settles a pending ikar when the field loses focus.

Before you save text that came through your own handler, call `finalize(text)`. A form submitted with Enter does not blur the field.

## Options

| Option | Default | Effect |
|---|---|---|
| `digits` | `"devanagari"` | `"ascii"` keeps 0–9 as ASCII. In `preeti`, this changes the Shift+digit keys; the unshifted row stays letters. |

## Status and caveats

- The Preeti key map was cross-checked against the `mapmeld/preeti` converter. Three keys disagree between published charts and are marked `verify` in `src/layouts/preeti.ts`: `` ` ``, `<` and `>`. Corrections from Preeti typists are welcome.
- Extended Preeti glyphs reached with Alt codes (å, Í and others) are not supported, because they cannot be typed on a standard keyboard.

## License

MIT. The Romanized and Traditional maps come from [nepalify](https://github.com/suvash/nepalify) (ISC); see `NOTICE`.
