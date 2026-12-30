import { test } from "node:test";
import assert from "node:assert/strict";

import { chosenFiles, condense, mergeCredits, originalName } from "../lib.ts";

const known = ["Yumeng Zhu", "Chen Hao", "Tian Fangfang"];
const prefilled = {
  "*": "Yumeng Zhu",
  "1": "Chen Hao",
  "2": "Tian Fangfang",
  "3": "",
  "4": "",
  "5": "",
  "6": "",
};
const six = (...names: string[]) =>
  Object.fromEntries(names.map((name, index) => [String(index + 1), name]));

test("a picture is chosen with a number, alone or before its name", () => {
  const files = ["1.jpg", "2.opera_54.jpg", "10.jpg", "opera_1.jpg"];

  assert.deepEqual(chosenFiles(files, "1"), ["1.jpg"]);
  assert.deepEqual(chosenFiles(files, "2"), ["2.opera_54.jpg"]);
  assert.deepEqual(chosenFiles(files, "3"), []);
  assert.equal(originalName("2.opera_54.jpg"), "opera_54.jpg");
  assert.equal(originalName("2.opera_54.jpg.jxl"), "opera_54.jpg");
});

test("the credits found replace the prefilled ones", () => {
  const found = six("Yumeng Zhu", "Yumeng Zhu", "Chen Hao", "Chen Hao", "", "");

  assert.deepEqual(mergeCredits(found, prefilled, known), found);
});

test("a credit written by hand is kept", () => {
  const found = six(...Array(6).fill("Chen Hao"));

  assert.equal(
    mergeCredits(found, { ...prefilled, "4": "Someone Else" }, known)["4"],
    "Someone Else",
  );
  assert.equal(
    // the picture 6 is not recognised, but was credited after the prefill
    mergeCredits({ ...found, "6": "" }, { "*": "Chen Hao" }, known)["6"],
    "Chen Hao",
  );
});

test("the most frequent credit becomes the default one", () => {
  assert.deepEqual(condense(six("A", "B", "A", "A", "C", "A")), {
    "2": "B",
    "5": "C",
    "*": "A",
  });
  assert.deepEqual(condense(six("A", "A", "A", "A", "A", "A")), { "*": "A" });
});

test("a missing credit never takes the name of someone else", () => {
  const credits = six("A", "A", "", "A", "A", "A");

  assert.deepEqual(condense(credits), credits);
});
