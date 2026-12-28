<script setup lang="ts">
import { ref, computed } from "vue";
import { searchNames } from "@/services/search";
import { fetchAnswers } from "@/services/data";
import { suggestionsFor } from "@/services/suggestions";
import IconSearch from "../icons/IconSearch.vue";
import IconBackspace from "../icons/IconBackspace.vue";

const searchTerms = ref("");
const hasSelectedSuggestion = ref(false);
const preselected = ref();
const suggestionsRefs = ref([] as (HTMLElement | null)[]);

const props = defineProps<{
  // "City" or "Architect" when the day is a hors-série
  horsSerie?: string;
  // today's answer: always offered, even if the list of names is out of date
  answer: string;
  // names already tried in this game
  guesses: string[];
}>();

const placeholder = computed(() => {
  if (props.horsSerie === "City") {
    return "Search for city…";
  }
  if (props.horsSerie === "Architect") {
    return "Search for an architect…";
  }
  return "Search for building name / architect / place…";
});

// The names are downloaded once the game is on screen; the field can be
// used meanwhile, suggestions appear as soon as they are there.
const answers = ref<string[]>([]);
fetchAnswers()
  .then((list) => {
    answers.value = list.includes(props.answer)
      ? list
      : [props.answer, ...list];
  })
  .catch(() => {
    answers.value = [];
  });
const suggestions = computed(() =>
  suggestionsFor(props.horsSerie, answers.value),
);

const found = computed(() => searchNames(searchTerms.value, suggestions.value));
const filteredSuggestions = computed(() => found.value.suggestions);

// said above the names, or instead of them
const searchMessage = computed(() => {
  if (found.value.misspelled.length > 0) {
    return `Nothing for “${found.value.misspelled.join(" ")}”, closest names:`;
  }
  const isSearching =
    searchTerms.value.trim().length > 1 && suggestions.value.length > 0;

  return isSearching && filteredSuggestions.value.length === 0
    ? "Nothing found: try another spelling, an architect or a city"
    : "";
});

// Right after a guess, a skip is the end of a double click on SUBMIT (or one
// Enter too many): it must not use up the next turn.
const DOUBLE_CLICK_DELAY = 500;
const canSkip = ref(true);

const isSelectionDone = computed(
  () =>
    hasSelectedSuggestion.value || (searchTerms.value === "" && canSkip.value),
);

const resetSearchTerms = () => {
  hasSelectedSuggestion.value = false;
  searchTerms.value = "";
  preselected.value = null;
};

// Not a v-model: it waits for the end of the word with the keyboards that
// compose words (some Android ones), no name would be suggested meanwhile.
const guessInput = (event: Event) => {
  searchTerms.value = (event.target as HTMLInputElement).value;
  hasSelectedSuggestion.value = false;
  preselected.value = null;
  navigate("up");
};

const validateGuess = (result: string) => {
  searchTerms.value = result;
  hasSelectedSuggestion.value = true;
};

const emit = defineEmits(["submitted-guess"]);
const submitGuess = () => {
  if (isSelectionDone.value) {
    if (searchTerms.value !== "") {
      canSkip.value = false;
      setTimeout(() => (canSkip.value = true), DOUBLE_CLICK_DELAY);
    }
    emit("submitted-guess", searchTerms.value);
    resetSearchTerms();
  } else if (filteredSuggestions.value[preselected.value]) {
    validateGuess(filteredSuggestions.value[preselected.value].suggestion);
  }
};

const navigate = (direction: "up" | "down") => {
  if (filteredSuggestions.value.length === 0) {
    return;
  }

  if (preselected.value == null) {
    preselected.value = 0;
  } else if (direction === "up") {
    if (preselected.value === 0) {
      preselected.value = filteredSuggestions.value.length - 1;
    } else {
      preselected.value--;
    }
  } else {
    preselected.value =
      (preselected.value + 1) % filteredSuggestions.value.length;
  }

  suggestionsRefs.value[preselected.value]?.scrollIntoView({
    behavior: "smooth",
    block: "nearest",
    inline: "start",
  });
};
</script>

<template>
  <div>
    <ul
      v-if="
        !hasSelectedSuggestion && (filteredSuggestions.length || searchMessage)
      "
      class="suggestions"
    >
      <li v-if="searchMessage" class="message" role="status">
        {{ searchMessage }}
      </li>
      <li
        v-for="(filteredResult, index) in filteredSuggestions"
        :key="index"
        ref="suggestionsRefs"
        :class="{
          suggestion: true,
          'is-focus': preselected === index,
          'is-tried': guesses.includes(filteredResult.suggestion),
        }"
        @click="validateGuess(filteredResult.suggestion)"
        @mouseover="() => (preselected = index)"
      >
        <span v-html="filteredResult.highlightedSuggestion"></span>
        <span v-if="guesses.includes(filteredResult.suggestion)">
          (already tried)</span
        >
      </li>
      <li v-if="found.hiddenCount" class="message">
        {{ found.hiddenCount }} more: add a word to narrow down
      </li>
    </ul>

    <div class="input-row">
      <div class="input-wrap">
        <span class="icon icon-search">
          <IconSearch />
        </span>
        <input
          :value="searchTerms"
          type="text"
          :class="`search-input ${searchTerms.length ? 'is-not-empty' : ''}`"
          :placeholder="placeholder"
          autocomplete="off"
          @input="guessInput"
          @keyup.enter="submitGuess"
          @keyup.up="navigate('up')"
          @keyup.down="navigate('down')"
        />
        <span
          v-if="searchTerms"
          class="icon icon-times"
          @click="resetSearchTerms"
        >
          <IconBackspace />
        </span>
      </div>
      <button
        class="btn-primary btn-small"
        type="submit"
        :disabled="!isSelectionDone"
        @click="submitGuess"
      >
        {{ searchTerms === "" ? "SKIP" : "SUBMIT" }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.suggestions,
.search-input {
  font-size: 1rem;
  line-height: 1.75rem;
}
.suggestions {
  position: absolute;
  bottom: 100%;
  top: auto;
  width: 100%;
  max-height: 18rem;
  margin: 0;
  padding: 0;

  background-color: var(--color-primary-inverted);

  list-style: none;
  border-width: 1px;
  border-radius: var(--border-radius);
  overflow-y: auto;
  transition: all 0.4s;
}

.suggestions li {
  display: list-item;
  padding: 0 0.25rem;
  margin: 0.25rem 0.35em;
  border-radius: var(--border-radius);
}

.suggestions .suggestion {
  cursor: pointer;
}

.suggestions .is-tried,
.suggestions .message {
  opacity: 65%;
}

.suggestions .message {
  font-size: 0.875rem;
}

.suggestions .is-focus {
  background-color: var(--color-light-background);
}

.input-wrap {
  width: 85%;
  color: var(--color-background);
}

.input-wrap .icon {
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  z-index: 1;
}

.input-wrap .icon-search {
  left: 0;
  padding-left: var(--gap);
}

.input-wrap .icon-times {
  right: 0;
  padding-right: var(--gap);
  cursor: pointer;
}

.input-wrap .search-input {
  padding-left: 2.5rem;
}

.input-wrap .search-input.is-not-empty {
  padding-right: 2.5rem;
}

button {
  width: 15%;
}
</style>
