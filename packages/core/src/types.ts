import type {
  LayerSpecification,
  SourceSpecification as StyleSourceSpecification,
  StyleSpecification,
} from "@maplibre/maplibre-gl-style-spec";

export type SourceSpecification = StyleSourceSpecification;

/** 带 id 的样式对象（Maputnik 在样式规范之外约定了一个 `id` 字段）。 */
export type StyleSpecificationWithId = StyleSpecification & { id: string };

export type StyleLayer = LayerSpecification;
export type StyleSource = StyleSourceSpecification;

/** 已解析出 vector_layers 的源信息（用于 source-layer 下拉与过滤器字段补全）。 */
export type SourceWithLayers = SourceSpecification & {
  layers: string[];
  /** 每个 vector layer 的字段名列表（来自 TileJSON 的 vector_layers[].fields） */
  fields?: Record<string, string[]>;
  /** 是否已从远端成功取到目录（用于 UI 区分“空目录”与“未加载/加载失败”） */
  catalogLoaded?: boolean;
};

export type OnStyleChangedOpts = {
  save?: boolean;
  addRevision?: boolean;
  initialLoad?: boolean;
};

export type MappedError = {
  message: string;
  parsed?: {
    type: "layer";
    data: {
      index: number;
      key: string;
      message: string;
    };
  };
};

export type MappedLayerErrors = {
  [key: string]: { message: string };
};

export interface IStyleStore {
  getLatestStyle(): Promise<StyleSpecificationWithId>;
  save(mapStyle: StyleSpecificationWithId): StyleSpecificationWithId;
}

/** 图层编辑器中的一个折叠分组（由样式规范推导而来）。 */
export type LayerEditorGroupType = "layer" | "filter" | "properties" | "jsoneditor";

export type LayerEditorGroupDef = {
  id: string;
  /** i18n key，与 React 版 zh 文案的 key 保持一致 */
  titleKey: string;
  type: LayerEditorGroupType;
  fields?: string[];
};

/** 样式规范中单个属性的定义（只声明逻辑层会用到的字段）。 */
export type FieldSpec = {
  type?: string;
  default?: any;
  values?: any;
  minimum?: number;
  maximum?: number;
  length?: number;
  value?: string;
  doc?: string;
  expression?: {
    interpolated?: boolean;
    parameters?: string[];
  };
  "property-type"?: string;
  [key: string]: any;
};

/** 属性值的形态：字面量 / zoom 函数 / 数据驱动函数 / 表达式。 */
export type FieldValueKind = "value" | "zoom_function" | "data_function" | "expression";

export type ZoomStop = [number, any];

export type DataStop = [{ zoom: number; value: number | string }, any];

export type ZoomFunctionValue = {
  base?: number;
  stops: ZoomStop[];
};

export type DataFunctionValue = {
  type?: string;
  property?: string;
  default?: any;
  base?: number;
  stops: DataStop[];
  [key: string]: any;
};

/** 代码编辑器的文本级诊断（与 CodeMirror 等编辑器解耦的纯数据）。 */
export type TextDiagnostic = {
  from: number;
  to: number;
  severity: "error" | "warning";
  message: string;
};

export type LintType = "layer" | "style" | "expression" | "json";

export type LinterError = {
  key: string | null;
  message: string;
};