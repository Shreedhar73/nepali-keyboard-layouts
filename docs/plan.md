# Plan: nepali-keyboard-layouts

An npm library that turns keystrokes into Unicode Devanagari under three Nepali
layouts, plus a playground app to try them.

- **Romanized**: phonetic (`k` → क). Map from nepalify (ISC).
- **Traditional**: the Nepali Traditional Unicode layout, in logical order (`s` then `l` → कि). Map from nepalify (ISC).
- **Preeti**: the legacy Preeti font's key positions *and typing order*:
  - ि is typed before its consonant (`ls` → कि).
  - Reph `{` is typed after its syllable (`sd{` → कर्म).
  - Vowels are built from parts (`cf]` → ओ).
  - `m` is a modifier (`km` → फ).
  - A half form plus `f` gives the full letter (`if` → ष).
  - Output is always Unicode.

Motivation: a production app labelled nepalify's Traditional layout
"Preeti", and Preeti typists found it was not Preeti.

## Design

- Core: `typeKey(layout, beforeCaret, key, options) → { deleteBefore, insert } | null`.
  - A pure function. Preeti's context rules read the text before the caret.
  - A pending ikar is stored in the text as ZWNJ + ि, so no hidden state is needed.
    A caret move or a page reload cannot desync it.
- `attach(element, options)`: a DOM helper. It listens to `beforeinput` and writes the value through the native setter, then fires an `input` event, so React-controlled inputs see the change.
- `convert(text, layout)`: folds keystrokes through `typeKey`. With `preeti` it doubles as a legacy Preeti → Unicode converter.
- `keyLabel(layout, key)`: on-screen keyboard labels.
- Option `digits: "devanagari" | "ascii"`. Some apps need ASCII digits.

## Tasks

- [x] Repo scaffold: npm workspaces, MIT license, gitignore — root `package.json`, `LICENSE`, `.gitignore`
- [x] Layout maps — `packages/nepali-keyboard-layouts/src/layouts/{romanized,traditional,preeti}.ts`
- [x] Engine with Preeti rules — `src/engine.ts`, `src/index.ts`. Added after testing: a rakar typed after an ikar that has already resolved still joins the cluster (`lk|` → प्रि).
- [x] DOM helper — `src/dom.ts`. Also turns a leftover pending ikar into ि on blur. Verified in a browser, not with a unit test.
- [x] Unit tests (node --test) — `test/engine.test.ts`, 14 tests. The Romanized and Traditional maps were also diffed against nepalify on all 94 printable ASCII keys: 0 differences.
- [x] Package build (tsup, ESM+CJS+d.ts), README with key charts and the unverified-keys caveat
- [x] Playground: layout switcher, on-screen keyboard, practice with sample text + WPM/accuracy, free writing, Preeti converter — `apps/playground/`
- [x] Verify: typecheck, tests, build, playground driven in a browser at desktop and 375px. Driven by Playwright with Brave, since the Chrome extension wasn't connected. Real keystrokes in all four modes, pending ikar, mid-text insert, on-screen keys, Ctrl+Space, ASCII-digit option, practice (100% on a clean run), converter. No console errors; 375px has no overflow. Fixed along the way: practice counted Preeti's in-between states as mistakes, the layout picker wrapped at 375px, and the favicon 404'd.
- [ ] GitHub repo under Shreedhar73 (after confirming visibility) + Pages deploy workflow
- [ ] Publish to npm: done by the owner with `npm publish --access public`
- [ ] Later, in the first consuming app: swap nepalify for this package (separate plan-with-me)
