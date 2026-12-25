import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

import { fetchSuggestions } from "../src/google/fetch.ts";

const realFetch = globalThis.fetch;
afterEach(() => void (globalThis.fetch = realFetch));

/** Answer every request with `body`; returns the addresses asked for. */
function answer(body: unknown, status = 200): URL[] {
  const asked: URL[] = [];
  globalThis.fetch = async (url) => {
    asked.push(new URL(String(url)));
    return new Response(JSON.stringify(body), { status });
  };
  return asked;
}

test("fetchSuggestions returns the words, best first, and asks only once per word", async () => {
  const asked = answer(["SUCCESS", [["krishi", ["कृषि", "कृषी"], [], {}]]]);
  assert.deepEqual(await fetchSuggestions("krishi"), ["कृषि", "कृषी"]);
  assert.deepEqual(await fetchSuggestions("krishi"), ["कृषि", "कृषी"]);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].host, "inputtools.google.com");
  assert.equal(asked[0].searchParams.get("text"), "krishi");
  assert.equal(asked[0].searchParams.get("itc"), "ne-t-i0-und");
});

test("fetchSuggestions escapes the word, so it cannot change the request", async () => {
  const asked = answer(["SUCCESS", [["a&num=9", ["आ"], [], {}]]]);
  await fetchSuggestions("a&num=9");
  assert.equal(asked[0].searchParams.get("text"), "a&num=9");
  assert.deepEqual(asked[0].searchParams.getAll("num"), ["5"]);
});

test("fetchSuggestions throws on a refusal or an unknown answer, and does not remember it", async () => {
  answer({}, 429);
  await assert.rejects(fetchSuggestions("ghar"), /429/);
  answer(["FAILED_TO_PARSE_REQUEST_BODY"]);
  await assert.rejects(fetchSuggestions("ghar"), /Unexpected answer/);
  answer(["SUCCESS", [["ghar", ["घर"], [], {}]]]);
  assert.deepEqual(await fetchSuggestions("ghar"), ["घर"]);
});

test("the main entry has no network code", async () => {
  const main = await import("../src/index.ts");
  assert.ok(!("fetchSuggestions" in main) && !("attachSuggestions" in main));
});
