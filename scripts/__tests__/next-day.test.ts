import { test } from "node:test";
import assert from "node:assert/strict";

import { nextFreeDay } from "../next-day.ts";

test("nextFreeDay follows the last day with a project", () => {
  assert.equal(nextFreeDay([{ days: [1, 3] }, { days: [2] }], [0]), 4);
});

test("nextFreeDay follows a skipped day at the end", () => {
  assert.equal(nextFreeDay([{ days: [1, 2] }], [3]), 4);
});

test("nextFreeDay ignores skipped days already passed", () => {
  assert.equal(nextFreeDay([{ days: [1, 3] }], [2]), 4);
});

test("nextFreeDay starts at 1 without any day", () => {
  assert.equal(nextFreeDay([], []), 1);
});
