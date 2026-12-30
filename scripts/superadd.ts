// Prepares a new day from the page of a project, on ArchDaily above all:
//
//   task superadd https://www.archdaily.com/1186819/shanghai-grand-opera-house-snohetta
//
// 1. reads the name, architects, place, year, category and photographers
// 2. adds the entry to data.json for the next free day (like `add`)
// 3. downloads the pictures of the page in sources/<day>/ (like `download`),
//    with the photographer of each one in credits.json
//
// Then choose six pictures, put their number in front of their name, and run
// `task convert <day>`, which also writes the credit of each one.

import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { encodeHex } from "jsr:@std/encoding@1/hex";
import { format } from "prettier";

import { withImageID } from "./download/utils.js";
import { nextFreeDay } from "./next-day.ts";
import { buildAnswer, nameKey, parseTarget } from "./propose/lib.ts";
import {
  architectsIn,
  isArchDaily,
  knownSpelling,
  parseGallery,
  parsePage,
  prefillCopyrights,
  rankPhotographers,
  similarArchitects,
} from "./superadd/lib.ts";
import config from "../src/config.json" with { type: "json" };

type Project = { answer: string; days: number[]; links?: string[] };

const DATA = "src/assets/data.json";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3";

const fail = (message: string): never => {
  console.error(`%c${message}`, "color: red");
  Deno.exit(1);
};

const args = parseArgs(Deno.args, {
  string: ["_", "credits"],
  boolean: ["dry-run", "force"],
});
const address = String(args._[0] || "");
if (!/^https?:\/\//.test(address) || !URL.canParse(address)) {
  fail("Usage: superadd <URL> [--credits NAME] [--dry-run] [--force]");
}
if (parseTarget(address)) {
  fail(
    `Wikipedia and Wikidata have their own command: task propose ${address}`,
  );
}

const link = isArchDaily(address) ? address.split(/[?#]/)[0] : address;

const fetchPage = async (url: string): Promise<string> => {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`${response.status} from ${url}`);
  }

  return response.text();
};

// --- 1. the page -----------------------------------------------------------

const page = parsePage(
  link,
  await fetchPage(link).catch((error) => fail(error.message)),
);
const images = page.gallery
  ? await fetchPage(page.gallery)
      .then((html) => parseGallery(html, page.architects))
      .catch((error) => {
        console.warn(
          `%cNo credit per picture: ${error.message}`,
          "color: orange",
        );
        return [];
      })
  : [];
const photographers = rankPhotographers(images, page.photographers);

// --- 2. data.json ----------------------------------------------------------

const data: Project[] = JSON.parse(await Deno.readTextFile(DATA));
const knownCountries = [
  ...new Set(data.map(({ answer }) => answer.split(", ").pop() as string)),
];
const knownArchitects = architectsIn(data.map(({ answer }) => answer));
const architects = page.architects.map((name) =>
  knownSpelling(name, knownArchitects),
);
const answer = buildAnswer(
  {
    label: page.name,
    architects,
    city: page.city,
    country: page.country,
    instanceOf: [],
    styles: [],
  },
  knownCountries,
);

const twin = data.find(
  (project) =>
    project.links?.includes(link) ||
    (page.name && nameKey(project.answer) === nameKey(answer)),
);
if (twin && !args.force) {
  fail(
    `Already in data.json (days ${twin.days.join(", ")}): ${twin.answer}\n` +
      `Use \`task replay ${twin.days[0]}\` to play it again, or --force.`,
  );
}

const day = nextFreeDay(data, config.SKIPPED_DAYS);
const entry = {
  answer,
  days: [day],
  copyrights: [prefillCopyrights(photographers)],
  years: page.year,
  links: [link],
  categories: [...(args.credits ? ["community"] : []), ...page.categories],
  ...(args.credits ? { credits: args.credits } : {}),
};

console.log(`%cDay ${day}`, "color: green");
console.log(JSON.stringify(entry, null, 2));

for (const name of architects) {
  const similar = similarArchitects(name, knownArchitects);
  if (similar.length) {
    console.log(
      `%c“${name}”: data.json also has ${similar.join(", ")}`,
      "color: orange",
    );
  }
}

const missing = Object.entries({
  name: page.name,
  architects: page.architects.length,
  place: page.country,
  years: page.year,
  photographers: photographers.length,
  categories: page.categories.length,
})
  .filter(([, value]) => !value)
  .map(([field]) => field);
if (missing.length) {
  console.log(
    `%cNot found, to complete by hand: ${missing.join(", ")}`,
    "color: orange",
  );
}

if (args["dry-run"]) {
  console.log("\n(dry run: nothing written)");
  Deno.exit(0);
}

data.push(entry);
await Deno.writeTextFile(
  DATA,
  await format(JSON.stringify(data, null, 2), { parser: "json" }),
);

// --- 3. the pictures -------------------------------------------------------

const { success } = await new Deno.Command("node", {
  args: ["./scripts/download/cli.js", link, String(day)],
  stdout: "inherit",
  stderr: "inherit",
}).output();
if (!success) {
  fail(
    `Day ${day} is in data.json, but the download failed. To try again:\n` +
      `  make download URL=${link} DAY=${day}`,
  );
}

const directory = `sources/${day}`;
const credits: Record<string, unknown> = {};
for (const { id, file, link: picture, credit } of images) {
  // two pictures of a page may have the same name: `download` then adds their id
  for (const name of [withImageID(file, id), file]) {
    const bytes = await Deno.readFile(`${directory}/${name}`).catch(() => null);
    if (bytes) {
      // pictures get renamed 1 to 6: their content identifies them
      credits[encodeHex(await crypto.subtle.digest("SHA-256", bytes))] = {
        file: name,
        credit,
        license: "©",
        page: `${link}/${picture}`,
      };
      break;
    }
  }
}
const credited = Object.keys(credits).length;
if (credited) {
  await Deno.writeTextFile(
    `${directory}/credits.json`,
    JSON.stringify(credits, null, 2),
  );
}

console.log(
  `
%cDay ${day} added to data.json, pictures in ${directory}/`,
  "color: green",
);
console.log(`Next:
  1. check the entry in data.json
  2. choose six pictures in ${directory}/ and name them 1.… to 6.… (1 is the hardest)
  3. task convert ${day}    ${
    credited
      ? `resizes them, with the right photographer on each (${credited} pictures known)`
      : "resizes them; fill the credits in data.json"
  }
  http://localhost:4000/day/${day}`);
