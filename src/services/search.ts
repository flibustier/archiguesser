// Search engine of the guessing form: ranks suggestions against what the
// player typed. Pure functions, no access to the page or to the data files.

import { closestWords } from "./typos.ts";

const MAX_SUGGESTIONS = 30;
const MIN_WORD_LENGTH = 2;

export interface ScoredSuggestion {
  suggestion: string;
  highlightedSuggestion: string;
  score: number;
}

export interface SearchResult {
  // best first, MAX_SUGGESTIONS at most
  suggestions: ScoredSuggestion[];
  // names left out of the list although they have as many words as the best
  hiddenCount: number;
  // words typed that are in no name, replaced by the closest ones
  misspelled: string[];
}

// --- text ----------------------------------------------------------------------

// letters that Unicode does not split into a plain letter and an accent
const PLAIN_LETTERS: Record<string, string> = {
  ø: "o",
  ł: "l",
  đ: "d",
  ð: "d",
  þ: "th",
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ı: "i",
};

export const normalize = (str: string): string =>
  str
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[øłđðþßæœı]/g, (letter) => PLAIN_LETTERS[letter])
    .replace(/[-–—+,/()[\]]/g, " ")
    .replace(/[’'.“”"!:]/g, "");

export const splitWords = (str: string): string[] =>
  normalize(str)
    .split(/\s+/)
    .filter((word) => word.length >= MIN_WORD_LENGTH);

const escapeHTML = (str: string): string =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// --- patterns --------------------------------------------------------------------

// A pattern is looked for in a normalized text that begins and ends with a
// space: "ando" can be anywhere, " im" begins a word, " saint " is a whole one.
const spaced = (str: string) => ` ${normalize(str)} `;

// Wraps what matches the patterns in the given tag, whatever the accents. The
// result is safe to use with v-html: the text is escaped, only the tags are
// HTML.
export const highlight = (
  text: string,
  patterns: string[],
  tag = "mark",
): string => {
  // where each letter of the normalized text comes from ("ß" gives two of them)
  const origins = [-1];
  [...text].forEach((letter, i) => {
    origins.push(...Array.from(normalize(letter), () => i));
  });
  const letters = [...text].map((letter) => ({ letter, isMarked: false }));

  const normalized = spaced(text);
  for (const pattern of patterns) {
    const start = pattern.length - pattern.trimStart().length;
    const end = pattern.trimEnd().length - 1;
    let at = normalized.indexOf(pattern);
    while (at !== -1) {
      for (let i = origins[at + start]; i <= origins[at + end]; i++) {
        letters[i].isMarked = true;
      }
      at = normalized.indexOf(pattern, at + 1);
    }
  }

  return letters
    .map(({ letter, isMarked }, i) => {
      const opens = isMarked && !letters[i - 1]?.isMarked;
      const closes = isMarked && !letters[i + 1]?.isMarked;

      return (
        (opens ? `<${tag}>` : "") +
        escapeHTML(letter) +
        (closes ? `</${tag}>` : "")
      );
    })
    .join("");
};

const SAME_WORDS = [
  ["st", "saint"],
  ["center", "centre"],
  ["theater", "theatre"],
  ["coliseum", "colosseum"],
];

const patternsOf = (word: string): string[] => {
  const others = SAME_WORDS.filter((words) => words.includes(word)).flat();
  // "st peter's" is Saint Peter
  if (word.length > 4 && word.endsWith("s")) {
    others.push(word.slice(0, -1));
  }

  return [
    // two letters are inside too many words: "im pei" is not "Maritime"
    word.length > 2 ? word : ` ${word}`,
    ...others.map((other) => ` ${other} `),
  ];
};

// --- the names, prepared once ------------------------------------------------------

interface Entry {
  suggestion: string;
  text: string;
  // what comes before the first "/": the name of the building
  name: string;
}

interface Index {
  entries: Entry[];
  vocabulary: string[];
}

const uniq = (array: string[]) => [...new Set(array)];

// the same list is searched at every key pressed
const indexes = new WeakMap<string[], Index>();

const indexOf = (suggestionList: string[]): Index => {
  let index = indexes.get(suggestionList);
  if (!index) {
    index = {
      entries: suggestionList.map((suggestion) => ({
        suggestion,
        text: spaced(suggestion),
        name: spaced(suggestion.split("/")[0]),
      })),
      vocabulary: uniq(suggestionList.flatMap(splitWords)),
    };
    indexes.set(suggestionList, index);
  }

  return index;
};

// --- ranking -------------------------------------------------------------------------

// What each word typed is worth: first of all being there, then as a whole
// word, or as the beginning of one (the player is still typing), then in the
// name of the building: "notre dame" is the cathedral before a house in
// Notre-Dame-de-Bliquetuit.
const FOUND = 100;
const WHOLE_WORD = 10;
const BEGINNING = 5;
const IN_NAME = 1;

const scorePattern = ({ text, name }: Entry, pattern: string): number => {
  if (!text.includes(pattern)) {
    return 0;
  }
  const word = pattern.trim();
  let score = FOUND;
  if (text.includes(` ${word} `)) {
    score += WHOLE_WORD;
  } else if (text.includes(` ${word}`)) {
    score += BEGINNING;
  }

  return name.includes(pattern) ? score + IN_NAME : score;
};

const wordsFound = (score: number) => Math.floor(score / FOUND);

export const searchNames = (
  searchTerms: string,
  suggestionList: string[],
): SearchResult => {
  const { entries, vocabulary } = indexOf(suggestionList);
  const misspelled: string[] = [];

  // the patterns of each word typed
  const wanted = uniq(splitWords(searchTerms)).map((word) => {
    const patterns = patternsOf(word);
    if (entries.some(({ text }) => patterns.some((p) => text.includes(p)))) {
      return patterns;
    }
    const closest = closestWords(word, vocabulary);
    if (closest.length > 0) {
      misspelled.push(word);
    }

    return closest.map((other) => ` ${other} `);
  });

  // the sort is stable: equal names stay in the order of the list
  const matches = entries
    .map((entry) => ({
      suggestion: entry.suggestion,
      score: wanted.reduce(
        (total, patterns) =>
          total + Math.max(0, ...patterns.map((p) => scorePattern(entry, p))),
        0,
      ),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);

  return {
    suggestions: matches
      .slice(0, MAX_SUGGESTIONS)
      .map(({ suggestion, score }) => ({
        suggestion,
        highlightedSuggestion: highlight(suggestion, wanted.flat()),
        score,
      })),
    hiddenCount: matches
      .slice(MAX_SUGGESTIONS)
      .filter(({ score }) => wordsFound(score) === wordsFound(matches[0].score))
      .length,
    misspelled,
  };
};

export const search = (
  searchTerms: string,
  suggestionList: string[],
): ScoredSuggestion[] => searchNames(searchTerms, suggestionList).suggestions;
