<script setup lang="ts">
import { ref, watchPostEffect } from "vue";

import IconClose from "../icons/IconClose.vue";

const props = defineProps({
  isVisible: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
    default: "",
  },
});

const emit = defineEmits(["update:isVisible"]);

const closeModal = () => emit("update:isVisible", false);

// A modal <dialog>: the browser keeps the focus inside, closes it with Escape
// and gives the focus back afterwards.
const dialog = ref<HTMLDialogElement>();
watchPostEffect(() => {
  if (props.isVisible) {
    dialog.value?.showModal();
  } else {
    dialog.value?.close();
  }
});

// closed by the browser, not by the app
const onClose = () => {
  if (props.isVisible) {
    closeModal();
  }
};
</script>

<template>
  <dialog
    ref="dialog"
    class="modal"
    :aria-label="title"
    @click.self="closeModal"
    @close="onClose"
  >
    <!-- focused first: neither a button nor a field, that would open the
         keyboard of a phone -->
    <div v-if="isVisible" class="modal-content" tabindex="-1" autofocus>
      <div class="modal-header">
        <h2>{{ title }}</h2>
        <button class="close" aria-label="Close" @click="closeModal">
          <IconClose />
        </button>
      </div>
      <div class="column modal-body">
        <slot></slot>
        <div v-if="$slots.footer" class="modal-footer">
          <slot name="footer"></slot>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
/* the dialog covers the screen, its content is in the middle */
.modal {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  padding: 0;
  overflow: auto;
  color: inherit;
  background-color: var(--color-overlay);
}

.modal[open] {
  display: flex;
}

.modal-content {
  align-self: center;
  background-color: var(--color-background);
  margin: auto;
  padding: 1.5rem;
  border: 1px solid var(--color-border);
  border-radius: var(--border-radius);
  max-width: var(--max-width);
  outline: none;
}

.close {
  display: flex;
  padding: 0;
  background: none;
  border-radius: 0;
}

.close svg {
  margin: 0;
}

.modal-header {
  display: flex;
  justify-content: space-between;
}

.modal-header h2 {
  font-weight: 500;
  font-size: 1rem;
  text-transform: uppercase;
  text-align: center;
}

.modal-body {
  margin-top: 1rem;
}

.modal-footer {
  margin-top: 1rem;
  font-size: 0.8rem;
  line-height: 1rem;
  display: flex;
  justify-content: space-between;
  align-items: end;
}
</style>
