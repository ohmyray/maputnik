import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import { createEmptyStyle, getGlobalStateVariables, getLayerTypes, type StyleSpecificationWithId } from "@maputnik/core";
import ModalShell from "./ModalShell.vue";
import ModalSettings from "./ModalSettings.vue";
import ModalSources from "./ModalSources.vue";
import SourceTypeEditor from "./SourceTypeEditor.vue";
import ModalOpen from "./ModalOpen.vue";
import ModalExport from "./ModalExport.vue";
import ModalAddLayer from "./ModalAddLayer.vue";
import ModalGlobalState from "./ModalGlobalState.vue";
import ModalDebug from "./ModalDebug.vue";
import ModalShortcuts from "./ModalShortcuts.vue";
import ModalCodeEditor from "./ModalCodeEditor.vue";
import { cordisGlobal, createTestContext, mountWithCordis, testStyle } from "../../test-utils";
import { downloadText } from "../../download";

vi.mock("../../download", () => ({
  downloadText: vi.fn(),
}));

const downloadMock = vi.mocked(downloadText);

async function applySourceEmit(wrapper: any) {
  const next = wrapper.emitted("update:source")!.at(-1)![0];
  await wrapper.setProps({ source: next });
  return next;
}

function response(body: unknown, ok = true) {
  return { ok, json: async () => body } as unknown as Response;
}

beforeEach(() => {
  downloadMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ModalShell", () => {
  it("渲染标题与插槽，点击关闭按钮/遮罩/Escape 派发 close", async () => {
    const wrapper = mount(ModalShell, { props: { title: "Demo", size: "sm" }, slots: { default: "<p>body</p>" } });
    expect(wrapper.find(".mut-modal__title").text()).toBe("Demo");
    expect(wrapper.find(".mut-modal__body").text()).toBe("body");
    expect(wrapper.find(".mut-modal").classes()).toContain("mut-modal--sm");

    await wrapper.find(".mut-modal__close").trigger("click");
    await wrapper.find(".mut-modal-overlay").trigger("click");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(wrapper.emitted("close")).toHaveLength(3);
  });

  it("忽略已被内部控件 preventDefault 的 Escape（如 CodeMirror 搜索面板）", () => {
    const wrapper = mount(ModalShell, { props: { title: "Demo" } });
    const prevented = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    prevented.preventDefault();
    window.dispatchEvent(prevented);
    expect(wrapper.emitted("close")).toBeUndefined();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(wrapper.emitted("close")).toHaveLength(1);
    wrapper.unmount();
  });

  it("标题通过词典本地化，并生成 React 兼容的关闭按钮 key", () => {
    const wrapper = mount(ModalShell, { props: { title: "Open Style", dataWdKey: "modal:open" } });
    expect(wrapper.find(".mut-modal__title").text()).toBe("打开样式");
    expect(wrapper.find("[data-wd-key='modal:open']").attributes("aria-label")).toBe("打开样式");
    expect(wrapper.find("[data-wd-key='modal:open.close-modal']").exists()).toBe(true);
  });

  it("closeOnBackdrop=false 时点击遮罩不关闭", async () => {
    const wrapper = mount(ModalShell, { props: { title: "Demo", closeOnBackdrop: false } });
    await wrapper.find(".mut-modal-overlay").trigger("click");
    expect(wrapper.emitted("close")).toBeUndefined();
  });
});

describe("ModalSettings", () => {
  it("修改基本属性、metadata token、light / sky / projection，并支持使用当前地图视图", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalSettings, ctx, {
      props: { currentView: { center: [113.264385, 23.129112], zoom: 12.345, bearing: 30.55, pitch: 45.66 } },
    });

    expect(wrapper.find("[data-wd-key='modal:settings.sprite']").element.tagName).toBe("DIV");
    expect(wrapper.find("[data-wd-key='modal:settings.sprite'] input").attributes("data-wd-key")).toBeUndefined();
    expect(wrapper.find("[data-wd-key='modal:settings.font-faces']").element.tagName).toBe("DIV");
    expect(wrapper.find("[data-wd-key='modal:settings.font-faces'] input").attributes("data-wd-key")).toBeUndefined();
    const tokenInput = wrapper.find("[data-wd-key='modal:settings.maputnik:openmaptiles_access_token']");
    expect(tokenInput.attributes("aria-label")).toBe("MapTiler 访问令牌");
    const centerLabels = wrapper.findAll(".mut-inline-fields input").slice(0, 2).map(input => input.attributes("aria-label"));
    expect(centerLabels).toEqual(["中心 经度", "中心 纬度"]);
    await wrapper.find("[data-wd-key='field-doc-button-MapTiler 访问令牌']").trigger("click");
    const tokenField = tokenInput.element.closest(".mut-field") as HTMLElement;
    expect(tokenField.querySelector(".mut-spec-doc__learn-more a")?.getAttribute("href")).toBe("https://docs.maptiler.com/cloud/api/authentication-key/");
    await wrapper.find("[data-wd-key='modal:settings.name']").setValue("我的样式");
    await wrapper.find("[data-wd-key='modal:settings.owner']").setValue("owner-id");
    await wrapper.find("[data-wd-key='modal:settings.sprite'] input").setValue("https://cdn.example.com/sprite");
    await wrapper.find("[data-wd-key='modal:settings.glyphs']").setValue("https://fonts.example.com/{fontstack}/{range}.pbf");
    await wrapper.find("[data-wd-key='modal:settings.maputnik:openmaptiles_access_token']").setValue("tok-123");
    expect(ctx.style.style.name).toBe("我的样式");
    expect((ctx.style.style as any).owner).toBe("owner-id");
    expect(ctx.style.style.sprite).toBe("https://cdn.example.com/sprite");
    expect(ctx.style.style.glyphs).toBe("https://fonts.example.com/{fontstack}/{range}.pbf");
    expect((ctx.style.style.metadata as any)["maputnik:openmaptiles_access_token"]).toBe("tok-123");

    // center 两个数字输入（通过 aria-label 定位）
    const centerInputs = wrapper.findAll(".mut-inline-fields input").slice(0, 2);
    await centerInputs[0].setValue("114");
    await centerInputs[1].setValue("24");
    expect((ctx.style.style as any).center).toEqual([114, 24]);
    await wrapper.find("[data-wd-key='modal:settings.zoom']").setValue("10.5");
    await wrapper.find("[data-wd-key='modal:settings.bearing']").setValue("15");
    await wrapper.find("[data-wd-key='modal:settings.pitch']").setValue("30");
    expect(ctx.style.style.zoom).toBe(10.5);
    expect((ctx.style.style as any).bearing).toBe(15);
    expect((ctx.style.style as any).pitch).toBe(30);

    await wrapper.find("[data-wd-key='modal:settings.view-from-map']").trigger("click");
    expect((ctx.style.style as any).center).toEqual([113.26439, 23.12911]);
    expect((ctx.style.style as any).zoom).toBe(12.35);
    expect((ctx.style.style as any).bearing).toBe(30.6);
    expect((ctx.style.style as any).pitch).toBe(45.7);

    await wrapper.find("[data-wd-key='modal:settings.light-intensity']").setValue("0.6");
    await wrapper.find("[data-wd-key='modal:settings.maputnik:terrain_source']").setValue("dem");
    await wrapper.find("[data-wd-key='modal:settings.projection']").setValue("globe");
    await wrapper.find("[data-wd-key='modal:settings.sky-horizon-blend']").setValue("0.2");
    await wrapper.find("[data-wd-key='modal:settings.transition-duration']").setValue("300");
    expect((ctx.style.style as any).light).toEqual({ intensity: 0.6 });
    expect((ctx.style.style as any).terrain).toEqual({ source: "dem" });
    expect((ctx.style.style as any).projection).toEqual({ type: "globe" });
    expect((ctx.style.style as any).sky).toEqual({ "sky-horizon-blend": 0.2 });
    expect((ctx.style.style as any).transition).toEqual({ duration: 300 });

    // sprite 输入 JSON 数组
    await wrapper.find("[data-wd-key='modal:settings.sprite'] input").setValue('[{"id":"default","url":"https://x/s"}]');
    expect(ctx.style.style.sprite).toEqual([{ id: "default", url: "https://x/s" }]);
    await wrapper.find("[data-wd-key='modal:settings.sprite'] input").setValue("");
    expect(ctx.style.style.sprite).toBeUndefined();
  });

  it("支持设置 maputnik:renderer 渲染器、引擎版本与 Mapbox 访问令牌元数据", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalSettings, ctx);
    const select = wrapper.find("[data-wd-key='modal:settings.maputnik:renderer']");
    expect((select.element as HTMLSelectElement).value).toBe("mlgljs");
    expect(select.findAll("option").map(option => option.attributes("value"))).toEqual(["mlgljs", "mapboxgl", "ol"]);
    expect(wrapper.find("[data-wd-key='modal:settings.maputnik:renderer_version']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='modal:settings.maputnik:mapbox_access_token']").exists()).toBe(false);

    await select.setValue("mapboxgl");
    expect((ctx.style.style.metadata as any)["maputnik:renderer"]).toBe("mapboxgl");
    expect((ctx.style.style.metadata as any)["maputnik:renderer_version"]).toBe("3");
    const versionSelect = wrapper.find("[data-wd-key='modal:settings.maputnik:renderer_version']");
    expect(versionSelect.exists()).toBe(true);
    expect((versionSelect.element as HTMLSelectElement).value).toBe("3");
    expect(versionSelect.findAll("option").map(option => [option.attributes("value"), option.text()])).toEqual([
      ["3", "Mapbox GL JS 3.37.1（npm）"],
      ["1.13", "Mapbox GL JS 1.13.3（本地 fork）"],
      ["1.13-webgl2", "Mapbox GL JS 1.13.3 WebGL2（本地 fork）"],
    ]);
    await versionSelect.setValue("1.13");
    expect((ctx.style.style.metadata as any)["maputnik:renderer_version"]).toBe("1.13");
    await versionSelect.setValue("1.13-webgl2");
    expect((ctx.style.style.metadata as any)["maputnik:renderer_version"]).toBe("1.13-webgl2");
    await versionSelect.setValue("1.13");

    const tokenInput = wrapper.find("[data-wd-key='modal:settings.maputnik:mapbox_access_token']");
    expect(tokenInput.exists()).toBe(true);
    await tokenInput.setValue("pk.test-token");
    expect((ctx.style.style.metadata as any)["maputnik:mapbox_access_token"]).toBe("pk.test-token");

    await select.setValue("ol");
    expect((ctx.style.style.metadata as any)["maputnik:renderer"]).toBe("ol");
    expect((ctx.style.style.metadata as any)["maputnik:renderer_version"]).toBe("10");
    expect(wrapper.find("[data-wd-key='modal:settings.maputnik:renderer_version']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='modal:settings.maputnik:mapbox_access_token']").exists()).toBe(false);
    await select.setValue("mlgljs");
    expect((ctx.style.style.metadata as any)["maputnik:renderer"]).toBe("mlgljs");
    expect((ctx.style.style.metadata as any)["maputnik:renderer_version"]).toBe("6");
    await select.setValue("mapboxgl");
    expect((ctx.style.style.metadata as any)["maputnik:renderer_version"]).toBe("3");
  });

  it("内联渲染器后缀（mapboxgl@1.13）可在 UI 中识别，切换版本后归一化 metadata", async () => {
    const style = testStyle();
    (style as any).metadata = { "maputnik:renderer": "mapboxgl@1.13" };
    const ctx = createTestContext(style);
    const wrapper = mountWithCordis(ModalSettings, ctx);
    const select = wrapper.find("[data-wd-key='modal:settings.maputnik:renderer']");
    const versionSelect = wrapper.find("[data-wd-key='modal:settings.maputnik:renderer_version']");
    expect((select.element as HTMLSelectElement).value).toBe("mapboxgl");
    expect((versionSelect.element as HTMLSelectElement).value).toBe("1.13");
    expect(wrapper.find("[data-wd-key='modal:settings.maputnik:mapbox_access_token']").exists()).toBe(true);

    await versionSelect.setValue("3");
    expect((ctx.style.style.metadata as any)["maputnik:renderer"]).toBe("mapboxgl");
    expect((ctx.style.style.metadata as any)["maputnik:renderer_version"]).toBe("3");
  });

  it("palette 颜色输入与 anchor 选择", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalSettings, ctx);
    const projectionOptions = wrapper.find("[data-wd-key='modal:settings.projection']").findAll("option");
    expect(projectionOptions.map(option => option.text())).toEqual(["未定义", "墨卡托", "地球", "垂直透视"]);
    const anchorSelect = wrapper.findAll("select").find(s => s.findAll("option").some(o => o.attributes("value") === "viewport"))!;
    expect(anchorSelect.findAll("option").map(option => option.text())).toEqual(expect.arrayContaining(["地图", "视口"]));
    await anchorSelect.setValue("viewport");
    expect((ctx.style.style as any).light.anchor).toBe("viewport");
    await wrapper.find("[data-wd-key='modal:settings.projection']").setValue("globe");
    expect((ctx.style.style as any).projection.type).toBe("globe");
    await wrapper.find("[data-wd-key='modal:settings.projection']").setValue("");
    expect((ctx.style.style as any).projection).toEqual({});
  });

  it("根 metadata 与样式分区畸形时显示警告，编辑后重建干净对象且不展开下标", async () => {
    const malformed = {
      ...testStyle(),
      metadata: "bad",
      light: "bad",
      terrain: ["bad"],
      sky: "bad",
      transition: ["bad"],
      projection: "bad",
    } as any;
    const ctx = createTestContext(malformed);
    const wrapper = mountWithCordis(ModalSettings, ctx);
    const warning = wrapper.find("[data-wd-key='modal:settings.invalid-metadata']");
    expect(warning.exists()).toBe(true);
    expect(warning.text()).toContain("metadata 结构无效（需要对象）");

    await wrapper.find("[data-wd-key='modal:settings.maputnik:stadia_access_token']").setValue("tok-1");
    expect(ctx.style.style.metadata).toEqual({ "maputnik:stadia_access_token": "tok-1" });
    expect(wrapper.find("[data-wd-key='modal:settings.invalid-metadata']").exists()).toBe(false);
    await wrapper.find("[data-wd-key='modal:settings.maputnik:renderer']").setValue("ol");
    expect(ctx.style.style.metadata).toEqual({
      "maputnik:stadia_access_token": "tok-1",
      "maputnik:renderer": "ol",
      "maputnik:renderer_version": "10",
    });

    await wrapper.find("[data-wd-key='modal:settings.light-intensity']").setValue("0.5");
    await wrapper.find("[data-wd-key='modal:settings.maputnik:terrain_source']").setValue("dem");
    await wrapper.find("[data-wd-key='modal:settings.sky-horizon-blend']").setValue("0.2");
    await wrapper.find("[data-wd-key='modal:settings.transition-duration']").setValue("300");
    await wrapper.find("[data-wd-key='modal:settings.projection']").setValue("globe");
    expect((ctx.style.style as any).light).toEqual({ intensity: 0.5 });
    expect((ctx.style.style as any).terrain).toEqual({ source: "dem" });
    expect((ctx.style.style as any).sky).toEqual({ "sky-horizon-blend": 0.2 });
    expect((ctx.style.style as any).transition).toEqual({ duration: 300 });
    expect((ctx.style.style as any).projection).toEqual({ type: "globe" });
    for (const section of ["light", "terrain", "sky", "transition", "projection"]) {
      expect(Object.keys((ctx.style.style as any)[section])).not.toContain("0");
    }

    const noMetadata = mountWithCordis(ModalSettings, createTestContext({ ...testStyle(), metadata: undefined } as any));
    expect(noMetadata.find("[data-wd-key='modal:settings.invalid-metadata']").exists()).toBe(false);
  });

  it("样式名与所有者畸形时输入框为空，编辑后写回干净字符串", async () => {
    const ctx = createTestContext({ ...testStyle(), name: { x: 1 }, owner: ["bad"] } as any);
    const wrapper = mountWithCordis(ModalSettings, ctx);
    expect((wrapper.find("[data-wd-key='modal:settings.name']").element as HTMLInputElement).value).toBe("");
    expect((wrapper.find("[data-wd-key='modal:settings.owner']").element as HTMLInputElement).value).toBe("");
    await wrapper.find("[data-wd-key='modal:settings.name']").setValue("修复样式");
    await wrapper.find("[data-wd-key='modal:settings.owner']").setValue("team-1");
    expect(ctx.style.style.name).toBe("修复样式");
    expect((ctx.style.style as any).owner).toBe("team-1");
    wrapper.unmount();

    const tokenCtx = createTestContext({
      ...testStyle(),
      metadata: {
        "maputnik:renderer": "mapboxgl",
        "maputnik:openmaptiles_access_token": { x: 1 },
        "maputnik:mapbox_access_token": ["bad"],
      },
    } as any);
    const tokenWrapper = mountWithCordis(ModalSettings, tokenCtx);
    expect((tokenWrapper.find("[data-wd-key='modal:settings.maputnik:openmaptiles_access_token']").element as HTMLInputElement).value).toBe("");
    expect((tokenWrapper.find("[data-wd-key='modal:settings.maputnik:mapbox_access_token']").element as HTMLInputElement).value).toBe("");
    tokenWrapper.unmount();
  });

  it("terrain.source 畸形时输入框为空，编辑后写回字符串并保留其它地形字段", async () => {
    const ctx = createTestContext({
      ...testStyle(),
      terrain: { source: { x: 1 }, exaggeration: "bad" },
    } as any);
    const wrapper = mountWithCordis(ModalSettings, ctx);
    const sourceInput = wrapper.find("[data-wd-key='modal:settings.maputnik:terrain_source']");
    expect((sourceInput.element as HTMLInputElement).value).toBe("");
    const exaggerationInput = wrapper.find("[data-wd-key='modal:settings.terrain-exaggeration']");
    expect((exaggerationInput.element as HTMLInputElement).value).toBe("");

    await sourceInput.setValue("dem");
    expect((ctx.style.style as any).terrain).toEqual({ source: "dem", exaggeration: "bad" });
    await exaggerationInput.setValue("1.5");
    expect((ctx.style.style as any).terrain).toEqual({ source: "dem", exaggeration: 1.5 });
  });
});

