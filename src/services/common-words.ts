// The green words of a wrong guess: those that are also in the answer.

import { highlight, splitWords } from "./search.ts";

// Words that say nothing about the answer: they are only highlighted between
// two words in common, as in "United States of America"
const LINKING_WORDS = new Set(
  (
    "the of and in at for to on by an " + // English
    "de du des la le les et au aux en sur " + // French
    "el los las del al " + // Spanish
    "di da do dos das dei della delle " + // Italian, Portuguese
    "der die dem den von zu am im und " + // German
    "van het og"
  ).split(" "),
);

export const highlightCommonWords = (
  guess: string,
  answer: string,
  tag = "b",
): string => {
  const guessed = splitWords(guess);
  const expected = new Set(splitWords(answer));
  const isCommon = (word: string | undefined) =>
    !!word && !LINKING_WORDS.has(word) && expected.has(word);

  const patterns: string[] = [];
  guessed.forEach((word, i) => {
    if (!isCommon(word)) {
      return;
    }
    patterns.push(` ${word} `);

    // neighbours are highlighted together, with the words that link them
    let next = i + 1;
    while (LINKING_WORDS.has(guessed[next])) {
      next++;
    }
    if (isCommon(guessed[next])) {
      patterns.push(` ${guessed.slice(i, next + 1).join(" ")} `);
    }
  });

  return highlight(guess, patterns, tag);
};
