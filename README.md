# nepali-keyboard-layouts

Type Unicode Nepali with Romanized, Traditional or real Preeti keystrokes.

**[Live demo →](https://shreedhar73.github.io/nepali-keyboard-layouts/)** · **[npm package →](https://www.npmjs.com/package/@shreedhar/nepali-keyboard-layouts)**

This repo holds:

- **[`@shreedhar/nepali-keyboard-layouts`](packages/nepali-keyboard-layouts)**: the library. Quick start, which layout to pick, React / Vue / plain HTML examples, recipes, FAQ and API are in [its README](packages/nepali-keyboard-layouts/README.md).
- **[Playground](apps/playground)**: the demo site. Practice sentences with speed and accuracy, free writing, an on-screen keyboard that shows the next key and finger, and light and dark themes. Every push to `main` deploys it to GitHub Pages.

```sh
npm install
npm test          # library unit tests
npm run dev       # playground at the URL Vite prints
npm run build     # library dist + playground dist
```

## Publishing the library

```sh
cd packages/nepali-keyboard-layouts
npm version patch   # or minor / major
npm publish         # runs typecheck, tests and build first; publishes publicly
git push --follow-tags
```

## License

MIT
