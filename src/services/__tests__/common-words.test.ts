import { test } from "node:test";
import assert from "node:assert/strict";

import { highlightCommonWords } from "../common-words.ts";

test("only whole words are highlighted", () => {
  const answer = "The Museum of Le Corbusier / Andrew Finl / Rome, Italy";
  assert.equal(
    highlightCommonWords("Roman Pantheon / Chrysler / Rome, Finland", answer),
    "Roman Pantheon / Chrysler / <b>Rome</b>, Finland",
  );
});

test("accents do not matter", () => {
  assert.equal(
    highlightCommonWords("Unité / Québec", "Unite / Quebec, Canada"),
    "<b>Unité</b> / <b>Québec</b>",
  );
});

test("linking words are only highlighted between words in common", () => {
  const answer =
    "Museum of the City / New York, United States of America (USA)";
  assert.equal(
    highlightCommonWords(
      "House of the Sea / Boston, United States of America (USA)",
      answer,
    ),
    "House of the Sea / Boston, <b>United States of America</b> (<b>USA</b>)",
  );
});

test("the guess is escaped", () => {
  assert.equal(highlightCommonWords("<i>Rome", "Milan"), "&lt;i&gt;Rome");
  assert.equal(highlightCommonWords("", "Milan"), "");
});
