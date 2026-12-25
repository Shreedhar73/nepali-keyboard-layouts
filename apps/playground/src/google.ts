/**
 * Word suggestions from Google Input Tools: `namaste` → नमस्ते, नमसते, …
 *
 * This is the public address Google's own demo page uses. It needs no key, but
 * it is undocumented, so it can change or stop at any time. Every word asked
 * about is sent to Google: playground only, never for private text.
 */
const cache = new Map<string, string[]>();

/** Suggestions for a word asked about before, without a request. */
export const cached = (word: string): string[] | undefined => cache.get(word);

/** Best suggestion first. Throws when Google cannot be reached or refuses. */
export async function fetchSuggestions(word: string, signal?: AbortSignal): Promise<string[]> {
  const known = cache.get(word);
  if (known) return known;
  const query = new URLSearchParams({
    text: word,
    itc: "ne-t-i0-und",
    num: "5",
    cp: "0",
    cs: "1",
    ie: "utf-8",
    oe: "utf-8",
    app: "demopage",
  });
  const response = await fetch(`https://inputtools.google.com/request?${query}`, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error(`Google Input Tools answered ${response.status}`);
  const words = parse(await response.json());
  cache.set(word, words);
  return words;
}

/** `["SUCCESS", [["namaste", ["नमस्ते", …], …]]]` */
function parse(data: unknown): string[] {
  if (!Array.isArray(data) || data[0] !== "SUCCESS") throw new Error("Unexpected answer from Google Input Tools");
  const words: unknown = data[1]?.[0]?.[1];
  return Array.isArray(words) ? words.filter((w): w is string => typeof w === "string") : [];
}