describe("SourceTypeEditor", () => {
  it("按不同 mode 渲染并提交相应字段", async () => {
    const wrapper = mount(SourceTypeEditor, {
      props: { mode: "tilejson_vector" as const, source: { type: "vector", url: "https://x/t.json" } },
    });
    await wrapper.find("[data-wd-key='source-url']").setValue("https://x/v2.json");
    expect(wrapper.emitted("update:source")!.at(-1)![0]).toEqual({ type: "vector", url: "https://x/v2.json" });

    await wrapper.setProps({ mode: "tile_vector", source: { type: "vector", tiles: ["https://x/{z}/{x}/{y}.pbf"] } });
    const schemeSelect = wrapper.find("[data-wd-key='modal:sources.add.scheme_type']");
    expect(schemeSelect.findAll("option").map(option => option.text())).toEqual([
      "XYZ（Slippy 切片命名方案）",
      "TMS（OSGeo 规范切片方案）",
    ]);
    await schemeSelect.setValue("tms");
    expect(await applySourceEmit(wrapper)).toMatchObject({ scheme: "tms", tiles: ["https://x/{z}/{x}/{y}.pbf"] });
    await wrapper.find("[data-wd-key='modal:sources.add.minzoom']").setValue("2");
    expect(await applySourceEmit(wrapper)).toMatchObject({ minzoom: 2 });
    await wrapper.find("[data-wd-key='modal:sources.add.maxzoom']").setValue("14");
    expect(await applySourceEmit(wrapper)).toMatchObject({ minzoom: 2, maxzoom: 14 });
    await wrapper.find("[data-wd-key='source-tile-url-add']").trigger("click");
    await applySourceEmit(wrapper);
    const tiles = wrapper.findAll("[data-wd-key='source-tile-url']");
    expect(tiles).toHaveLength(2);
    await tiles[1].setValue("https://x/b/{z}/{x}/{y}.pbf");
    expect(await applySourceEmit(wrapper)).toMatchObject({ tiles: ["https://x/{z}/{x}/{y}.pbf", "https://x/b/{z}/{x}/{y}.pbf"] });
    expect(wrapper.findAll("[data-wd-key='source-tile-url']")).toHaveLength(2);
    await wrapper.find("[data-wd-key='dynamic-array-remove:0']").trigger("click");
    expect(wrapper.emitted("update:source")!.at(-1)![0].tiles).toEqual(["https://x/b/{z}/{x}/{y}.pbf"]);
  });

  it("geojson / pmtiles / image / video 各自字段", async () => {
    const wrapper = mount(SourceTypeEditor, {
      props: { mode: "geojson_url" as const, source: { type: "geojson", data: "https://x/a.geojson" } },
    });
    await wrapper.find("[data-wd-key='source-url']").setValue("https://x/b.geojson");
    expect(wrapper.emitted("update:source")!.at(-1)![0]).toEqual({ type: "geojson", data: "https://x/b.geojson" });
    expect(wrapper.find("[data-wd-key='source-cluster']").exists()).toBe(false);

    await wrapper.setProps({ mode: "geojson_json", source: { type: "geojson", data: { type: "FeatureCollection", features: [] }, cluster: false } });
    expect(wrapper.find("[data-wd-key='source-cluster']").attributes("aria-label")).toBe("聚合");
    expect(wrapper.find("[data-wd-key='source-line-metrics']").attributes("aria-label")).toBe("线条度量");
    expect(wrapper.find("[data-wd-key='source-generate-id']").attributes("aria-label")).toBe("生成要素 ID");
    await wrapper.find("[data-wd-key='source-cluster']").setValue(true);
    expect(await applySourceEmit(wrapper)).toMatchObject({ cluster: true });
    await wrapper.find("[data-wd-key='source-promote-id']").setValue("id");
    expect(await applySourceEmit(wrapper)).toMatchObject({ promoteId: "id" });
    expect(wrapper.find("[data-wd-key='source-generate-id']").exists()).toBe(true);

    await wrapper.setProps({ mode: "pmtiles_vector", source: { type: "vector", url: "pmtiles://https://x/a.pmtiles" } });
    await wrapper.find("[data-wd-key='modal:sources.add.source_url']").setValue("https://cdn.example.com/b.pmtiles");
    expect(await applySourceEmit(wrapper)).toEqual({ type: "vector", url: "pmtiles://https://cdn.example.com/b.pmtiles" });

    await wrapper.setProps({ mode: "image", source: { type: "image", url: "https://x/a.png", coordinates: [[0, 0], [0, 0], [0, 0], [0, 0]] } });
    await wrapper.find("[data-wd-key='source-url']").setValue("https://x/b.png");
    expect(await applySourceEmit(wrapper)).toMatchObject({ url: "https://x/b.png" });
    const coordInputs = wrapper.findAll(".mut-number-input");
    expect(coordInputs[0].attributes("aria-label")).toBe("左上角坐标 经度");
    expect(coordInputs[1].attributes("aria-label")).toBe("左上角坐标 纬度");
    await coordInputs[0].setValue("1");
    expect(await applySourceEmit(wrapper)).toMatchObject({ coordinates: [[1, 0], [0, 0], [0, 0], [0, 0]] });
    await coordInputs[1].setValue("2");
    expect(await applySourceEmit(wrapper)).toMatchObject({ coordinates: [[1, 2], [0, 0], [0, 0], [0, 0]] });

    await wrapper.setProps({ mode: "video", source: { type: "video", urls: ["https://x/a.mp4"], coordinates: [[0, 0], [0, 0], [0, 0], [0, 0]] } });
    await wrapper.find("[data-wd-key='source-video-url-add']").trigger("click");
    await applySourceEmit(wrapper);
    const videoInputs = wrapper.findAll("[data-wd-key='source-video-url']");
    expect(videoInputs).toHaveLength(2);
    await videoInputs[1].setValue("https://x/b.mp4");
    expect((await applySourceEmit(wrapper)).urls).toEqual(["https://x/a.mp4", "https://x/b.mp4"]);
  });

  it("raster 设置 tileSize / encoding；vector 的 promoteId 映射校验", async () => {
    const wrapper = mount(SourceTypeEditor, {
      props: { mode: "tilexyz_raster-dem" as const, source: { type: "raster-dem", tiles: ["https://x/{z}/{x}/{y}.png"], scheme: "xyz" } },
    });
    await wrapper.find("[data-wd-key='modal:sources.add.tile_size']").setValue("128");
    const firstEdit = await applySourceEmit(wrapper);
    expect(firstEdit.tileSize).toBe(128);
    expect(firstEdit).not.toHaveProperty("scheme");
    await wrapper.find("[data-wd-key='source-encoding']").setValue("terrarium");
    await applySourceEmit(wrapper);
    expect(wrapper.emitted("update:source")!.at(-1)![0]).toMatchObject({ tileSize: 128, encoding: "terrarium" });
    expect(wrapper.find("[data-wd-key='modal:sources.add.scheme_type']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='source-attribution']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='source-volatile']").exists()).toBe(false);

    const vector = mount(SourceTypeEditor, {
      props: { mode: "tilejson_vector" as const, source: { type: "vector", url: "https://x/t.json" } },
    });
    const mappingBlock = vector.find("[data-wd-key='source-promote-id-mapping']");
    expect(mappingBlock.element.tagName).toBe("DIV");
    expect(mappingBlock.classes()).toContain("mut-field");
    expect(mappingBlock.find("[data-wd-key='json-editor']").exists()).toBe(true);
    const editor = vector.findComponent({ name: "JsonCodeEditor" });
    editor.vm.$emit("update:modelValue", { water: "id" });
    await nextTick();
    expect(vector.emitted("update:source")!.at(-1)![0].promoteId).toEqual({ water: "id" });
    editor.vm.$emit("update:modelValue", { water: 123 });
    await nextTick();
    expect(vector.text()).toContain("输入一个将源图层名称映射到属性名称的 JSON 对象。");
  });

  it("瓦片源畸形缩放字段留空并显示占位默认值，编辑后写回数值", async () => {
    const wrapper = mount(SourceTypeEditor, {
      props: {
        mode: "tile_vector" as const,
        source: { type: "vector", tiles: ["https://x/{z}/{x}/{y}.pbf"], minzoom: { x: 1 }, maxzoom: "5" } as any,
      },
    });
    const minZoom = wrapper.find("[data-wd-key='modal:sources.add.minzoom']");
    const maxZoom = wrapper.find("[data-wd-key='modal:sources.add.maxzoom']");
    expect((minZoom.element as HTMLInputElement).value).toBe("");
    expect(minZoom.attributes("placeholder")).toBe("0");
    expect((maxZoom.element as HTMLInputElement).value).toBe("");
    expect(maxZoom.attributes("placeholder")).toBe("22");
    await minZoom.setValue("3");
    expect((await applySourceEmit(wrapper)).minzoom).toBe(3);
    const maxAfter = wrapper.find("[data-wd-key='modal:sources.add.maxzoom']");
    expect((maxAfter.element as HTMLInputElement).value).toBe("");
    await maxAfter.setValue("12");
    expect((await applySourceEmit(wrapper)).maxzoom).toBe(12);

    await wrapper.setProps({
      mode: "tile_vector" as const,
      source: { type: "vector", tiles: ["https://x/{z}/{x}/{y}.pbf"] } as any,
    });
    expect((wrapper.find("[data-wd-key='modal:sources.add.minzoom']").element as HTMLInputElement).value).toBe("0");
    expect((wrapper.find("[data-wd-key='modal:sources.add.maxzoom']").element as HTMLInputElement).value).toBe("22");
  });

  it("栅格源畸形 tileSize / minzoom 留空并显示占位默认值，编辑后写回数值", async () => {
    const wrapper = mount(SourceTypeEditor, {
      props: {
        mode: "tile_raster" as const,
        source: { type: "raster", tiles: ["https://x/{z}/{x}/{y}.png"], minzoom: "3", maxzoom: 14, tileSize: { x: 1 } } as any,
      },
    });
    const minZoom = wrapper.find("[data-wd-key='modal:sources.add.minzoom']");
    const tileSize = wrapper.find("[data-wd-key='modal:sources.add.tile_size']");
    expect((wrapper.find("[data-wd-key='modal:sources.add.maxzoom']").element as HTMLInputElement).value).toBe("14");
    expect((minZoom.element as HTMLInputElement).value).toBe("");
    expect(minZoom.attributes("placeholder")).toBe("0");
    expect((tileSize.element as HTMLInputElement).value).toBe("");
    expect(tileSize.attributes("placeholder")).toBe("512");
    await tileSize.setValue("256");
    expect((await applySourceEmit(wrapper)).tileSize).toBe(256);
    const minAfter = wrapper.find("[data-wd-key='modal:sources.add.minzoom']");
    expect((minAfter.element as HTMLInputElement).value).toBe("");
    await minAfter.setValue("2");
    expect((await applySourceEmit(wrapper)).minzoom).toBe(2);
  });

  it("畸形布尔字段显示未勾选「否」，点击后写回 true", async () => {
    const wrapper = mount(SourceTypeEditor, {
      props: {
        mode: "geojson_json" as const,
        source: {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
          cluster: "bad",
          lineMetrics: 1,
          generateId: "yes",
        } as any,
      },
    });
    for (const key of ["source-cluster", "source-line-metrics", "source-generate-id"]) {
      const checkbox = wrapper.find(`[data-wd-key='${key}']`);
      expect((checkbox.element as HTMLInputElement).checked).toBe(false);
      expect(checkbox.element.parentElement?.textContent?.trim()).toBe("否");
    }
    await wrapper.find("[data-wd-key='source-cluster']").setValue(true);
    expect(await applySourceEmit(wrapper)).toMatchObject({ cluster: true });
    await wrapper.find("[data-wd-key='source-line-metrics']").setValue(true);
    expect(await applySourceEmit(wrapper)).toMatchObject({ lineMetrics: true });
    await wrapper.find("[data-wd-key='source-generate-id']").setValue(true);
    expect(await applySourceEmit(wrapper)).toMatchObject({ generateId: true });
  });
});

