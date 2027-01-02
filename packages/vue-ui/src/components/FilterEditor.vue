<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { formatStyleErrorMessage } from "../style-error";
import {
  addFilterItem,
  checkIfSimpleFilter,
  combiningFilter,
  defaultFilter,
  deleteFilterItem,
  hasNestedCombiningFilter,
  migrateFilter,
  setFilterPart,
  styleSpec,
} from "@maputnik/core";
import type { MappedLayerErrors, StyleFilter } from "@maputnik/core";
import FieldBlock from "./FieldBlock.vue";
import ExpressionProperty from "./ExpressionProperty.vue";
import FilterBlock from "./FilterBlock.vue";
import Icon from "./Icon.vue";
import SingleFilterEditor from "./SingleFilterEditor.vue";
import { t } from "../i18n";

/**
 * 过滤器编辑器（对应 React 版 FilterEditor.tsx）：
 * 在「可视化组合过滤器」与「表达式过滤器」两种模式之间切换、升级与降级，
 * 所有变换都调用 @maputnik/core 的 filter 纯逻辑。
 */
const props = withDefaults(defineProps<{
  filter?: any;
  properties?: Record<string, unknown>;
  errors?: MappedLayerErrors;
}>(), {
  filter: () => ["all"],
  properties: () => ({}),
  errors: () => ({}),
});

const emit = defineEmits<{
  (e: "update:modelValue", filter: StyleFilter): void;
}>();

const filterDocSpec = {
  doc: `${styleSpec.layer.filter.doc} Combine multiple filters together by using a compound filter.`,
};

const displaySimpleFilter = ref(checkIfSimpleFilter(combiningFilter(props.filter) as StyleFilter));
const valueIsSimpleFilter = ref(false);

// 与 React 版 getDerivedStateFromProps 对齐：只升不降（表达式不会被自动切回旧式过滤器）
watch(() => props.filter, () => {
  const simple = checkIfSimpleFilter(combiningFilter(props.filter) as StyleFilter);
  if (!simple && displaySimpleFilter.value === true) {
    displaySimpleFilter.value = false;
    valueIsSimpleFilter.value = false;
  } else if (simple && displaySimpleFilter.value === false) {
    valueIsSimpleFilter.value = true;
  } else {
    valueIsSimpleFilter.value = false;
  }
});

const combining = computed(() => combiningFilter(props.filter));
const combiningOp = computed(() => combining.value[0]);
const parts = computed<any[]>(() => (Array.isArray(combining.value) ? combining.value.slice(1) : []));
const isNested = computed(() => displaySimpleFilter.value && hasNestedCombiningFilter(combining.value));

// 表达式模式下的 filter 错误：异常过滤器可能回退到表达式编辑器，错误仍按 `filter[1]` / `filter[1][2]`
// 归一在 MappedLayerErrors 中；合并到 `filter` 键让字段下方也能内联展示，不再只在底部错误栏出现。
const expressionErrors = computed<MappedLayerErrors>(() => {
  const source = props.errors || {};
  if (source.filter) return source;
  const messages = Object.entries(source)
    .filter(([key]) => /^filter(?:\[\d+\])?$/.test(key))
    .map(([, value]) => value?.message)
    .filter((message): message is string => typeof message === "string" && message.length > 0);
  if (messages.length === 0) return source;
  return { ...source, filter: { message: messages.join("；") } };
});

const opOptions = computed(() => [
  ["all", t("every filter matches")],
  ["none", t("no filter matches")],
  ["any", t("any filter matches")],
]);

function onCombiningOpChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  emit("update:modelValue", setFilterPart(props.filter, 0, value) as StyleFilter);
}

function onPartChange(idx: number, part: any[]) {
  emit("update:modelValue", setFilterPart(props.filter, idx + 1, part) as StyleFilter);
}

function onDeletePart(idx: number) {
  emit("update:modelValue", deleteFilterItem(props.filter, idx) as StyleFilter);
}

function onAddPart() {
  emit("update:modelValue", addFilterItem(props.filter) as StyleFilter);
}

function makeExpression() {
  emit("update:modelValue", migrateFilter(combining.value as StyleFilter));
  displaySimpleFilter.value = false;
  valueIsSimpleFilter.value = false;
}

function makeFilter() {
  displaySimpleFilter.value = true;
  valueIsSimpleFilter.value = false;
}

function onExpressionChange(value: unknown) {
  emit("update:modelValue", value as StyleFilter);
}

function onDeleteExpression() {
  displaySimpleFilter.value = true;
  valueIsSimpleFilter.value = false;
  emit("update:modelValue", defaultFilter);
}
</script>

<template>
  <div class="mut-filter-editor">
    <div v-if="isNested" class="mut-filter-unsupported">
      <p>{{ t("Nested filters are not supported.") }}</p>
      <button
        type="button"
        class="mut-btn"
        :title="t('Convert to expression')"
        @click="makeExpression"
      >ƒ(x) {{ t("Upgrade to expression") }}</button>
    </div>

    <template v-else-if="displaySimpleFilter">
      <FieldBlock
        :label="t('Filter')"
        :field-spec="filterDocSpec"
        wide
        data-wd-key="filter-combining-operator"
      >
        <template #actions>
          <button
            type="button"
            class="mut-icon-btn"
            :title="t('Convert to expression')"
            :aria-label="t('Convert to expression')"
            data-wd-key="filter-convert-to-expression"
            @click="makeExpression"
          >ƒ(x)</button>
        </template>
        <select
          class="mut-select"
          :value="combiningOp"
          :aria-label="t('Filter')"
          @change="onCombiningOpChange"
        >
          <option v-for="[value, label] in opOptions" :key="value" :value="value">{{ label }}</option>
        </select>
      </FieldBlock>

      <div v-for="(part, idx) in parts" :key="idx" class="mut-filter-part">
        <FilterBlock :index="idx" @delete="onDeletePart(idx)">
          <SingleFilterEditor
            :filter="part"
            :index="idx"
            :properties="properties"
            @update:model-value="(next) => onPartChange(idx, next)"
          />
        </FilterBlock>
        <div v-if="errors[`filter[${idx + 1}]`]" class="mut-inline-error">
          {{ formatStyleErrorMessage(errors[`filter[${idx + 1}]`].message) }}
        </div>
      </div>

      <div class="mut-filter-add">
        <button
          type="button"
          class="mut-btn mut-btn--ghost"
          data-wd-key="layer-filter-button"
          @click="onAddPart"
        ><Icon name="plus" :size="14" /> {{ t("Add filter") }}</button>
      </div>
    </template>

    <template v-else>
      <ExpressionProperty
        field-name="filter"
        :field-spec="filterDocSpec"
        :model-value="props.filter"
        :errors="expressionErrors"
        @update:model-value="onExpressionChange"
        @delete="onDeleteExpression"
      />
      <div v-if="valueIsSimpleFilter" class="mut-expr-infobox">
        <span>{{ t("You've entered an old style filter.") }}</span>
        <button type="button" class="mut-link-btn" @click="makeFilter">
          {{ t("Switch to filter editor.") }}
        </button>
      </div>
    </template>
  </div>
</template>