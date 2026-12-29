// Fills the picture credits of a day prepared with `superadd` or `propose`:
//
//   task credits 1600        (`task convert 1600` does it too)
//
// The six pictures chosen in sources/<day>/ ("1.jpg" or "1.name.jpg") are
// recognised in credits.json by their content, or by their name when they were
// edited.

import { encodeHex } from "jsr:@std/encoding@1/hex";
import { format } from "prettier";

import {
  chosenFiles,
  condense,
  type Copyrights,
  mergeCredits,
  originalName,
} from "./credits/lib.ts";

type Source = { file: string; credit: string; license: string; page: string };

const day = Number(Deno.args[0]);
const dataFile = Deno.args[1] || "src/assets/data.json";
const directory = `${Deno.args[2] || "sources"}/${day}`;
if (!Deno.args[0] || !Number.isInteger(day)) {
  console.log("%cUsage: credits <DAY>", "color: red");
  Deno.exit(1);
}

const sources: Record<string, Source> = JSON.parse(
  await Deno.readTextFile(`${directory}/credits.json`),
);
const data = JSON.parse(await Deno.readTextFile(dataFile));
const project = data.find(({ days }: { days: number[] }) => days.includes(day));
if (!project) {
  console.error(`%cDay ${day} is not in data.json`, "color: red");
  Deno.exit(1);
}

const files: string[] = [];
for await (const entry of Deno.readDir(directory)) {
  if (entry.isFile) {
    files.push(entry.name);
  }
}

const found: Copyrights = {};
const notes: Record<string, string> = {};
for (const picture of ["1", "2", "3", "4", "5", "6"]) {
  const [file, ...others] = chosenFiles(files, picture);
  if (!file || others.length) {
    notes[picture] = file
      ? `several pictures: ${[file, ...others].join(", ")}`
      : "no picture yet";
    continue;
  }
  const bytes = await Deno.readFile(`${directory}/${file}`);
  const source =
    sources[encodeHex(await crypto.subtle.digest("SHA-256", bytes))] ||
    Object.values(sources).find((other) => other.file === originalName(file));
  found[picture] = source?.credit || "";
  notes[picture] = source
    ? `[${source.license}]  ${source.page}`
    : `${file} is not in credits.json`;
}

const index = project.days.indexOf(day);
while (project.copyrights.length <= index) {
  project.copyrights.push({});
}
const credits = mergeCredits(
  found,
  project.copyrights[index],
  Object.values(sources).map(({ credit }) => credit),
);
project.copyrights[index] = condense(credits);

const missing: string[] = [];
for (const [picture, credit] of Object.entries(credits)) {
  const byHand =
    credit && credit !== found[picture] ? "  (kept as written)" : "";
  console.log(`  ${picture}  ${credit || "?"}${byHand}  ${notes[picture]}`);
  if (!credit) {
    missing.push(picture);
  }
}

await Deno.writeTextFile(
  dataFile,
  await format(JSON.stringify(data, null, 2), { parser: "json" }),
);
console.log(
  missing.length
    ? `%cCredits written, except for picture ${missing.join(", ")}: to complete in data.json`
    : "%cCredits written for the six pictures",
  missing.length ? "color: orange" : "color: green",
);
