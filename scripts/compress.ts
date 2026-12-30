// Makes the pictures of a day much lighter, to keep them for a long time:
//
//   task compress 1645 [1644 …] [--dry-run]
//
// Large JPEG and PNG files of sources/<day>/ become lighter:
// - the six chosen pictures ("1.name.jpg") become JPEG XL without any loss:
//   `djxl 1.name.jpg.jxl 1.name.jpg` gives the original back, and `convert`
//   does it by itself (about 15 % lighter);
// - the others become AVIF, very close to the original, with all their pixels
//   and their colour profile (about 80 % lighter).
// The original only goes to the trash once the new file has been read again and
// compared with it.

import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { encodeHex } from "jsr:@std/encoding@1/hex";

import { chosenFiles } from "./credits/lib.ts";

const QUALITY = "80"; // no visible difference at full size
const MIN_SIZE = 1_000_000; // below, there is little to gain
const MAX_RATIO = 0.8; // a picture already well compressed is left alone
const PICTURES = ["1", "2", "3", "4", "5", "6"];
const MIN_PSNR = 35; // dB; below, something went wrong
const WORKERS = 3; // a picture of 100 megapixels needs more than 1 GB

const args = parseArgs(Deno.args, { string: ["_"], boolean: ["dry-run"] });
const days = args._.map(String);
if (!days.length || days.some((day) => !/^[\w-]+$/.test(day))) {
  console.log("%cUsage: compress <DAY> [<DAY>…] [--dry-run]", "color: red");
  Deno.exit(1);
}

const run = async (command: string, ...args: string[]): Promise<string> => {
  const { success, stdout, stderr } = await new Deno.Command(command, {
    args,
    env: { MAGICK_THREAD_LIMIT: "2" },
  }).output();
  if (!success) {
    throw new Error(new TextDecoder().decode(stderr).trim().split("\n")[0]);
  }

  return new TextDecoder().decode(stdout);
};

const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;
const hash = async (path: string) =>
  encodeHex(await crypto.subtle.digest("SHA-256", await Deno.readFile(path)));
const exists = (path: string) =>
  Deno.stat(path).then(
    () => true,
    () => false,
  );

const dimensions = (path: string) =>
  run("magick", path, "-auto-orient", "-format", "%wx%h", "info:");

const toAvif = (original: string, copy: string) =>
  run(
    "magick",
    ...[original, "-auto-orient", "-quality", QUALITY],
    ...["-define", "heic:speed=7", "-define", "heic:chroma=444", copy],
  );

// Same dimensions, and same picture once both are reduced
const checkAvif = async (original: string, copy: string) => {
  const [before, after] = [await dimensions(original), await dimensions(copy)];
  if (before !== after) {
    throw new Error(`${before} became ${after}`);
  }
  const similarity = await run(
    "magick",
    ...["(", original, "-auto-orient", "-resize", "1600x1600", ")"],
    ...["(", copy, "-resize", "1600x1600", ")"],
    ...["-metric", "PSNR", "-compare", "-format", "%[distortion]", "info:"],
  );
  // ImageMagick gives it from 0 to 1, for 0 to 120 dB
  const psnr = parseFloat(similarity) * 120;
  if (!(psnr >= MIN_PSNR)) {
    throw new Error(`the copy is too different (${psnr.toFixed(0)} dB)`);
  }
};

// Lossless: a JPEG is only packed better, a PNG keeps every pixel
const toJxl = (original: string, copy: string) =>
  run(
    "cjxl",
    ...[original, copy, "--distance=0", "--lossless_jpeg=1"],
    ...["--num_threads=2", "--quiet"],
  );