describe("ModalSources", () => {
  it("展示已有 source 并可修改、删除、添加公共源与新建 source", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalSources, ctx, {
      stubs: { JsonCodeEditor: { name: "JsonCodeEditor", template: "<div class='json-editor-stub' />" } },
    });
    expect(wrapper.find("[data-wd-key='source-item:places']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='modal:sources.add.source_id']").attributes("aria-label")).toBe("源ID");
    expect(wrapper.find("[data-wd-key='modal:sources.add.source_id']").attributes("placeholder")).toBe("源ID");
    expect(wrapper.find("[data-wd-key='modal:sources.add.source_type']").attributes("aria-label")).toBe("源类型");
    expect(wrapper.find("[data-wd-key='modal:sources.add.source_type']").findAll("option").map(option => option.text()))
      .toContain("矢量数据 (TileJSON 地址)");

    const editor = wrapper.find("[data-wd-key='source-item:places']").findComponent({ name: "JsonCodeEditor" });
    editor.vm.$emit("update:modelValue", "https://example.com/new.geojson");
    await nextTick();
    expect((ctx.style.style.sources as any).places.data).toBe("https://example.com/new.geojson");
    const urlInput = wrapper.find("[data-wd-key='source-item:places'] [data-wd-key='source-url']");
    expect(urlInput.exists()).toBe(true);
    await urlInput.setValue("https://example.com/newer.geojson");
    expect((ctx.style.style.sources as any).places.data).toBe("https://example.com/newer.geojson");

    await wrapper.find("[data-wd-key='source-delete:places']").trigger("click");
    expect(ctx.style.style.sources).toEqual({});
    expect(wrapper.find("[data-wd-key='source-item:places']").exists()).toBe(false);

    await wrapper.find("[data-wd-key='public-source:openmaptiles']").trigger("click");
    expect((ctx.style.style.sources as any).openmaptiles).toMatchObject({
      type: "vector",
      url: "https://api.maptiler.com/tiles/v3-openmaptiles/tiles.json?key=get_your_own_OpIi9ZULNHzrESv6T2vL",
    });

    await wrapper.find("[data-wd-key='modal:sources.add.source_id']").setValue("simple");
    await wrapper.find("[data-wd-key='modal:sources.add.source_type']").setValue("geojson_url");
    const newUrl = wrapper.find(".mut-source-card--draft [data-wd-key='source-url']");
    await newUrl.setValue("https://example.com/simple.geojson");
    await wrapper.find("[data-wd-key='modal:sources.add.add_source']").trigger("click");
    expect((ctx.style.style.sources as any).simple.data).toBe("https://example.com/simple.geojson");
    expect((wrapper.find("[data-wd-key='modal:sources.add.source_id']").element as HTMLInputElement).value).toMatch(/^source-/);
  });

  it("切换源类型只复用同类字段，不把 url/tiles 等带入无关 source", async () => {
    const ctx = createTestContext(createEmptyStyle());
    const wrapper = mountWithCordis(ModalSources, ctx, {
      stubs: { JsonCodeEditor: { template: "<div class='json-editor-stub' />" } },
    });
    const typeSelect = wrapper.find("[data-wd-key='modal:sources.add.source_type']");
    const idInput = wrapper.find("[data-wd-key='modal:sources.add.source_id']");
    const addButton = wrapper.find("[data-wd-key='modal:sources.add.add_source']");
    const draft = () => wrapper.find(".mut-source-card--draft");

    // 默认 tilejson_vector 带有 url；切到 geojson_json 后不应把 url 带过去
    expect(draft().find("[data-wd-key='source-url']").exists()).toBe(true);
    await typeSelect.setValue("geojson_json");
    expect(draft().find("[data-wd-key='source-url']").exists()).toBe(false);
    await idInput.setValue("gj");
    await addButton.trigger("click");
    expect((ctx.style.style.sources as any).gj).toEqual({
      type: "geojson",
      data: "",
      cluster: false,
    });
    // 新建的 JSON GeoJSON source 添加后仍应停留在 JSON 编辑器，而不是误判成 URL 编辑器
    const gjCard = wrapper.find("[data-wd-key='source-item:gj']");
    expect(gjCard.find("[data-wd-key='source-url']").exists()).toBe(false);
    expect(gjCard.find(".json-editor-stub").exists()).toBe(true);

    // 切到 tile_vector 不应带入 url，也不应带入上一步的 cluster
    await typeSelect.setValue("tile_vector");
    expect(draft().find("[data-wd-key='source-url']").exists()).toBe(false);
    expect((draft().find("[data-wd-key='modal:sources.add.scheme_type']").element as HTMLSelectElement).value).toBe("xyz");
    await idInput.setValue("tv");
    await addButton.trigger("click");
    const vector = (ctx.style.style.sources as any).tv;
    expect(vector).toMatchObject({
      type: "vector",
      minzoom: 0,
      maxzoom: 14,
      scheme: "xyz",
    });
    expect(vector).not.toHaveProperty("url");
    expect(Array.isArray(vector.tiles)).toBe(true);

    // tile_raster 上编辑的 tiles/zoom/scheme/tileSize 切到 tile_vector 时按 React 规则沿用同类字段，但不带 tileSize
    await typeSelect.setValue("tile_raster");
    await draft().find("[data-wd-key='source-tile-url']").setValue("https://example.com/{z}/{x}/{y}.png");
    const rasterMinZoom = draft().find("[data-wd-key='modal:sources.add.minzoom']");
    await rasterMinZoom.setValue("3");
    await rasterMinZoom.trigger("change");
    const rasterMaxZoom = draft().find("[data-wd-key='modal:sources.add.maxzoom']");
    await rasterMaxZoom.setValue("11");
    await rasterMaxZoom.trigger("change");
    await draft().find("[data-wd-key='modal:sources.add.scheme_type']").setValue("tms");
    await draft().find("[data-wd-key='modal:sources.add.tile_size']").setValue("256");
    await draft().find("[data-wd-key='modal:sources.add.tile_size']").trigger("change");
    await typeSelect.setValue("tile_vector");
    expect(draft().find("[data-wd-key='modal:sources.add.tile_size']").exists()).toBe(false);
    await idInput.setValue("tv2");
    await addButton.trigger("click");
    expect((ctx.style.style.sources as any).tv2).toEqual({
      type: "vector",
      tiles: ["https://example.com/{z}/{x}/{y}.png"],
      minzoom: 3,
      maxzoom: 11,
      scheme: "tms",
    });

    // 从 tile_vector 切到 tilejson_* 时使用新的默认 url，不残留 tiles
    await typeSelect.setValue("tilejson_raster");
    const rasterUrl = draft().find("[data-wd-key='source-url']");
    expect((rasterUrl.element as HTMLInputElement).value).toContain("tilejson.json");
    expect(draft().find("[data-wd-key='source-tile-url']").exists()).toBe(false);
  });

  it("重复或空 source id 会报错；无 source 时显示空状态", async () => {
    const ctx = createTestContext(createEmptyStyle());
    const wrapper = mountWithCordis(ModalSources, ctx, {
      stubs: { JsonCodeEditor: { template: "<div class='json-editor-stub' />" } },
    });
    expect(wrapper.find(".mut-empty").text()).toContain("此样式中没有数据源");
    await wrapper.find("[data-wd-key='modal:sources.add.source_id']").setValue("");
    await wrapper.find("[data-wd-key='modal:sources.add.add_source']").trigger("click");
    expect(wrapper.text()).toContain("数据源 ID 不能为空");
    await wrapper.find("[data-wd-key='modal:sources.add.source_id']").setValue("dup");
    await wrapper.find("[data-wd-key='modal:sources.add.add_source']").trigger("click");
    expect(ctx.style.style.sources).toHaveProperty("dup");
    await wrapper.find("[data-wd-key='modal:sources.add.source_id']").setValue("dup");
    await wrapper.find("[data-wd-key='modal:sources.add.add_source']").trigger("click");
    expect(wrapper.text()).toContain("已存在相同 ID 的数据源");

    // 继承自 Object.prototype 的属性名不是已有 source，允许创建；再次添加才判重
    await wrapper.find("[data-wd-key='modal:sources.add.source_id']").setValue("toString");
    await wrapper.find("[data-wd-key='modal:sources.add.source_type']").setValue("geojson_url");
    await wrapper.find("[data-wd-key='modal:sources.add.add_source']").trigger("click");
    expect(Object.prototype.hasOwnProperty.call(ctx.style.style.sources, "toString")).toBe(true);
    expect(wrapper.find("[data-wd-key='source-item:toString']").exists()).toBe(true);
    await wrapper.find("[data-wd-key='modal:sources.add.source_id']").setValue("toString");
    await wrapper.find("[data-wd-key='modal:sources.add.add_source']").trigger("click");
    expect(wrapper.text()).toContain("已存在相同 ID 的数据源");
    expect((ctx.style.style.sources as any).toString.type).toBe("geojson");

    // __proto__ 不当作普通 source id，直接给出明确的保留名错误
    await wrapper.find("[data-wd-key='modal:sources.add.source_id']").setValue("__proto__");
    await wrapper.find("[data-wd-key='modal:sources.add.add_source']").trigger("click");
    expect(wrapper.text()).toContain("数据源 ID 不能是 __proto__");
    expect(Object.prototype.hasOwnProperty.call(ctx.style.style.sources, "__proto__")).toBe(false);
  });

  it("编辑已有矢量源时只提交样式源字段，不把源目录 layers/fields 写回 style", async () => {
    const ctx = createTestContext();
    const source = { type: "vector", url: "pmtiles://https://example.com/x.pmtiles" };
    ctx.style.addSource("tiles", source as any);
    ctx.style.setSourceCatalog({
      tiles: {
        ...source,
        layers: ["earth"],
        fields: { earth: ["kind"] },
        catalogLoaded: true,
      } as any,
    });
    const wrapper = mountWithCordis(ModalSources, ctx, {
      stubs: { JsonCodeEditor: { template: "<div class='json-editor-stub' />" } },
    });
    const card = wrapper.find("[data-wd-key='source-item:tiles']");
    const minZoom = card.find("input[data-wd-key='modal:sources.add.minzoom']");
    expect(minZoom.exists()).toBe(true);
    await minZoom.setValue("10");
    await minZoom.trigger("change");
    const edited = (ctx.style.style.sources as any).tiles;
    expect(edited).toMatchObject({ type: "vector", url: source.url, minzoom: 10 });
    expect(edited).not.toHaveProperty("layers");
    expect(edited).not.toHaveProperty("fields");
    expect(edited).not.toHaveProperty("catalogLoaded");
  });
});

