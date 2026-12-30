import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";

// Some websites sort their sizes in folders (/small/a.jpg, /large/a.jpg), and
// others give the same name to different pictures (/project/1.jpg, /team/1.jpg).
// The address cannot tell: the pictures themselves are compared.

const SIDE = 32;

const magick = (bytes, ...args) =>
  execFileSync("magick", ["-[0]", "-auto-orient", ...args], {
    input: bytes,
    stdio: ["pipe", "pipe", "ignore"],
    maxBuffer: 1024 * 1024,
  });

// Real size of a picture, and a tiny grey version of it to compare
const describe = (path) => {
  const bytes = readFileSync(path);
  const [width, height] = magick(bytes, "-format", "%w %h", "info:")
    .toString()
    .split(" ")
    .map(Number);
  const pixels = magick(
    bytes,
    ...["-background", "white", "-alpha", "remove", "-colorspace", "Gray"],
    ...["-resize", `${SIDE}x${SIDE}!`, "-depth", "8", "gray:-"],
  );

  return { width, height, pixels };
};

const isSamePicture = (a, b) => {
  const ratio = a.width / a.height / (b.width / b.height);
  const difference =
    a.pixels.reduce(
      (sum, pixel, index) => sum + Math.abs(pixel - b.pixels[index]),
      0,
    ) / a.pixels.length;

  return Math.abs(ratio - 1) < 0.03 && difference < 4;
};

// The pictures that exist in a larger version among the others
export const smallerCopies = (pictures) => {
  const kept = [];
  const copies = [];
  for (const picture of [...pictures].sort(
    (a, b) => b.width * b.height - a.width * a.height,
  )) {
    (kept.some((larger) => isSamePicture(larger, picture))
      ? copies
      : kept
    ).push(picture);
  }

  return copies;
};

// `files` were all called `name` on the website
export const keepLargest = (directory, name, files) => {
  let copies;
  try {
    copies = smallerCopies(
      files.map((file) => ({ file, ...describe(join(directory, file)) })),
    ).map(({ file }) => file);
  } catch (error) {
    console.warn(`⚠️  ${name}: sizes not compared (${error.message})`);
    return 0;
  }

  copies.forEach((file) => unlinkSync(join(directory, file)));
  const [file, ...others] = files.filter((file) => !copies.includes(file));
  if (!others.length && !existsSync(join(directory, name))) {
    renameSync(join(directory, file), join(directory, name));
  }

  return copies.length;
};
