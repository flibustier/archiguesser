// Finds what a misspelled word stands for: "niemayer" is Niemeyer.

// Number of typing mistakes between two words: a letter added, missing or
// replaced, or two letters swapped. `soFar` compares with the beginning of the
// other word, as the player may not have finished typing. Gives up above max.
export const countTypos = (
  word: string,
  other: string,
  max: number,
): { soFar: number; whole: number } | undefined => {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: other.length + 1 }, (_, j) => j);

  for (let i = 1; i <= word.length; i++) {
    const current = [i];
    let fewest = i;
    for (let j = 1; j <= other.length; j++) {
      const replaced = word[i - 1] === other[j - 1] ? 0 : 1;
      let typos = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + replaced,
      );
      if (word[i - 1] === other[j - 2] && word[i - 2] === other[j - 1]) {
        typos = Math.min(typos, beforePrevious[j - 2] + 1);
      }
      current[j] = typos;
      fewest = Math.min(fewest, typos);
    }
    if (fewest > max) {
      return undefined;
    }
    beforePrevious = previous;
    previous = current;
  }

  return { soFar: Math.min(...previous), whole: previous[other.length] };
};

const typosAllowed = (word: string) =>
  word.length < 4 ? 0 : word.length < 6 ? 1 : 2;

// The closest words of the vocabulary: the fewest typos so far, then the same
// first letter (rarely wrong), then the fewest typos in the whole word:
// "gherry" is Gehry before the Gherkin.
export const closestWords = (word: string, vocabulary: string[]): string[] => {
  const allowed = typosAllowed(word);
  if (allowed === 0) {
    return [];
  }

  let lowest = Infinity;
  let closest: string[] = [];
  for (const other of vocabulary) {
    const typos = countTypos(word, other, allowed);
    if (!typos) {
      continue;
    }
    const cost =
      typos.soFar * 1000 + (other[0] === word[0] ? 0 : 100) + typos.whole;
    if (cost < lowest) {
      lowest = cost;
      closest = [];
    }
    if (cost === lowest) {
      closest.push(other);
    }
  }

  return closest;
};