describe("ModalSources 畸形数据源容错", () => {
  it("sources 根字段无效时显示警告，新增数据源后重建列表并恢复合法", async () => {
    const style = {
      version: 8,
      id: "invalid-root",
      sources: null,
      layers: [{ id: "bg", type: "background" }],
    } as unknown as StyleSpecificationWithId;
    const ctx = createTestContext(style);
    const wrapper = mountWithCordis(ModalSources, ctx, {
      stubs: { JsonCodeEditor: { name: "JsonCodeEditor", template: "<div class='json-editor-stub' />" } },
    });
    expect((ctx.style.style as any).sources).toBeNull();
    const warning = wrapper.find("[data-wd-key='modal:sources.invalid-root']");
    expect(warning.exists()).toBe(true);
    expect(warning.text()).toContain("当前样式的数据源结构无效（需要对象）");
    expect(wrapper.find(".mut-empty").text()).toContain("此样式中没有数据源");

    await wrapper.find("[data-wd-key='modal:sources.add.source_id']").setValue("fresh");
    await wrapper.find("[data-wd-key='modal:sources.add.source_type']").setValue("geojson_url");
    await wrapper.find(".mut-source-card--draft [data-wd-key='source-url']").setValue("https://example.com/fresh.geojson");
    await wrapper.find("[data-wd-key='modal:sources.add.add_source']").trigger("click");
    expect((ctx.style.style.sources as any).fresh.data).toBe("https://example.com/fresh.geojson");
    expect(wrapper.find("[data-wd-key='modal:sources.invalid-root']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='source-item:fresh']").exists()).toBe(true);
  });

  it("原始值/空值 source 条目显示无效提示且可删除，孤立畸形条目不影响其他源编辑", async () => {
    const base = testStyle();
    const style = {
      ...base,
      sources: {
        ...base.sources,
        badNumber: 123,
        badNull: null,
        bogus: { type: "bogus" },
      },
    } as unknown as StyleSpecificationWithId;
    const ctx = createTestContext(style);
    const wrapper = mountWithCordis(ModalSources, ctx, {
      stubs: { JsonCodeEditor: { name: "JsonCodeEditor", template: "<div class='json-editor-stub' />" } },
    });
    expect((ctx.style.style.sources as any).badNumber).toBe(123);
    expect(wrapper.find("[data-wd-key='source-invalid:badNumber']").text()).toContain("数据源条目无效（需要对象）");
    expect(wrapper.find("[data-wd-key='source-invalid:badNull']").text()).toContain("数据源条目无效（需要对象）");
    const bogusCard = wrapper.find("[data-wd-key='source-item:bogus']");
    expect(bogusCard.find("[data-wd-key='source-invalid:bogus']").exists()).toBe(false);
    expect(bogusCard.text()).toContain("不支持的数据源类型");

    await wrapper.find("[data-wd-key='source-delete:badNumber']").trigger("click");
    expect((ctx.style.style.sources as any).badNumber).toBeUndefined();
    expect(wrapper.find("[data-wd-key='source-item:badNumber']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='source-item:places']").exists()).toBe(true);
    expect((ctx.style.style.sources as any).places).toBeTruthy();
  });
});

