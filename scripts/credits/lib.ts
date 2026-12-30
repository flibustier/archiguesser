// Pure helpers of `task credits` (unit-tested): from the six chosen pictures to
// the copyrights of a day in data.json.

export type Copyrights = Record<string, string>;

const PICTURES = ["1", "2", "3", "4", "5", "6"];

// "1.jpg" or "1.opera_54.jpg" -> the picture 1, like `convert` does
export const chosenFiles = (files: string[], picture: string): string[] =>
  files.filter((file) => file.startsWith(`${picture}.`));

// "1.opera_54.jpg" -> "opera_54.jpg", its name when it was downloaded, even
// once `compress` made it "1.opera_54.jpg.jxl"
export const originalName = (file: string): string =>
  file.replace(/^\d\./, "").replace(/\.jxl$/, "");

// `superadd` lists the photographers on the first pictures, before any is
// chosen: a "*" next to empty credits
const isPrefilled = (copyrights: Copyrights): boolean =>
  Boolean(copyrights["*"]) &&
  PICTURES.some((picture) => copyrights[picture] === "");

// The credit of each picture: the one found for it, unless another was written
// by hand (a name that `superadd` or `propose` does not know)
export const mergeCredits = (
  found: Copyrights,
  current: Copyrights,
  known: string[],
): Copyrights =>
  Object.fromEntries(
    PICTURES.map((picture) => {
      const written = current[picture] || current["*"] || "";
      const byHand = written && !known.includes(written);
      const kept = byHand || !isPrefilled(current) ? written : "";

      return [picture, byHand ? written : found[picture] || kept];
    }),
  );

// The most frequent credit becomes "*", as in most of data.json. An unknown
// credit must stay empty: with a "*", the game would show someone else's name.
export const condense = (credits: Copyrights): Copyrights => {
  const names = PICTURES.map((picture) => credits[picture]);
  const count = (name: string) =>
    names.filter((other) => other === name).length;
  const [main] = [...names].sort((a, b) => count(b) - count(a));
  if (names.some((name) => !name) || count(main) < 2) {
    return credits;
  }

  return Object.fromEntries([
    ...PICTURES.filter((picture) => credits[picture] !== main).map(
      (picture) => [picture, credits[picture]],
    ),
    ["*", main],
  ]);
};