// `djxl` must give back the same file for a JPEG, the same pixels for a PNG
const checkJxl = async (original: string, copy: string) => {
  const restored = `${copy}.${original.split(".").pop()}`;
  try {
    await run("djxl", copy, restored, "--num_threads=2", "--quiet");
    if ((await hash(original)) === (await hash(restored))) {
      return;
    }
    const pixels = (path: string) =>
      run("magick", path, "-format", "%wx%h %#", "info:");
    if (
      !/\.png$/i.test(original) ||
      (await pixels(original)) !== (await pixels(restored))
    ) {
      throw new Error("the original cannot be restored exactly");
    }
  } finally {
    if (await exists(restored)) {
      await Deno.remove(restored);
    }
  }
};

type Result = { before: number; after: number };

const compress = async (
  directory: string,
  file: string,
  chosen: boolean,
  credits: Record<string, unknown> | undefined,
): Promise<Result | undefined> => {
  const original = `${directory}/${file}`;
  const target = chosen
    ? `${original}.jxl`
    : original.replace(/\.[^.]+$/, ".avif");
  const temporary = `${directory}/.${crypto.randomUUID()}.${chosen ? "jxl" : "avif"}`;
  const before = (await Deno.stat(original)).size;
  if (await exists(target)) {
    console.log(`  ${file}  skipped: ${target} already exists`);
    return undefined;
  }

  try {
    await (chosen ? toJxl : toAvif)(original, temporary);
    const after = (await Deno.stat(temporary)).size;
    if (after > before * (chosen ? 1 : MAX_RATIO)) {
      return undefined;
    }
    await (chosen ? checkJxl : checkAvif)(original, temporary);
    console.log(
      `  ${file}  ${megabytes(before)} -> ${megabytes(after)}` +
        (chosen ? "  (lossless)" : ""),
    );
    if (args["dry-run"]) {
      return { before, after };
    }

    // `credits` recognises a picture by its content: add the new one
    const known = credits?.[await hash(original)];
    if (credits && known) {
      credits[await hash(temporary)] = known;
      Deno.writeTextFileSync(
        `${directory}/credits.json`,
        JSON.stringify(credits, null, 2),
      );
    }
    await run("trash", "--stopOnError", original);
    if (await exists(original)) {
      throw new Error("it could not go to the trash");
    }
    await Deno.rename(temporary, target);

    return { before, after };
  } catch (error) {
    console.warn(
      `%c  ${file}  kept as it is: ${(error as Error).message}`,
      "color: orange",
    );
    return undefined;
  } finally {
    if (await exists(temporary)) {
      await Deno.remove(temporary);
    }
  }
};

const total: Result = { before: 0, after: 0 };
for (const day of days) {
  const directory = `sources/${day}`;
  const files: string[] = [];
  const names: string[] = [];
  try {
    for await (const { name, isFile } of Deno.readDir(directory)) {
      names.push(name);
      if (
        isFile &&
        /\.(jpe?g|png)$/i.test(name) &&
        (await Deno.stat(`${directory}/${name}`)).size >= MIN_SIZE
      ) {
        files.push(name);
      }
    }
  } catch {
    console.warn(`%c${directory} does not exist`, "color: orange");
    continue;
  }
  // Once in AVIF, a picture chosen later would have lost its original
  const chosen = PICTURES.flatMap((picture) => chosenFiles(names, picture));
  if (
    /^\d+$/.test(day) &&
    PICTURES.some((picture) => !chosenFiles(names, picture).length)
  ) {
    console.warn(
      `%c${directory} skipped: choose its six pictures first`,
      "color: orange",
    );
    continue;
  }
  const credits = (await exists(`${directory}/credits.json`))
    ? JSON.parse(await Deno.readTextFile(`${directory}/credits.json`))
    : undefined;

  console.log(`%c${directory}: ${files.length} large pictures`, "color: green");
  files.sort();
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let file = files.shift(); file; file = files.shift()) {
        const result = await compress(
          directory,
          file,
          chosen.includes(file),
          credits,
        );
        total.before += result?.before || 0;
        total.after += result?.after || 0;
      }
    }),
  );
}

console.log(
  `%c${megabytes(total.before)} -> ${megabytes(total.after)}` +
    (args["dry-run"]
      ? " (dry run: nothing changed)"
      : ", the originals are in the trash"),
  "color: green",
);