describe("ModalOpen", () => {
  it("从 URL 加载合法样式并派发 open；错误样式显示错误", async () => {
    const style = testStyle();
    vi.stubGlobal("fetch", vi.fn(async () => response(style)));
    const wrapper = mount(ModalOpen);
    expect(wrapper.find("[data-wd-key='modal:open.file.input']").attributes("aria-label")).toBe("样式文件");
    expect(wrapper.find("[data-wd-key='modal:open.url.input']").attributes("aria-label")).toBe("样式URL");
    await wrapper.find("[data-wd-key='modal:open.url.input']").setValue("https://example.com/style.json");
    await wrapper.find("[data-wd-key='modal:open.url.button']").trigger("click");
    await vi.waitFor(() => expect(wrapper.emitted("open")).toBeTruthy());
    expect((wrapper.emitted("open")![0][0] as StyleSpecificationWithId).layers).toHaveLength(3);

    vi.stubGlobal("fetch", vi.fn(async () => response({ version: 8 })));
    await wrapper.find("[data-wd-key='modal:open.url.button']").trigger("click");
    await vi.waitFor(() => expect(wrapper.find("[data-wd-key='modal:open.error']").exists()).toBe(true));
    expect(wrapper.find("[data-wd-key='modal:open.error']").text()).toContain("layers");

    vi.stubGlobal("fetch", vi.fn(async () => response({ version: 8, layers: [], sources: [] })));
    await wrapper.find("[data-wd-key='modal:open.url.button']").trigger("click");
    await vi.waitFor(() => expect(wrapper.find("[data-wd-key='modal:open.error']").text()).toContain("sources"));
  });

  it("输入 URL 后无需失焦，直接按 Enter 也能加载当前草稿", async () => {
    const style = testStyle();
    const fetchMock = vi.fn(async () => response(style));
    vi.stubGlobal("fetch", fetchMock);
    const wrapper = mount(ModalOpen);
    const input = wrapper.find("[data-wd-key='modal:open.url.input']");
    (input.element as HTMLInputElement).value = "https://example.com/enter.json";
    await input.trigger("input");
    expect(wrapper.emitted("update:url")!.at(-1)).toEqual(["https://example.com/enter.json"]);
    await input.trigger("keydown", { key: "Enter" });
    await vi.waitFor(() => expect(wrapper.emitted("open")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith("https://example.com/enter.json", { mode: "cors", credentials: "same-origin" });
  });

  it("受控 URL 通过 update:url 同步，本地文件打开成功后清空 URL", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response(testStyle())));
    const wrapper = mount(ModalOpen, { props: { url: "https://example.com/remember.json" } });
    const input = wrapper.find("[data-wd-key='modal:open.url.input']");
    expect((input.element as HTMLInputElement).value).toBe("https://example.com/remember.json");
    await input.setValue("https://example.com/next.json");
    expect(wrapper.emitted("update:url")!.at(-1)).toEqual(["https://example.com/next.json"]);

    await wrapper.find("[data-wd-key='modal:open.url.button']").trigger("click");
    await vi.waitFor(() => expect(wrapper.emitted("open")).toBeTruthy());
    expect(wrapper.emitted("update:url")!.at(-1)).toEqual(["https://example.com/next.json"]);

    const file = new File([JSON.stringify(testStyle())], "local.json", { type: "application/json" });
    Object.defineProperty(wrapper.find("[data-wd-key='modal:open.file.input']").element, "files", { value: [file], configurable: true });
    await wrapper.find("[data-wd-key='modal:open.file.input']").trigger("change");
    await vi.waitFor(() => expect(wrapper.emitted("open")!.length).toBe(2));
    expect(wrapper.emitted("update:url")!.at(-1)).toEqual([""]);
    expect((wrapper.find("[data-wd-key='modal:open.url.input']").element as HTMLInputElement).value).toBe("");
  });

  it("画廊缩略图加载中/失败时降级为字母占位，错误关闭按钮使用图标", async () => {
    const wrapper = mount(ModalOpen);
    expect(wrapper.find("[data-wd-key='open:gallery:0-empty-style'] .mut-gallery__title").text()).toBe("空白样式");
    const card = wrapper.find("[data-wd-key='open:gallery:americana']");
    const img = card.find("img.mut-gallery__thumb");
    expect(img.exists()).toBe(true);
    expect(img.attributes("loading")).toBe("lazy");
    // 加载中也能看到渐变底与字母占位（图片覆盖在其上）
    expect(card.find(".mut-gallery__thumb-mark").text()).toBe("A");
    expect(card.find(".mut-gallery__thumbwrap").classes()).not.toContain("is-fallback");
    await img.trigger("error");
    expect(card.find("img").exists()).toBe(false);
    expect(card.find(".mut-gallery__thumbwrap").classes()).toContain("is-fallback");
    expect(card.find(".mut-gallery__thumb-mark").text()).toBe("A");

    await wrapper.find("[data-wd-key='modal:open.url.input']").trigger("keydown", { key: "Enter" });
    const close = wrapper.find("[data-wd-key='modal:open.error'] .mut-modal-error__close");
    expect(close.exists()).toBe(true);
    expect(close.attributes("aria-label")).toBe("关闭错误提示");
    expect(close.find("[data-icon='x']").exists()).toBe(true);
  });

  it("空 URL 禁用加载按钮但 Enter 仍提示；加载中可取消；支持本地文件和公共画廊", async () => {
    const wrapper = mount(ModalOpen);
    const loadButton = wrapper.find("[data-wd-key='modal:open.url.button']");
    expect(loadButton.attributes("disabled")).toBeDefined();
    expect(wrapper.find("[data-wd-key='modal:open.error']").exists()).toBe(false);

    // 对齐 React：空 URL 时按钮禁用；键盘 Enter 仍给出明确错误提示
    await wrapper.find("[data-wd-key='modal:open.url.input']").trigger("keydown", { key: "Enter" });
    expect(wrapper.find("[data-wd-key='modal:open.error']").text()).toContain("请输入样式 URL");

    let resolveFetch: (value: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { resolveFetch = resolve; })));
    await wrapper.find("[data-wd-key='modal:open.url.input']").setValue("https://example.com/slow.json");
    expect(loadButton.attributes("disabled")).toBeUndefined();
    await loadButton.trigger("click");
    expect(wrapper.find("[data-wd-key='modal:loading']").exists()).toBe(true);
    await wrapper.find("[data-wd-key='modal:loading'] button").trigger("click");
    expect(wrapper.find("[data-wd-key='modal:loading']").exists()).toBe(false);
    resolveFetch(response(testStyle()));
    await nextTick();
    expect(wrapper.emitted("open")).toBeUndefined();

    // 画廊点击会触发 fetch(testStyle)
    vi.stubGlobal("fetch", vi.fn(async () => response(testStyle())));
    const gallery = wrapper.find("[data-wd-key='open:gallery:americana']");
    expect(gallery.exists()).toBe(true);
    await gallery.trigger("click");
    await vi.waitFor(() => expect(wrapper.emitted("open")).toBeTruthy());

    // 本地文件
    const file = new File([JSON.stringify(testStyle())], "local.json", { type: "application/json" });
    const input = wrapper.find("[data-wd-key='modal:open.file.input']");
    Object.defineProperty(input.element, "files", { value: [file], configurable: true });
    await input.trigger("change");
    await vi.waitFor(() => expect(wrapper.emitted("open")!.length).toBe(2));
  });

  it("打开样式时拒绝畸形图层或数据源条目并显示错误", async () => {
    const wrapper = mount(ModalOpen);
    const input = wrapper.find("[data-wd-key='modal:open.file.input']");
    const invalidCases: Array<[unknown, string]> = [
      [{ version: 8, id: "bad", sources: {}, layers: [null] }, "每个图层"],
      [{ version: 8, id: "bad", sources: { broken: "oops" }, layers: [] }, "每个数据源"],
    ];
    for (const [payload, expected] of invalidCases) {
      const file = new File([JSON.stringify(payload)], "bad.json", { type: "application/json" });
      Object.defineProperty(input.element, "files", { value: [file], configurable: true });
      await input.trigger("change");
      await flushPromises();
      expect(wrapper.find("[data-wd-key='modal:open.error']").text()).toContain(expected);
      expect(wrapper.emitted("open")).toBeUndefined();
    }
  });

  it("本地 JSON 语法错误、网络失败、HTTP 错误与远程 JSON 解析错误均给出中文提示", async () => {
    const wrapper = mount(ModalOpen);
    const input = wrapper.find("[data-wd-key='modal:open.file.input']");
    const badFile = new File(["{not valid"], "bad.json", { type: "application/json" });
    Object.defineProperty(input.element, "files", { value: [badFile], configurable: true });
    await input.trigger("change");
    await flushPromises();
    const fileError = wrapper.find("[data-wd-key='modal:open.error']").text();
    expect(fileError).toContain("JSON 格式");
    expect(fileError).not.toContain("Unexpected");
    expect(fileError).not.toContain("Unexpected end");

    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const urlInput = wrapper.find("[data-wd-key='modal:open.url.input']");
    await urlInput.setValue("https://example.com/unreachable.json");
    await wrapper.find("[data-wd-key='modal:open.url.button']").trigger("click");
    await vi.waitFor(() => expect(wrapper.find("[data-wd-key='modal:open.error']").text()).toContain("网络请求失败"));
    expect(wrapper.find("[data-wd-key='modal:open.error']").text()).not.toContain("Failed to fetch");

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) } as unknown as Response)));
    await wrapper.find("[data-wd-key='modal:open.url.button']").trigger("click");
    await vi.waitFor(() => expect(wrapper.find("[data-wd-key='modal:open.error']").text()).toContain("加载样式失败（HTTP 404）"));

    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => { throw new SyntaxError("Unexpected end of JSON input"); },
    } as unknown as Response)));
    await wrapper.find("[data-wd-key='modal:open.url.button']").trigger("click");
    await vi.waitFor(() => expect(wrapper.find("[data-wd-key='modal:open.error']").text()).toContain("JSON 格式无效：内容意外结束"));
  });
});

describe("ModalExport", () => {
  it("维护 access token，下载 JSON 与 HTML，另存为在无 picker 时退化为下载", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalExport, ctx, { props: { maplibreVersion: "6.0.0" } });
    expect(wrapper.find("[data-wd-key='modal:export.maputnik:openmaptiles_access_token']").attributes("aria-label")).toBe("MapTiler 访问令牌");
    expect(wrapper.text()).toContain("MapTiler 访问令牌");
    await wrapper.find("[data-wd-key='modal:export.maputnik:openmaptiles_access_token']").setValue("secret-token");
    expect((ctx.style.style.metadata as any)["maputnik:openmaptiles_access_token"]).toBe("secret-token");

    await wrapper.find("[data-wd-key='modal:export.save']").trigger("click");
    expect(downloadMock).toHaveBeenLastCalledWith("test_style.json", expect.stringContaining("\"version\": 8"), "application/json");
    expect(wrapper.find("[data-wd-key='modal:export.status']").text()).toContain("已保存 test_style.json");

    await wrapper.find("[data-wd-key='modal:export.html']").trigger("click");
    expect(downloadMock).toHaveBeenLastCalledWith("test_style.html", expect.stringContaining("maplibre-gl@6.0.0"), "text/html");

    downloadMock.mockClear();
    await wrapper.find("[data-wd-key='modal:export.save-as']").trigger("click");
    expect(downloadMock).toHaveBeenCalledTimes(1);

    // File System Access API 存在时使用 picker
    const write = vi.fn();
    const close = vi.fn();
    (window as any).showSaveFilePicker = vi.fn(async () => ({ createWritable: async () => ({ write, close }) }));
    downloadMock.mockClear();
    await wrapper.find("[data-wd-key='modal:export.save-as']").trigger("click");
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(write).toHaveBeenCalledWith(expect.stringContaining("\"version\": 8"));
    expect(downloadMock).not.toHaveBeenCalled();
    delete (window as any).showSaveFilePicker;

    // 已有 File System Access 句柄时直接保存并关闭弹窗，不再弹出 picker
    const reusedWrite = vi.fn();
    const reusedClose = vi.fn();
    const reusedHandle = { createWritable: async () => ({ write: reusedWrite, close: reusedClose }) } as any;
    const picker = vi.fn();
    (window as any).showSaveFilePicker = picker;
    await wrapper.setProps({ fileHandle: reusedHandle });
    await wrapper.find("[data-wd-key='modal:export.save']").trigger("click");
    await vi.waitFor(() => expect(reusedClose).toHaveBeenCalled());
    expect(reusedWrite).toHaveBeenCalledWith(expect.stringContaining("\"version\": 8"));
    expect(picker).not.toHaveBeenCalled();
    expect(wrapper.emitted("close")).toBeTruthy();
    delete (window as any).showSaveFilePicker;
  });

  it("picker 取消保持静默，权限错误在状态区提示且不产生未处理异常", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalExport, ctx, { props: { maplibreVersion: "6.0.0" } });
    const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
    (window as any).showSaveFilePicker = vi.fn(async () => { throw abort; });
    await wrapper.find("[data-wd-key='modal:export.save-as']").trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-wd-key='modal:export.status']").exists()).toBe(false);
    expect(wrapper.emitted("close")).toBeFalsy();

    const denied = Object.assign(new Error("permission denied"), { name: "NotAllowedError" });
    (window as any).showSaveFilePicker = vi.fn(async () => { throw denied; });
    await wrapper.find("[data-wd-key='modal:export.save-as']").trigger("click");
    await flushPromises();
    const status = wrapper.find("[data-wd-key='modal:export.status']");
    expect(status.text()).toContain("保存失败: permission denied");
    expect(status.attributes("role")).toBe("alert");
    expect(status.classes()).toContain("mut-modal-status--error");
    expect(wrapper.emitted("close")).toBeFalsy();

    // 导出 HTML 成功时也会恢复普通状态样式
    await wrapper.find("[data-wd-key='modal:export.html']").trigger("click");
    expect(wrapper.find("[data-wd-key='modal:export.status']").attributes("role")).toBe("status");
    expect(wrapper.find("[data-wd-key='modal:export.status']").classes()).not.toContain("mut-modal-status--error");

    // 再次失败后，后续保存成功时清除错误态
    await wrapper.find("[data-wd-key='modal:export.save-as']").trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-wd-key='modal:export.status']").classes()).toContain("mut-modal-status--error");
    const close = vi.fn();
    (window as any).showSaveFilePicker = vi.fn(async () => ({ createWritable: async () => ({ write: vi.fn(), close }) }));
    await wrapper.find("[data-wd-key='modal:export.save-as']").trigger("click");
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(wrapper.find("[data-wd-key='modal:export.status']").classes()).not.toContain("mut-modal-status--error");
    delete (window as any).showSaveFilePicker;
  });

  it("畸形样式名与令牌值安全显示并导出，不抛异常", async () => {
    const ctx = createTestContext({
      ...testStyle(),
      name: { x: 1 },
      metadata: {
        "maputnik:openmaptiles_access_token": { x: 1 },
        "maputnik:mapbox_access_token": ["bad"],
      },
    } as any);
    const wrapper = mountWithCordis(ModalExport, ctx, { props: { maplibreVersion: "6.0.0" } });
    expect((wrapper.find("[data-wd-key='modal:export.maputnik:openmaptiles_access_token']").element as HTMLInputElement).value).toBe("");
    expect((ctx.style.style.metadata as any)["maputnik:openmaptiles_access_token"]).toEqual({ x: 1 });
    await wrapper.find("[data-wd-key='modal:export.save']").trigger("click");
    expect(downloadMock).toHaveBeenLastCalledWith("test-style.json", expect.stringContaining("\"version\": 8"), "application/json");
    expect(wrapper.find("[data-wd-key='modal:export.status']").text()).toContain("已保存 test-style.json");
    await wrapper.find("[data-wd-key='modal:export.html']").trigger("click");
    expect(downloadMock).toHaveBeenLastCalledWith("test-style.html", expect.stringContaining("<title>Map</title>"), "text/html");
    expect(wrapper.find("[data-wd-key='modal:export.status']").text()).toContain("已保存 test-style.html");
    wrapper.unmount();
  });
});

