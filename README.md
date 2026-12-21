# nepali-keyboard-layouts

Monorepo for:

- **[`@shreedhar/nepali-keyboard-layouts`](packages/nepali-keyboard-layouts)** — Romanized, Traditional and real Preeti typing that produces Unicode Nepali.
- **[Playground](apps/playground)** — try the layouts: on-screen keyboard, practice sentences with WPM/accuracy, free writing, and a Preeti → Unicode converter.

```sh
npm install
npm test          # library unit tests
npm run dev       # playground on http://localhost:5173
npm run build     # library dist + playground dist
```

Publish the library (maintainer):

```sh
cd packages/nepali-keyboard-layouts
npm publish --access public   # runs typecheck, tests and build first
```
