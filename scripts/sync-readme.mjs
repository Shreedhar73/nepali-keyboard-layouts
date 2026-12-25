// Builds the root README from the package README, so the GitHub front page and
// npm show the same guide. Run `npm run readme` after editing the package README.
import { readFileSync, writeFileSync } from "node:fs";

const PKG = "packages/nepali-keyboard-layouts";
const source = readFileSync(`${PKG}/README.md`, "utf8");

// Paths relative to the package must point into it from the repo root.
const guide = source
  .replaceAll("`src/layouts/preeti.ts`", `[\`src/layouts/preeti.ts\`](${PKG}/src/layouts/preeti.ts)`)
  .replace("see `NOTICE`.", `see [\`NOTICE\`](${PKG}/NOTICE).`)
  .replace(/(7\. \[How Preeti differs from Traditional\]\(#how-preeti-differs-from-traditional\))/, "$1\n8. [This repository](#this-repository)")
  .replace(/\n## License\n[\s\S]*$/, "");

const repo = `
## This repository

| Folder | What it is |
|---|---|
| [\`${PKG}\`](${PKG}) | The npm package. |
| [\`apps/playground\`](apps/playground) | The [live demo](https://shreedhar73.github.io/nepali-keyboard-layouts/). Every push to \`main\` deploys it to GitHub Pages. Its उच्चारण tab sends the words typed there to Google Input Tools for suggestions; the library itself never uses the network. |

\`\`\`sh
npm install
npm test          # library unit tests
npm run dev       # demo at the URL Vite prints
npm run build     # library dist + demo dist
npm run readme    # rebuild this README from the package README
\`\`\`

### Publishing a new version

\`\`\`sh
cd ${PKG}
npm version patch   # or minor / major
npm publish         # runs typecheck, tests and build first; publishes publicly
git push --follow-tags
\`\`\`

## License

MIT. The Romanized and Traditional maps come from [nepalify](https://github.com/suvash/nepalify) (ISC); see [\`NOTICE\`](${PKG}/NOTICE).
`;

const header = "<!-- Generated from packages/nepali-keyboard-layouts/README.md by `npm run readme`. Edit that file instead. -->\n\n";
writeFileSync("README.md", header + guide.trimEnd() + "\n" + repo);
console.log("README.md updated");