describe("ModalAddLayer", () => {
  function fieldBlock(wrapper: any, key: string) {
    return wrapper.find(`[data-wd-key='${key}']`);
  }

  function optionsOf(wrapper: any, blockKey: string) {
    return fieldBlock(wrapper, blockKey).findAll(".maputnik-autocomplete-menu-item").map((item: any) => item.text());
  }

  it("校验空 ID / 重复 ID，source 与 source-layer 使用组合框并添加图层", async () => {
    const ctx = createTestContext();
    ctx.style.addSource("roads", { type: "vector", url: "https://x/t.json" } as any);
    ctx.style.setSourceCatalog({
      places: { ...(ctx.style.sourceCatalog.places as any), layers: [], fields: {} },
      roads: { ...(ctx.style.sourceCatalog.roads as any), layers: ["road"], fields: { road: ["class"] } },
    });
    const wrapper = mountWithCordis(ModalAddLayer, ctx);
    expect(wrapper.find("[data-wd-key='add-layer.layer-id.input']").attributes("placeholder")).toBe("图层 ID");

    await wrapper.find("[data-wd-key='add-layer']").trigger("click");
    let banner = wrapper.find(".maputnik-modal-error");
    expect(banner.exists()).toBe(true);
    expect(banner.classes()).toContain("mut-modal-error");
    expect(banner.text()).toContain("图层 ID 不能为空");
    expect(fieldBlock(wrapper, "add-layer.layer-id").find(".mut-field__error").exists()).toBe(false);

    // 修改 ID 时清除错误，再次提交重复 ID 时在顶部横幅展示，并可手动关闭
    await wrapper.find("[data-wd-key='add-layer.layer-id.input']").setValue("buildings");
    expect(wrapper.find(".maputnik-modal-error").exists()).toBe(false);
    await wrapper.find("[data-wd-key='add-layer']").trigger("click");
    banner = wrapper.find(".maputnik-modal-error");
    expect(banner.text()).toContain("图层ID已存在");
    await wrapper.find("[data-wd-key='modal:add-layer.error.close']").trigger("click");
    expect(wrapper.find(".maputnik-modal-error").exists()).toBe(false);

    await wrapper.find("[data-wd-key='add-layer.layer-type.select']").setValue("line");
    await nextTick();
    const sourceBlock = fieldBlock(wrapper, "add-layer.layer-source-block");
    expect(sourceBlock.exists()).toBe(true);
    const sourceInput = sourceBlock.find("input[role='combobox']");
    expect((sourceInput.element as HTMLInputElement).value).toBe("places");
    await sourceInput.trigger("focus");
    // 与 React InputAutocomplete 一致：聚焦时按当前值过滤
    expect(optionsOf(wrapper, "add-layer.layer-source-block")).toEqual(["places"]);
    await sourceInput.setValue("");
    expect(optionsOf(wrapper, "add-layer.layer-source-block")).toEqual(["places", "roads"]);

    // 过滤后选择 roads，watcher 自动把 source-layer 同步到该源的首个图层
    await sourceInput.setValue("roa");
    expect(optionsOf(wrapper, "add-layer.layer-source-block")).toEqual(["roads"]);
    await sourceBlock.find(".maputnik-autocomplete-menu-item").trigger("click");
    await nextTick();
    expect((sourceInput.element as HTMLInputElement).value).toBe("roads");

    const sourceLayerBlock = fieldBlock(wrapper, "layer-source-layer");
    expect(sourceLayerBlock.exists()).toBe(true);
    const sourceLayerInput = sourceLayerBlock.find("input[role='combobox']");
    expect((sourceLayerInput.element as HTMLInputElement).value).toBe("road");
    await sourceLayerInput.trigger("focus");
    expect(optionsOf(wrapper, "layer-source-layer")).toEqual(["road"]);

    await wrapper.find("[data-wd-key='add-layer.layer-id.input']").setValue("new-roads");
    await wrapper.find("[data-wd-key='add-layer']").trigger("click");
    expect(wrapper.emitted("close")).toBeTruthy();
    const added = ctx.style.layers.at(-1) as any;
    expect(added).toMatchObject({ id: "new-roads", type: "line", source: "roads", "source-layer": "road" });
    expect(ctx.style.selectedLayerIndex).toBe(ctx.style.layers.length - 1);
  });

  it("组合框支持自由输入 source 与 source-layer，且字段带文档按钮", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalAddLayer, ctx);
    const sourceInput = fieldBlock(wrapper, "add-layer.layer-source-block").find("input[role='combobox']");
    await sourceInput.setValue("custom-source");
    await nextTick();
    const sourceLayerInput = fieldBlock(wrapper, "layer-source-layer").find("input[role='combobox']");
    await sourceLayerInput.setValue("custom-layer");
    await wrapper.find("[data-wd-key='add-layer.layer-id.input']").setValue("custom-layer-id");
    await wrapper.find("[data-wd-key='add-layer']").trigger("click");
    expect(ctx.style.layers.at(-1)).toMatchObject({
      id: "custom-layer-id",
      type: "fill",
      source: "custom-source",
      "source-layer": "custom-layer",
    });
    expect(fieldBlock(mountWithCordis(ModalAddLayer, ctx), "add-layer.layer-id").find(".mut-field__doc-btn").exists()).toBe(true);
  });

  it("background 类型不需要 source", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalAddLayer, ctx);
    await wrapper.find("[data-wd-key='add-layer.layer-type.select']").setValue("background");
    expect(wrapper.find("[data-wd-key='add-layer.layer-source-block']").exists()).toBe(false);
    await wrapper.find("[data-wd-key='add-layer.layer-id.input']").setValue("bg2");
    await wrapper.find("[data-wd-key='add-layer']").trigger("click");
    expect(ctx.style.layers.at(-1)).toMatchObject({ id: "bg2", type: "background" });
  });

  it("heatmap 使用 vector 源时显示 source-layer 并写入图层，使用 GeoJSON 源时可留空", async () => {
    const ctx = createTestContext();
    ctx.style.addSource("roads", { type: "vector", url: "https://x/t.json" } as any);
    ctx.style.setSourceCatalog({
      places: { ...(ctx.style.sourceCatalog.places as any), layers: [], fields: {} },
      roads: { ...(ctx.style.sourceCatalog.roads as any), layers: ["road", "water"], fields: {} },
    });
    const wrapper = mountWithCordis(ModalAddLayer, ctx);
    await wrapper.find("[data-wd-key='add-layer.layer-type.select']").setValue("heatmap");
    await nextTick();

    const sourceLayerBlock = fieldBlock(wrapper, "layer-source-layer");
    expect(sourceLayerBlock.exists()).toBe(true);
    // 默认选中的是 GeoJSON 源 places，没有 vector_layers，source-layer 可留空
    expect((sourceLayerBlock.find("input[role='combobox']").element as HTMLInputElement).value).toBe("");
    await wrapper.find("[data-wd-key='add-layer.layer-id.input']").setValue("heat-geojson");
    await wrapper.find("[data-wd-key='add-layer']").trigger("click");
    expect(ctx.style.layers.at(-1)).toMatchObject({ id: "heat-geojson", type: "heatmap", source: "places" });
    expect(ctx.style.layers.at(-1)).not.toHaveProperty("source-layer");

    // 切换到 vector 源后自动填入首个 vector layer，并随图层一起提交
    const wrapper2 = mountWithCordis(ModalAddLayer, ctx);
    await wrapper2.find("[data-wd-key='add-layer.layer-type.select']").setValue("heatmap");
    await nextTick();
    const sourceInput = fieldBlock(wrapper2, "add-layer.layer-source-block").find("input[role='combobox']");
    await sourceInput.trigger("focus");
    await sourceInput.setValue("roads");
    await fieldBlock(wrapper2, "add-layer.layer-source-block").find(".maputnik-autocomplete-menu-item").trigger("click");
    await nextTick();
    const sourceLayerInput = fieldBlock(wrapper2, "layer-source-layer").find("input[role='combobox']");
    expect((sourceLayerInput.element as HTMLInputElement).value).toBe("road");
    await sourceLayerInput.setValue("");
    await sourceLayerInput.trigger("focus");
    expect(optionsOf(wrapper2, "layer-source-layer")).toEqual(["road", "water"]);
    await sourceLayerInput.setValue("water");
    await wrapper2.find("[data-wd-key='add-layer.layer-id.input']").setValue("heat-vector");
    await wrapper2.find("[data-wd-key='add-layer']").trigger("click");
    expect(ctx.style.layers.at(-1)).toMatchObject({
      id: "heat-vector",
      type: "heatmap",
      source: "roads",
      "source-layer": "water",
    });
  });

  it("raster / hillshade / color-relief 仍要求选择 source，但不显示 source-layer", async () => {
    const ctx = createTestContext();
    ctx.style.addSource("raster-src", { type: "raster", tiles: ["https://x/{z}/{x}/{y}.png"] } as any);
    ctx.style.addSource("dem-src", { type: "raster-dem", tiles: ["https://x/{z}/{x}/{y}.png"] } as any);
    ctx.style.addSource("geo-src", { type: "geojson", data: { type: "FeatureCollection", features: [] } } as any);
    const wrapper = mountWithCordis(ModalAddLayer, ctx);
    const typeSelect = wrapper.find("[data-wd-key='add-layer.layer-type.select']");

    await typeSelect.setValue("raster");
    await nextTick();
    const sourceBlock = fieldBlock(wrapper, "add-layer.layer-source-block");
    expect(sourceBlock.exists()).toBe(true);
    await sourceBlock.find("input[role='combobox']").trigger("focus");
    expect(optionsOf(wrapper, "add-layer.layer-source-block")).toEqual(["raster-src"]);
    expect(wrapper.find("[data-wd-key='layer-source-layer']").exists()).toBe(false);

    for (const [type, expectedSources] of [
      ["hillshade", ["dem-src"]],
      ["color-relief", ["dem-src"]],
    ] as const) {
      await typeSelect.setValue(type);
      await nextTick();
      const block = fieldBlock(wrapper, "add-layer.layer-source-block");
      expect(block.exists()).toBe(true);
      const input = block.find("input[role='combobox']");
      await input.trigger("focus");
      await input.setValue("");
      expect(optionsOf(wrapper, "add-layer.layer-source-block")).toEqual(expectedSources);
      expect(wrapper.find("[data-wd-key='layer-source-layer']").exists()).toBe(false);
    }
  });

  it("弹窗内组合框按 Esc 先关闭候选菜单，不关闭弹窗；再按一次才关闭弹窗", async () => {
    const ctx = createTestContext();
    ctx.style.addSource("roads", { type: "vector", url: "https://x/t.json" } as any);
    const wrapper = mount(ModalAddLayer, {
      attachTo: document.body,
      global: cordisGlobal(ctx),
    });
    let windowKeyups = 0;
    const onWindowKeyup = (event: KeyboardEvent) => {
      if (event.key === "Escape") windowKeyups += 1;
    };
    window.addEventListener("keyup", onWindowKeyup);
    try {
      const input = wrapper.find("[data-wd-key='add-layer.layer-source-block'] input[role='combobox']");
      await input.trigger("focus");
      expect(wrapper.findAll(".maputnik-autocomplete-menu-item").length).toBeGreaterThan(0);

      const firstEscape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      input.element.dispatchEvent(firstEscape);
      input.element.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true, cancelable: true }));
      await nextTick();
      expect(firstEscape.defaultPrevented).toBe(true);
      expect(wrapper.findAll(".maputnik-autocomplete-menu-item")).toHaveLength(0);
      expect(windowKeyups).toBe(0);
      expect(wrapper.emitted("close")).toBeUndefined();

      const secondEscape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      input.element.dispatchEvent(secondEscape);
      input.element.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true, cancelable: true }));
      await nextTick();
      expect(windowKeyups).toBe(1);
      expect(wrapper.emitted("close")).toHaveLength(1);
    } finally {
      window.removeEventListener("keyup", onWindowKeyup);
      wrapper.unmount();
    }
  });

  it("缺少兼容 source 时拒绝创建非 background 图层", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalAddLayer, ctx);
    await wrapper.find("[data-wd-key='add-layer.layer-type.select']").setValue("raster");
    await nextTick();
    await wrapper.find("[data-wd-key='add-layer.layer-id.input']").setValue("raster-layer");
    await wrapper.find("[data-wd-key='add-layer']").trigger("click");
    expect(wrapper.find(".maputnik-modal-error").text()).toContain("此图层类型没有可用的数据源");
    expect((ctx.style.layers as any[]).some(l => l.id === "raster-layer")).toBe(false);
  });

  it("类型下拉只包含 style-spec 支持的类型，不提供 sky", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalAddLayer, ctx);
    const options = wrapper.find("[data-wd-key='add-layer.layer-type.select']").findAll("option");
    const types = options.map(o => o.attributes("value"));
    expect(types).toEqual(getLayerTypes());
    expect(types).not.toContain("sky");
    // 保持 React FieldType 的 startCase 键格式并查中文词典：fill-extrusion -> Fill Extrusion -> 三维填充
    expect(options.find(o => o.attributes("value") === "fill-extrusion")?.text()).toBe("三维填充");
    expect(options.find(o => o.attributes("value") === "symbol")?.text()).toBe("符号");
  });
});

