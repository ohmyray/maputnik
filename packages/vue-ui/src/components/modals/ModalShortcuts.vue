<script setup lang="ts">
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";

/** 快捷键说明弹窗（对应 React 版 ModalShortcuts.tsx） */
const emit = defineEmits<{ (e: "close"): void }>();

const help = [
  { keys: ["?"], text: "Shortcuts menu" },
  { keys: ["o"], text: "Open modal" },
  { keys: ["e"], text: "Export modal" },
  { keys: ["d"], text: "Data Sources modal" },
  { keys: ["s"], text: "Style Settings modal" },
  { keys: ["g"], text: "Global State modal" },
  { keys: ["i"], text: "Toggle inspect" },
  { keys: ["m"], text: "Focus map" },
  { keys: ["!"], text: "Debug modal" },
];

const mapShortcuts = [
  { keys: ["+"], text: "Increase the zoom level by 1." },
  { keys: ["Shift", "+"], text: "Increase the zoom level by 2." },
  { keys: ["-"], text: "Decrease the zoom level by 1." },
  { keys: ["Shift", "-"], text: "Decrease the zoom level by 2." },
  { keys: ["Up"], text: "Pan up by 100 pixels." },
  { keys: ["Down"], text: "Pan down by 100 pixels." },
  { keys: ["Left"], text: "Pan left by 100 pixels." },
  { keys: ["Right"], text: "Pan right by 100 pixels." },
  { keys: ["Shift", "Right"], text: "Increase the rotation by 15 degrees." },
  { keys: ["Shift", "Left"], text: "Decrease the rotation by 15 degrees." },
  { keys: ["Shift", "Up"], text: "Increase the pitch by 10 degrees." },
  { keys: ["Shift", "Down"], text: "Decrease the pitch by 10 degrees." },
];
</script>

<template>
  <ModalShell title="Shortcuts" data-wd-key="modal:shortcuts" size="md" @close="emit('close')">
    <section class="mut-modal-section">
      <p>{{ t("Press ESC to lose focus of any active elements, then press one of:") }}</p>
      <dl class="mut-shortcuts">
        <div v-for="item in help" :key="item.keys.join('+') + item.text" class="mut-shortcuts__row">
          <dt><kbd v-for="key in item.keys" :key="key">{{ key }}</kbd></dt>
          <dd>{{ t(item.text) }}</dd>
        </div>
      </dl>
      <p>{{ t("If the Map is in focused you can use the following shortcuts") }}</p>
      <ul class="mut-shortcuts__list">
        <li v-for="item in mapShortcuts" :key="item.keys.join('+') + item.text">
          <span class="mut-shortcuts__keys"><kbd v-for="key in item.keys" :key="key">{{ key }}</kbd></span>
          {{ t(item.text) }}
        </li>
      </ul>
    </section>
  </ModalShell>
</template>