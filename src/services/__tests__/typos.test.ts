import { test } from "node:test";
import assert from "node:assert/strict";

import { closestWords, countTypos } from "../typos.ts";

test("countTypos counts letters added, missing, replaced or swapped", () => {
  assert.equal(countTypos("gehry", "gehry", 2)?.whole, 0);
  assert.equal(countTypos("gehrry", "gehry", 2)?.whole, 1);
  assert.equal(countTypos("gehr", "gehry", 2)?.whole, 1);
  assert.equal(countTypos("gahry", "gehry", 2)?.whole, 1);
  assert.equal(countTypos("ghery", "gehry", 2)?.whole, 1);
});

test("countTypos does not blame a word that is not finished", () => {
  assert.deepEqual(countTypos("niem", "niemeyer", 1), { soFar: 0, whole: 4 });
});

test("countTypos gives up above the maximum", () => {
  assert.equal(countTypos("louvre", "gehry", 2), undefined);
});

test("closestWords finds the word meant", () => {
  const words = ["niemeyer", "gehry", "gherkin", "saarinen", "calatrava"];
  assert.deepEqual(closestWords("niemayer", words), ["niemeyer"]);
  assert.deepEqual(closestWords("niema", words), ["niemeyer"]);
  assert.deepEqual(closestWords("gherry", words), ["gehry"]);
  assert.deepEqual(closestWords("sarinen", words), ["saarinen"]);
  assert.deepEqual(closestWords("calatrva", words), ["calatrava"]);
});

test("closestWords does not guess from short or unknown words", () => {
  assert.deepEqual(closestWords("geh", ["gehl"]), []);
  assert.deepEqual(closestWords("qwertyuiop", ["gehry", "niemeyer"]), []);
});