describe("ModalGlobalState", () => {
  it("增删改全局状态变量并解析 JSON 值", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalGlobalState, ctx);
    expect(wrapper.find(".mut-empty").text()).toContain("未定义全局状态变量");
    // 空状态附带 React Doc 等价的 style-spec $root.state 说明、SDK 支持表
    const inlineDoc = wrapper.find(".mut-doc-inline .mut-spec-doc");
    expect(inlineDoc.exists()).toBe(true);
    expect(inlineDoc.find(".mut-spec-doc__doc").text()).toContain("表达式默认值的对象");
    expect(inlineDoc.find(".mut-spec-doc__doc a").attributes("href")).toBe("expressions/#global-state");
    expect(inlineDoc.find(".mut-spec-doc__sdk-support__table tbody tr").text()).toContain("基础功能");
    await wrapper.find("[data-wd-key='global-state-add-variable']").trigger("click");
    const rows = wrapper.findAll("[data-wd-key^='global-state-row:']");
    expect(rows).toHaveLength(1);
    await wrapper.find("[data-wd-key='global-state-variable-key:0']").setValue("primary");
    await wrapper.find("[data-wd-key='global-state-variable-value:0']").setValue("\"#ff0000\"");
    expect(getGlobalStateVariables(ctx.style.style)).toEqual([{ key: "primary", value: "#ff0000" }]);

    await wrapper.find("[data-wd-key='global-state-add-variable']").trigger("click");
    const rows2 = wrapper.findAll("[data-wd-key^='global-state-row:']");
    expect(rows2).toHaveLength(2);
    expect(rows2[0].find("[data-wd-key='global-state-remove-variable']").attributes("aria-label")).toBe("移除变量 1");
    expect(rows2[1].find("[data-wd-key='global-state-remove-variable']").attributes("aria-label")).toBe("移除变量 2");
    await rows2[1].find("[data-wd-key='global-state-variable-value:1']").setValue("3");
    expect(getGlobalStateVariables(ctx.style.style)).toEqual([
      { key: "primary", value: "#ff0000" },
      { key: "key1", value: 3 },
    ]);
    await rows2[0].find("[data-wd-key='global-state-remove-variable']").trigger("click");
    expect(getGlobalStateVariables(ctx.style.style)).toEqual([{ key: "key1", value: 3 }]);
  });

  it("全局状态变量拒绝空 key 与重复 key，避免静默丢失变量，并保留字符串类型展示", async () => {
    const ctx = createTestContext();
    ctx.style.setGlobalStateVariables([
      { key: "numeric", value: "123" },
      { key: "flag", value: true },
    ]);
    const wrapper = mountWithCordis(ModalGlobalState, ctx);
    const value0 = wrapper.find("[data-wd-key='global-state-variable-value:0']");
    expect((value0.element as HTMLInputElement).value).toBe('"123"');
    expect((wrapper.find("[data-wd-key='global-state-variable-value:1']").element as HTMLInputElement).value).toBe("true");

    // 重复 key：拒绝提交、恢复原值并显示错误提示，两个变量均保留
    const key1 = wrapper.find("[data-wd-key='global-state-variable-key:1']");
    await key1.setValue("numeric");
    expect(getGlobalStateVariables(ctx.style.style)).toEqual([
      { key: "numeric", value: "123" },
      { key: "flag", value: true },
    ]);
    expect((key1.element as HTMLInputElement).value).toBe("flag");
    expect(wrapper.find("[data-wd-key='global-state-error']").text()).toContain("已存在相同 key");

    // 空 key：拒绝提交并恢复原值
    await key1.setValue("   ");
    expect(getGlobalStateVariables(ctx.style.style)).toEqual([
      { key: "numeric", value: "123" },
      { key: "flag", value: true },
    ]);
    expect((key1.element as HTMLInputElement).value).toBe("flag");
    expect(wrapper.find("[data-wd-key='global-state-error']").text()).toContain("不能为空");

    // 合法重命名：清除错误并真正更新
    await key1.setValue("enabled");
    expect(wrapper.find("[data-wd-key='global-state-error']").exists()).toBe(false);
    expect(getGlobalStateVariables(ctx.style.style)).toEqual([
      { key: "numeric", value: "123" },
      { key: "enabled", value: true },
    ]);

    // __proto__ 是合法的变量名，提交后行仍保留且不会丢失
    await key1.setValue("__proto__");
    expect(getGlobalStateVariables(ctx.style.style)).toEqual([
      { key: "numeric", value: "123" },
      { key: "__proto__", value: true },
    ]);
    expect(wrapper.findAll("[data-wd-key^='global-state-row:']")).toHaveLength(2);
    expect((key1.element as HTMLInputElement).value).toBe("__proto__");
    wrapper.unmount();
  });

  it("根 state 畸形时显示警告且不展开伪变量，添加变量后重建干净 state", async () => {
    for (const bad of ["bad", ["bad", "evil"], 123, null] as const) {
      const ctx = createTestContext({ ...testStyle(), state: bad } as any);
      const wrapper = mountWithCordis(ModalGlobalState, ctx);
      const warning = wrapper.find("[data-wd-key='modal:global-state.invalid-root']");
      expect(warning.exists()).toBe(true);
      expect(warning.text()).toContain("state 结构无效（需要对象）");
      expect(wrapper.findAll("[data-wd-key^='global-state-row:']")).toHaveLength(0);
      expect(wrapper.find(".mut-empty").text()).toContain("未定义全局状态变量");
      await wrapper.find("[data-wd-key='global-state-add-variable']").trigger("click");
      expect((ctx.style.style as any).state).toEqual({ key1: { default: "value" } });
      expect(wrapper.find("[data-wd-key='modal:global-state.invalid-root']").exists()).toBe(false);
      expect(wrapper.findAll("[data-wd-key^='global-state-row:']")).toHaveLength(1);
      wrapper.unmount();
    }

    const okCtx = createTestContext({ ...testStyle(), state: undefined } as any);
    const okWrapper = mountWithCordis(ModalGlobalState, okCtx);
    expect(okWrapper.find("[data-wd-key='modal:global-state.invalid-root']").exists()).toBe(false);
  });

  it("全局状态条目畸形时跳过无效条目并提示，编辑或添加后移除", async () => {
    const ctx = createTestContext({
      ...testStyle(),
      state: { good: { default: 1 }, badString: "bad", badNull: null },
    } as any);
    const wrapper = mountWithCordis(ModalGlobalState, ctx);
    expect(wrapper.findAll("[data-wd-key^='global-state-row:']")).toHaveLength(1);
    expect((wrapper.find("[data-wd-key='global-state-variable-key:0']").element as HTMLInputElement).value).toBe("good");
    const warning = wrapper.find("[data-wd-key='modal:global-state.invalid-entries']");
    expect(warning.exists()).toBe(true);
    expect(warning.text()).toContain("badString, badNull");
    expect(warning.text()).toContain("移除无效条目");
    await wrapper.find("[data-wd-key='global-state-variable-value:0']").setValue("2");
    expect((ctx.style.style as any).state).toEqual({ good: { default: 2 } });
    expect(wrapper.find("[data-wd-key='modal:global-state.invalid-entries']").exists()).toBe(false);
    await wrapper.find("[data-wd-key='global-state-add-variable']").trigger("click");
    expect((ctx.style.style as any).state).toEqual({ good: { default: 2 }, key1: { default: "value" } });
    wrapper.unmount();

    const onlyBadCtx = createTestContext({ ...testStyle(), state: { a: "bad" } } as any);
    const onlyBad = mountWithCordis(ModalGlobalState, onlyBadCtx);
    expect(onlyBad.findAll("[data-wd-key^='global-state-row:']")).toHaveLength(0);
    expect(onlyBad.find("[data-wd-key='modal:global-state.invalid-entries']").text()).toContain("a");
    await onlyBad.find("[data-wd-key='global-state-add-variable']").trigger("click");
    expect((onlyBadCtx.style.style as any).state).toEqual({ key1: { default: "value" } });
    onlyBad.unmount();
  });
});

