<script setup lang="ts">
import { ref, watch, computed } from "vue";
import PicturePaginator from "./PicturePaginator.vue";
import { pictureFolder } from "@/services/pictures";

const props = defineProps({
  maxPictures: {
    type: Number,
    default: 1,
  },
  dayNumber: {
    type: Number,
    required: true,
  },
  copyrights: {
    type: Object,
    required: true,
  },
  onlyLastPicture: {
    type: Boolean,
    default: false,
  },
});

const pictureShown = ref(props.onlyLastPicture ? 6 : 1);

watch(
  () => props.maxPictures,
  () => {
    pictureShown.value = props.maxPictures;
  },
);

const pictureCopyright = computed(
  () => props.copyrights[pictureShown.value] || props.copyrights["*"] || "",
);

const imgSrc = (picture: number) =>
  `/${pictureFolder(props.dayNumber)}/${picture}.jpg`;
</script>

<template>
  <div>
    <img
      :key="pictureShown"
      :alt="`Picture ${pictureShown} is loading…`"
      class="picture"
      :src="imgSrc(pictureShown)"
    />
    <link
      v-if="pictureShown < 6"
      rel="prefetch"
      as="image"
      type="image/jpeg"
      :href="imgSrc(pictureShown + 1)"
    />
    <div class="text-center text-small">
      <span v-if="[666, 911].includes($props.dayNumber)">
        #{{ props.dayNumber }}&nbsp;
      </span>
      <span v-if="pictureCopyright">📷</span>&nbsp;{{ pictureCopyright }}
    </div>

    <PicturePaginator
      v-if="!onlyLastPicture"
      v-model:picture-shown="pictureShown"
      :current-round="maxPictures"
    />
  </div>
</template>

<style scoped>
.picture {
  display: block;
  margin: 0 -1rem 1rem;
  width: calc(100% + 2rem);
  /* the search field and its button stay on screen, below the picture */
  height: clamp(16rem, 100svh - 17rem, 27rem);
  inset: 0px;
  box-sizing: border-box;
  padding: 0px;
  border: medium none;
  object-fit: contain;
  text-align: center;
}

@media screen and (min-width: 48rem) {
  .picture {
    margin: 0 auto 1rem;
    width: 100%;
    height: clamp(16rem, 100svh - 14rem, 36rem);
  }
}
</style>
