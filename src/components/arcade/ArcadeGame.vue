<script setup lang="ts">
import { computed, ref, type PropType } from "vue";

import {
  ITEMS_PER_LEVEL,
  MAX_LEVEL,
  ANONYMOUS_RETRIES,
  LOGGED_RETRIES,
} from "@/config.json";

import { navigate } from "@/router";
import { shuffle } from "@/services/utils";
import { syncUser } from "@/services/user";
import { getRealDayNumber } from "@/services/date";
import { sendChallengeResult, sendEvent } from "@/services/api";
import type { ChallengeProject } from "@/services/types";
import { getChallenges, isLogged, setChallenges } from "@/services/store";

import IconRetry from "@/components/icons/IconRetry.vue";
import EndActions from "@/components/arcade/EndActions.vue";
import AnimatedGIF from "@/components/basic/AnimatedGIF.vue";
import PictureDisplay from "@/components/picture-display/PictureDisplay.vue";
import GuessingMultipleChoice from "@/components/input/GuessingMultipleChoice.vue";

const props = defineProps({
  // name of the theme, as saved with the player's levels ("France", "museum"…)
  category: {
    type: String,
    required: true,
  },
  projects: {
    type: Array as PropType<ChallengeProject[]>,
    required: true,
  },
});

const requestedCategory = props.category;

const projects = shuffle([...props.projects]);
const projectsAnswers = projects.map(({ answer }) => answer);

const maxLevel = Math.min(
  MAX_LEVEL,
  Math.floor(projects.length / ITEMS_PER_LEVEL),
);

let retryCount = 0;
const storage = getChallenges();
if (storage.dayNumber === getRealDayNumber()) {
  retryCount = Number(storage.retryCount) || 0;
} else {
  // init challenges storage
  setChallenges("dayNumber", getRealDayNumber());
  setChallenges("retryCount", retryCount);
}
const retryQuota = isLogged() ? LOGGED_RETRIES : ANONYMOUS_RETRIES;
const isRetryQuotaExceeded = retryCount > retryQuota;

const currentLevel = ref(0);
// get the current level for this category if already set
if (storage[requestedCategory]) {
  currentLevel.value = Number(storage[requestedCategory]) || 0;
}
const hasReachMaxLevel = computed(() => currentLevel.value === maxLevel);
const lastItem =
  ITEMS_PER_LEVEL * (currentLevel.value + (hasReachMaxLevel.value ? 0 : 1));

const remainingGuesses = ref(lastItem);
const isGameOver = ref(false);
const hasWon = computed(() => remainingGuesses.value === 0);
const isGameEnded = computed(() => isGameOver.value || hasWon.value);

const greenSquares = computed(() => lastItem - remainingGuesses.value);
const blackSquares = computed(
  () => remainingGuesses.value - (isGameOver.value ? 1 : 0),
);

const currentProject = computed(() => projects[remainingGuesses.value - 1]);

document.title = `ArchiGuesser ${requestedCategory} challenge - Level ${currentLevel.value} / ${maxLevel}`;

const goHome = () => navigate("/");

const sendResult = (failedOn = "") => {
  sendEvent(`Challenge ${requestedCategory} : ${currentLevel.value}`);
  sendChallengeResult(
    greenSquares.value,
    currentLevel.value,
    requestedCategory,
    failedOn,
    getChallenges(),
  );
};

const onSubmittedGuess = (guess: string) => {
  if (guess !== currentProject.value.answer) {
    isGameOver.value = true;
    setChallenges("retryCount", retryCount + 1);
    sendResult(currentProject.value.answer);
  } else {
    remainingGuesses.value--;
    if (hasWon.value) {
      sendResult();
      currentLevel.value = Math.min(maxLevel, currentLevel.value + 1);
      setChallenges(requestedCategory, currentLevel.value);
      syncUser();
    }
  }
};
</script>

<template>
  <div v-if="isRetryQuotaExceeded" class="column column-gap-2r">
    <AnimatedGIF v-if="isLogged()" filename="strong" alt="Stay Strong!" />
    <a
      v-else
      style="margin: auto"
      href="https://giphy.com/gifs/architect-le-corbusier-fIqbLgD1VWxkt06EFa"
      aria-label="Animation of Le Corbusier"
    >
      <AnimatedGIF filename="corbusier" alt="Corbusier is watching" />
    </a>

    <header class="text-center">
      <p>You’ve used your {{ retryQuota }} daily retries! 🥲</p>
      <p v-if="isLogged()">Nice work!! Keep trying tomorrow!</p>
      <p v-else>
        Fortunately, you can have <b>{{ LOGGED_RETRIES }} daily retries</b> with
        an account (free & instant)!
      </p>
    </header>
    <button
      v-if="isLogged()"
      class="btn-secondary self-center"
      @click="goHome()"
    >
      <span>Back to daily challenge</span>
      <IconRetry />
    </button>
    <button v-else class="btn-primary" @click="navigate('/account')">
      <span>Sign Up/Sign In</span>
    </button>
  </div>
  <div v-else :class="{ column: true, 'column-gap-2r': hasWon }">
    <PictureDisplay
      v-if="!hasWon"
      :only-last-picture="true"
      :day-number="currentProject.day"
      :copyrights="currentProject.copyrights"
    />
    <AnimatedGIF v-else filename="applause" alt="congrats!" />
    <header v-if="!isGameEnded" class="text-center">
      You’re playing the <b>{{ requestedCategory }}</b> challenge (<b
        >level {{ currentLevel }}</b
      >), you have <b>{{ remainingGuesses }}</b> projects to guess properly to
      win!
    </header>
    <div class="progress">
      <span v-for="i in greenSquares" :key="i" class="square green">🟩</span>
      <span v-if="isGameOver" class="square red">🟥</span>
      <span v-for="i in blackSquares" :key="i" class="square black">⬛</span>
    </div>

    <div v-if="!isGameEnded">
      <GuessingMultipleChoice
        :possible-answers="projectsAnswers"
        :answer="currentProject.answer"
        @submitted="onSubmittedGuess"
      />
    </div>
    <div v-else class="column end-display">
      <EndActions
        :has-won="hasWon"
        :has-reach-max-level="hasReachMaxLevel"
        :current-level="currentLevel"
        :current-project="currentProject"
      />
    </div>
  </div>
</template>

<style scoped>
.column-gap-2r {
  gap: 2rem;
}

.progress {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
}

/* end display */
.end-display {
  align-items: center;
}

.answer {
  display: block;
  font-weight: 500;
}
</style>