describe("ModalGlobalState / ModalSources 大数据场景", () => {
  it("全局状态变量较多时数量摘要与添加操作固定在弹窗底栏", async () => {
    const ctx = createTestContext();
    ctx.style.setGlobalStateVariables(Array.from({ length: 25 }, (_, index) => ({ key: `var-${index}`, value: index })));
    const wrapper = mountWithCordis(ModalGlobalState, ctx);
    expect(wrapper.findAll("[data-wd-key^='global-state-row:']")).toHaveLength(25);
    expect(wrapper.find("[data-wd-key='global-state-count']").text()).toBe("25 个变量");
    expect(wrapper.find(".mut-modal__body [data-wd-key='global-state-add-variable']").exists()).toBe(false);
    const footerButton = wrapper.find(".mut-modal__footer [data-wd-key='global-state-add-variable']");
    expect(footerButton.exists()).toBe(true);
    await footerButton.trigger("click");
    expect(wrapper.findAll("[data-wd-key^='global-state-row:']")).toHaveLength(26);
    expect(wrapper.find("[data-wd-key='global-state-count']").text()).toBe("26 个变量");
  });

  it("数据源较多时显示筛选器与数量徽标，支持无匹配空态与清除", async () => {
    const ctx = createTestContext(createEmptyStyle());
    for (let index = 0; index < 12; index++) {
      ctx.style.addSource(`src-${index}`, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      } as any);
    }
    const wrapper = mountWithCordis(ModalSources, ctx, {
      stubs: { JsonCodeEditor: { template: "<div class='json-editor-stub' />" } },
    });
    const filter = wrapper.find("[data-wd-key='modal:sources.filter']");
    expect(filter.exists()).toBe(true);
    expect(wrapper.find(".mut-modal-section__count").text()).toBe("12");

    await filter.setValue("src-1");
    expect(wrapper.findAll("[data-wd-key^='source-item:']")).toHaveLength(3);
    expect(wrapper.find(".mut-modal-section__count").text()).toBe("3 / 12");
    expect(wrapper.find("[data-wd-key='source-item:src-1']").exists()).toBe(true);
    expect(wrapper.findAll(".mut-source-card__id mark").map(node => node.text())).toEqual(["src-1", "src-1", "src-1"]);

    await filter.setValue("no-such-source");
    expect(wrapper.findAll("[data-wd-key^='source-item:']")).toHaveLength(0);
    expect(wrapper.find(".mut-source-filter-empty").text()).toContain("没有匹配的数据源");
    await wrapper.find("[data-wd-key='modal:sources.filter-reset']").trigger("click");
    expect((filter.element as HTMLInputElement).value).toBe("");
    expect(wrapper.findAll("[data-wd-key^='source-item:']")).toHaveLength(12);
    expect(wrapper.find(".mut-modal-section__count").text()).toBe("12");
  });
});

describe("ModalDebug / ModalShortcuts / ModalCodeEditor", () => {
  it("ModalDebug 切换选项、maxZoom 并生成 OSM 链接", async () => {
    const wrapper = mount(ModalDebug, {
      props: {
        debugOptions: { showTileBoundaries: true },
        view: { center: [23.129112, -12.345678], zoom: 11.6 },
      },
    });
    expect(wrapper.find(".mut-modal__title").text()).toBe("MapLibre 设置");
    expect(wrapper.findAll(".mut-check-list label > span").map(node => node.text())).toEqual([
      "显示瓦片边界",
      "显示碰撞框",
      "显示过度绘制检查",
    ]);
    expect(wrapper.find("[data-wd-key='modal:debug.showTileBoundaries']").element).toHaveProperty("checked", true);
    expect(wrapper.find("[data-wd-key='modal:debug.osm']").attributes("href"))
      .toBe("https://www.openstreetmap.org/#map=13/-12.34568/23.12911");
    expect(wrapper.find(".mut-debug-osm").text()).toContain("在 OSM 中打开。");
    expect(wrapper.find(".mut-debug-osm").text()).toContain("在 openstreetmap.org 上打开当前视图");
    expect(wrapper.find(".mut-debug-osm").text()).not.toContain("打开.");
    await wrapper.find("[data-wd-key='modal:debug.showCollisionBoxes']").setValue(true);
    expect(wrapper.emitted("update:debug")!.at(-1)).toEqual([{ showCollisionBoxes: true }]);
    vi.useFakeTimers();
    try {
      await wrapper.find("[data-wd-key='modal:debug.max-zoom']").setValue("17");
      expect(wrapper.emitted("update:debug")!.length).toBe(1);
      vi.advanceTimersByTime(500);
      expect(wrapper.emitted("update:debug")!.at(-1)).toEqual([{ maxZoom: 17 }]);
      await wrapper.setProps({ debugOptions: { maxZoom: 17 } });
      await wrapper.find("[data-wd-key='modal:debug.max-zoom']").setValue("");
      vi.advanceTimersByTime(500);
      expect(wrapper.emitted("update:debug")!.at(-1)).toEqual([{ maxZoom: undefined }]);

      // 在 500ms 防抖窗口内关闭弹窗：立即提交待生效的 maxZoom，不丢失修改
      const onUpdate = vi.fn();
      const quick = mount(ModalDebug, { props: { debugOptions: {}, "onUpdate:debug": onUpdate } as any });
      await quick.find("[data-wd-key='modal:debug.max-zoom']").setValue("18");
      expect(onUpdate).not.toHaveBeenCalled();
      quick.unmount();
      expect(onUpdate).toHaveBeenCalledWith({ maxZoom: 18 });
      vi.advanceTimersByTime(600);
      expect(onUpdate).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("ModalDebug 在 Mapbox GL 渲染器下显示与 MapLibre 相同的调试开关", async () => {
    const wrapper = mount(ModalDebug, {
      props: {
        debugOptions: { showTileBoundaries: true },
        renderer: "mapboxgl@1.13",
        view: { center: [113.3, 23.1], zoom: 12 },
      },
    });
    expect(wrapper.find(".mut-modal__title").text()).toBe("Mapbox 设置");
    expect(wrapper.find("[data-wd-key='modal:debug.showTileBoundaries']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='modal:debug.max-zoom']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='modal:debug.debugToolbox']").exists()).toBe(false);
  });

  it("ModalDebug 在 OpenLayers 渲染器下只显示 debugToolbox 选项", async () => {
    const wrapper = mount(ModalDebug, {
      props: {
        debugOptions: { debugToolbox: false },
        renderer: "ol",
        view: { center: [113.3, 23.1], zoom: 12 },
      },
    });
    expect(wrapper.find(".mut-modal__title").text()).toBe("OpenLayers 设置");
    expect(wrapper.find("[data-wd-key='modal:debug.showTileBoundaries']").exists()).toBe(false);
    expect(wrapper.find("[data-wd-key='modal:debug.max-zoom']").exists()).toBe(false);
    const checkbox = wrapper.find("[data-wd-key='modal:debug.debugToolbox']");
    expect(checkbox.exists()).toBe(true);
    expect(wrapper.find(".mut-check-list label > span").text()).toBe("调试工具箱");
    await checkbox.setValue(true);
    expect(wrapper.emitted("update:debug")!.at(-1)).toEqual([{ debugToolbox: true }]);
  });

  it("ModalShortcuts 列出全部应用与地图快捷键", () => {
    const wrapper = mount(ModalShortcuts);
    expect(wrapper.findAll(".mut-shortcuts__row")).toHaveLength(9);
    expect(wrapper.findAll(".mut-shortcuts__list li")).toHaveLength(12);
    expect(wrapper.text()).toContain("全局状态弹窗");
    expect(wrapper.text()).toContain("切换检查");
    expect(wrapper.text()).toContain("将旋转角度增加15度。");
    expect(wrapper.text()).toContain("将俯仰角增加10度。");
    expect(wrapper.find("[data-wd-key='shortcuts-ol-note']").exists()).toBe(false);
    const keys = new Set(wrapper.findAll(".mut-shortcuts__list kbd").map(node => node.text()));
    expect(keys).toEqual(new Set(["Shift", "+", "-", "↑", "↓", "←", "→"]));
    expect(wrapper.find(".mut-shortcuts__list").text()).not.toMatch(/\b(Up|Down|Left|Right)\b/);
  });

  it("ModalShortcuts 在 OpenLayers 渲染器下隐藏不可用的俯仰快捷键并给出说明", () => {
    const wrapper = mount(ModalShortcuts, { props: { renderer: "ol" } });
    expect(wrapper.findAll(".mut-shortcuts__list li")).toHaveLength(10);
    expect(wrapper.text()).not.toContain("将俯仰角增加10度。");
    expect(wrapper.text()).not.toContain("将俯仰角减少10度。");
    expect(wrapper.find("[data-wd-key='shortcuts-ol-note']").text()).toContain("二维渲染器");
    expect(wrapper.text()).toContain("将旋转角度增加15度。");
    const keys = new Set(wrapper.findAll(".mut-shortcuts__list kbd").map(node => node.text()));
    expect(keys).toEqual(new Set(["Shift", "+", "-", "↑", "↓", "←", "→"]));
  });

  it("ModalCodeEditor 使用 style 语义校验模式", () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalCodeEditor, ctx, {
      stubs: {
        JsonCodeEditor: {
          name: "JsonCodeEditor",
          props: ["modelValue", "lintType"],
          template: "<div class='code-stub' :data-lint-type='lintType' />",
        },
      },
    });
    expect(wrapper.find(".code-stub").attributes("data-lint-type")).toBe("style");
  });

  it("ModalCodeEditor 应用合法 JSON 样式，非法结构显示错误", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(ModalCodeEditor, ctx, {
      stubs: { JsonCodeEditor: { name: "JsonCodeEditor", props: ["modelValue", "lintType"], template: "<div class='code-stub' />" } },
    });
    const editor = wrapper.findComponent({ name: "JsonCodeEditor" });
    expect(editor.props("lintType")).toBe("style");
    editor.vm.$emit("update:modelValue", { ...ctx.style.style, name: "Code Edited" });
    await nextTick();
    expect(ctx.style.style.name).toBe("Code Edited");

    editor.vm.$emit("update:modelValue", { foo: "bar" });
    await nextTick();
    expect(wrapper.find(".mut-modal-error").text()).toContain("layers 数组或 sources 对象");
    expect(ctx.style.style.name).toBe("Code Edited");
    const beforeArraySources = ctx.style.style;
    editor.vm.$emit("update:modelValue", { version: 8, layers: [], sources: [] });
    await nextTick();
    expect(wrapper.find(".mut-modal-error").text()).toContain("layers 数组或 sources 对象");
    expect(ctx.style.style).toBe(beforeArraySources);
    expect(Array.isArray(ctx.style.style.sources)).toBe(false);
    editor.vm.$emit("update:modelValue", { version: 8, layers: [null], sources: {} });
    await nextTick();
    expect(wrapper.find(".mut-modal-error").text()).toContain("每个图层");
    expect(ctx.style.style).toBe(beforeArraySources);
    editor.vm.$emit("update:modelValue", { version: 8, layers: [{ id: "x", type: "background" }], sources: { bad: "oops" } });
    await nextTick();
    expect(wrapper.find(".mut-modal-error").text()).toContain("每个数据源");
    expect(ctx.style.style).toBe(beforeArraySources);
    editor.vm.$emit("update:modelValue", "bad");
    await nextTick();
    expect(wrapper.find(".mut-modal-error").text()).toContain("JSON 对象");
  });
});