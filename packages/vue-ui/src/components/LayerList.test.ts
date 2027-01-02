import { describe, expect, it } from "vitest";
import LayerList from "./LayerList.vue";
import { createTestContext, mountWithCordis } from "../test-utils";
import { createEmptyStyle, ensureStyleValidity } from "@maputnik/core";

describe("LayerList", () => {
  it("按渲染顺序反向展示图层（最上层在前），带图层数量徽标", () => {
    const wrapper = mountWithCordis(LayerList, createTestContext());
    const ids = wrapper.findAll(".mut-layer-item__id").map(node => node.text());
    expect(ids).toEqual(["pois", "buildings", "background"]);
    expect(wrapper.find(".mut-panel-header .mut-badge").text()).toBe("3");
    expect(wrapper.findAll(".mut-layer-item").map(row => row.attributes("data-layer-index"))).toEqual(["2", "1", "0"]);
  });

  it("点击图层项选中对应图层并高亮", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    expect(ctx.style.selectedLayerIndex).toBe(0);

    const rows = wrapper.findAll(".mut-layer-item");
    // 第二行是 buildings（索引 1）
    await rows[1].find(".mut-layer-item__main").trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(rows[1].classes()).toContain("is-selected");
    expect(rows[1].attributes("data-selected")).toBe("true");

    // 第一行是最顶层 pois（索引 2）
    await rows[0].find(".mut-layer-item__main").trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(2);
  });

  it("点击可见性按钮切换图层 layout.visibility", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    const backgroundRow = wrapper.find("[data-layer-index='0']");
    const visButton = backgroundRow.find(".mut-layer-item__vis");
    expect(visButton.find("[data-icon='eye']").exists()).toBe(true);

    await visButton.trigger("click");
    expect((ctx.style.layers[0] as any).layout.visibility).toBe("none");
    expect(visButton.find("[data-icon='eye-off']").exists()).toBe(true);
    expect(visButton.classes()).toContain("is-hidden");

    await visButton.trigger("click");
    expect((ctx.style.layers[0] as any).layout.visibility).toBe("visible");
    expect(visButton.find("[data-icon='eye']").exists()).toBe(true);
  });

  it("通过类型下拉添加图层并自动选中新图层", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    const select = wrapper.find("[data-wd-key='layer-type-select']");
    expect((select.element as HTMLSelectElement).value).toBe("fill");
    expect(select.findAll("option").find(option => option.attributes("value") === "fill")?.text()).toBe("填充");
    expect(select.findAll("option").find(option => option.attributes("value") === "fill-extrusion")?.text()).toBe("三维填充");

    await wrapper.find("[data-wd-key='layer-add']").trigger("click");
    expect(ctx.style.layers).toHaveLength(4);
    expect(ctx.style.layers[3].id).toBe("new-fill");
    expect(ctx.style.selectedLayerIndex).toBe(3);
    expect(wrapper.findAll(".mut-layer-item__id")[0].text()).toBe("new-fill");

    await select.setValue("circle");
    await wrapper.find("[data-wd-key='layer-add']").trigger("click");
    expect(ctx.style.layers).toHaveLength(5);
    expect(ctx.style.layers[4].id).toBe("new-circle");
    expect(ctx.style.layers[4].type).toBe("circle");
    // 自动从可用 source 中选择，并取首个 vector_layers 作为 source-layer（geojson 没有图层）
    expect((ctx.style.layers[4] as any).source).toBe("places");
  });

  it("图层 id 与类型同名时隐藏重复类型徽标，其他图层保留类型提示", () => {
    const wrapper = mountWithCordis(LayerList, createTestContext());
    expect(wrapper.find("[data-layer-index='0'] .mut-layer-item__type").exists()).toBe(false);
    const buildings = wrapper.find("[data-layer-index='1'] .mut-layer-item__type");
    expect(buildings.exists()).toBe(true);
    expect(buildings.text()).toBe("填充");
    expect(buildings.attributes("title")).toBe("填充");
  });

  it("图层存在校验错误时显示错误数量徽标", async () => {
    const ctx = createTestContext();
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "not-a-color");
    const wrapper = mountWithCordis(LayerList, ctx);
    const badRow = wrapper.find("[data-layer-index='1']");
    const badge = badRow.find(".mut-layer-item__errors");
    expect(badge.exists()).toBe(true);
    expect(badge.text()).toMatch(/^! \d+$/);
    expect(badge.attributes("title")).toMatch(/^\d+ 个校验错误$/);
    expect(badge.attributes("aria-label")).toBe(badge.attributes("title"));
    expect(wrapper.find("[data-layer-index='0'] .mut-layer-item__errors").exists()).toBe(false);
  });

  it("畸形图层条目（null/缺 id/缺 type/非字符串 id）可安全展示、筛选并删除", async () => {
    const ctx = createTestContext(ensureStyleValidity({
      version: 8,
      id: "malformed-list",
      sources: {},
      layers: [
        null,
        { type: "background" },
        { id: 42, type: "background" },
        { id: "good", type: "background" },
      ],
    } as any));
    const wrapper = mountWithCordis(LayerList, ctx);
    // 缺失/非字符串 id 行不参与前缀分组，直接可见
    expect(wrapper.find(".mut-layer-group__toggle").exists()).toBe(false);
    expect(wrapper.findAll(".mut-layer-item__id").map(node => node.text())).toEqual([
      "good",
      "42",
      "未命名图层",
      "无效图层",
    ]);
    expect(wrapper.find("[data-wd-key='layer-list-item:good']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='layer-list-item:unnamed-2']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='layer-list-item:unnamed-0']").exists()).toBe(true);
    expect(wrapper.find("[data-layer-index='0']").text()).toContain("未知类型");
    const invalidRow = wrapper.find("[data-layer-index='0']");
    expect(invalidRow.find(".mut-layer-item__vis").attributes("disabled")).toBeDefined();
    expect(invalidRow.find("[data-wd-key='layer-list-item:unnamed-0:copy']").attributes("disabled")).toBeDefined();
    expect(invalidRow.find(".mut-layer-item__errors").exists()).toBe(true);
    const missingIdRow = wrapper.find("[data-layer-index='1']");
    expect(missingIdRow.find(".mut-layer-item__errors").exists()).toBe(true);

    // 筛选支持中文回退标签
    const filter = wrapper.find("[data-wd-key='layer-list-filter']");
    await filter.setValue("无效图层");
    expect(wrapper.findAll(".mut-layer-item__id").map(node => node.text())).toEqual(["无效图层"]);
    await filter.setValue("");

    await invalidRow.find("[data-wd-key='layer-list-item:unnamed-0:delete']").trigger("click");
    expect(ctx.style.layers).toHaveLength(3);
    expect(ctx.style.layers.every(layer => layer && typeof layer === "object")).toBe(true);
  });

  it("空样式时显示空状态提示", () => {
    const ctx = createTestContext(createEmptyStyle());
    const wrapper = mountWithCordis(LayerList, ctx);
    expect(wrapper.find(".mut-layer-list__items").exists()).toBe(false);
    expect(wrapper.find(".mut-empty").text()).toContain("还没有图层");
    expect(wrapper.find(".mut-empty [data-icon='layers']").exists()).toBe(true);
    expect(wrapper.find(".mut-panel-header .mut-badge").text()).toBe("0");
    expect(wrapper.find("[data-wd-key='layer-list.invalid-root']").exists()).toBe(false);
  });

  it("根级 layers 畸形时显示无效结构警告与空列表，添加图层后重建列表", async () => {
    const ctx = createTestContext(ensureStyleValidity({
      version: 8,
      id: "bad-layers",
      sources: {},
      layers: null,
    } as any));
    const wrapper = mountWithCordis(LayerList, ctx);
    const warning = wrapper.find("[data-wd-key='layer-list.invalid-root']");
    expect(warning.exists()).toBe(true);
    expect(warning.attributes("role")).toBe("alert");
    expect(warning.text()).toContain("当前样式的图层结构无效（需要数组）");
    expect(wrapper.find(".mut-empty").text()).toContain("还没有图层");
    expect(wrapper.find(".mut-panel-header .mut-badge").text()).toBe("0");

    await wrapper.find("[data-wd-key='layer-add']").trigger("click");
    expect(ctx.style.style.layers).toHaveLength(1);
    expect(ctx.style.style.layers[0]).toMatchObject({ id: "new-fill", type: "fill" });
    expect(wrapper.find("[data-wd-key='layer-list.invalid-root']").exists()).toBe(false);
    expect(wrapper.findAll(".mut-layer-item__id").map(node => node.text())).toEqual(["new-fill"]);
  });

  it("图层行与操作按钮带 React 对齐的 data-wd-key，复制与删除生效", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    const rowKey = "layer-list-item:buildings";
    expect(wrapper.find(`[data-wd-key='${rowKey}']`).exists()).toBe(true);
    expect(wrapper.find(`[data-wd-key='${rowKey}:name']`).exists()).toBe(true);
    expect(wrapper.find(`[data-wd-key='${rowKey}:toggle-visibility']`).exists()).toBe(true);

    await wrapper.find(`[data-wd-key='${rowKey}:copy']`).trigger("click");
    expect(ctx.style.layers.map(layer => layer.id)).toContain("buildings-copy");
    expect(ctx.style.layers).toHaveLength(4);

    await wrapper.find("[data-wd-key='layer-list-item:buildings-copy:delete']").trigger("click");
    expect(ctx.style.layers).toHaveLength(3);
  });

  it("拖拽图层项调整渲染顺序", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    const rows = wrapper.findAll(".mut-layer-item");
    // 第一行是顶层 pois(2)，第三行是底层 background(0)
    await rows[0].trigger("dragstart");
    await rows[2].trigger("dragover");
    await rows[2].trigger("drop");
    expect(ctx.style.layers.map(layer => layer.id)).toEqual(["pois", "background", "buildings"]);
  });

  it("按图层 ID 前缀分组并支持折叠/展开", async () => {
    const ctx = createTestContext();
    ctx.style.addLayer("fill", { id: "road-bg", source: "places" });
    ctx.style.addLayer("line", { id: "road-line", source: "places" });
    const wrapper = mountWithCordis(LayerList, ctx);
    const groupToggle = wrapper.find("[data-wd-key='layer-list-group:road-3']");
    expect(groupToggle.exists()).toBe(true);
    expect(groupToggle.text()).toContain("2");
    // 对应 React：分组默认折叠，但当前选中图层（road-line，索引 4）仍可见
    expect(groupToggle.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("[data-layer-index='4']").exists()).toBe(true);
    expect(wrapper.find("[data-layer-index='4']").isVisible()).toBe(true);
    expect(wrapper.find("[data-layer-index='3']").exists()).toBe(false);

    await groupToggle.trigger("click");
    expect(groupToggle.attributes("aria-expanded")).toBe("true");
    expect(wrapper.find("[data-layer-index='3']").exists()).toBe(true);

    await wrapper.find("[data-wd-key='skip-target-layer-list']").trigger("click");
    expect(wrapper.find("[data-wd-key='layer-list-group:road-3']").attributes("aria-expanded")).toBe("false");
  });


  it("删除图层后保留分组的展开状态（含删除组内首层）", async () => {
    const ctx = createTestContext();
    ctx.style.addLayer("fill", { id: "road-bg", source: "places" });
    ctx.style.addLayer("line", { id: "road-line", source: "places" });
    const wrapper = mountWithCordis(LayerList, ctx);
    await wrapper.find("[data-wd-key='layer-list-group:road-3']").trigger("click");
    expect(wrapper.find("[data-wd-key='layer-list-group:road-3']").attributes("aria-expanded")).toBe("true");

    // 删除 road-bg（索引 3），剩下 road-line 单层；再补一层形成同前缀组仍保持展开
    ctx.style.removeLayer(3);
    ctx.style.addLayer("fill", { id: "road-bg2", source: "places" });
    await wrapper.vm.$nextTick();
    const group = wrapper.find("[data-wd-key='layer-list-group:road-3']");
    expect(group.exists()).toBe(true);
    expect(group.attributes("aria-expanded")).toBe("true");
  });

  it("展开分组后复制/插入图层仍保持展开（不因索引键变化折叠）", async () => {
    const ctx = createTestContext(createEmptyStyle());
    ctx.style.load({
      version: 8,
      id: "group-style",
      name: "Group Style",
      sources: { places: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
      layers: [
        { id: "water-fill", type: "fill", source: "places" },
        { id: "water-dot", type: "circle", source: "places" },
        { id: "road-low", type: "line", source: "places" },
      ],
    } as any);
    const wrapper = mountWithCordis(LayerList, ctx);
    const waterToggle = wrapper.find("[data-wd-key='layer-list-group:water-0']");
    expect(waterToggle.attributes("aria-expanded")).toBe("false");
    await waterToggle.trigger("click");
    expect(wrapper.find("[data-wd-key='layer-list-group:water-0']").attributes("aria-expanded")).toBe("true");

    // 复制组内图层：分组键按组内最底层原始索引计算，仍保持 water-0
    ctx.style.duplicateLayer(1);
    await wrapper.vm.$nextTick();
    const group = wrapper.find("[data-wd-key='layer-list-group:water-0']");
    expect(group.attributes("aria-expanded")).toBe("true");
    expect(wrapper.findAll(".mut-layer-item__id").map(n => n.text())).toEqual(
      expect.arrayContaining(["water-fill", "water-dot", "water-dot-copy"]),
    );
    expect(wrapper.find("[data-wd-key='layer-list-item:water-dot-copy:name']").exists()).toBe(true);
  });

  it("列表导航角色、分组 aria-controls、行 id 与整行点击选中与 React 对齐", async () => {
    const ctx = createTestContext();
    ctx.style.addLayer("fill", { id: "road-bg", source: "places" });
    ctx.style.addLayer("line", { id: "road-line", source: "places" });
    const wrapper = mountWithCordis(LayerList, ctx);

    const nav = wrapper.find("[role='navigation']");
    expect(nav.exists()).toBe(true);
    expect(nav.attributes("aria-label")).toBe("图层列表");

    const toggle = wrapper.find("[data-wd-key='layer-list-group:road-3']");
    expect(toggle.attributes("aria-controls")).toBe("layers-list-road-bg-0 layers-list-road-line-0");
    await toggle.trigger("click");
    expect(wrapper.find("#layers-list-road-bg-0").exists()).toBe(true);
    expect(wrapper.find("#layers-list-road-line-0").exists()).toBe(true);

    const buildingsRow = wrapper.find("[data-wd-key='layer-list-item:buildings']");
    expect(buildingsRow.find(".mut-layer-item__main").attributes("title")).toBe("buildings");
    await buildingsRow.trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(1);

    // 拖拽手柄等行内空白区域点击也走 li 的整行选中；显隐按钮冒泡同样选中
    await wrapper.find("[data-wd-key='layer-list-item:pois'] .mut-layer-item__drag").trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(2);
    await wrapper.find("[data-wd-key='layer-list-item:background:toggle-visibility']").trigger("click");
    expect(ctx.style.selectedLayerIndex).toBe(0);
    expect((ctx.style.layers[0] as any).layout.visibility).toBe("none");

    // 复制按钮阻止冒泡且仍复制目标行（duplicateLayer 自身会把选中设为副本索引）
    await wrapper.find("[data-wd-key='layer-list-item:pois:copy']").trigger("click");
    expect(ctx.style.layers.some(layer => layer.id === "pois-copy")).toBe(true);
    expect(ctx.style.selectedLayerIndex).toBe(2);
  });

  it("支持按 id/type/source-layer 筛选图层，自动展开分组并在清空后恢复折叠", async () => {
    const ctx = createTestContext(createEmptyStyle());
    ctx.style.load({
      version: 8,
      id: "filter-style",
      name: "Filter Style",
      sources: {
        places: {
          type: "vector",
          tiles: ["https://example.com/{z}/{x}/{y}.pbf"],
          layers: ["water-polygons", "transport-roads"],
        },
      },
      layers: [
        { id: "water-a", type: "fill", source: "places", "source-layer": "water-polygons" },
        { id: "water-b", type: "circle", source: "places", "source-layer": "water-polygons" },
        { id: "roads-line", type: "line", source: "places", "source-layer": "transport-roads" },
        { id: "background", type: "background" },
      ],
    } as any);
    const wrapper = mountWithCordis(LayerList, ctx);
    const filter = wrapper.find("[data-wd-key='layer-list-filter']");
    expect(filter.exists()).toBe(true);
    expect(wrapper.find(".mut-panel-header .mut-badge").text()).toBe("4");
    // 默认 water 分组折叠，只剩 roads-line 与 background 可见
    expect(wrapper.find("[data-wd-key='layer-list-group:water-0']").attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("[data-layer-index='2']").exists()).toBe(true);
    expect(wrapper.find("[data-layer-index='1']").exists()).toBe(false);

    // 按 id 筛选：分组自动展开、显示静态分组标题、禁用折叠全部与拖拽，并回到结果顶部
    const listEl = wrapper.find(".mut-layer-list__items").element as HTMLElement;
    listEl.scrollTop = 120;
    await filter.setValue("water");
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    expect(listEl.scrollTop).toBe(0);
    expect(wrapper.find("[data-wd-key='layer-list-filter-count']").text()).toBe("2 / 4");
    expect(wrapper.findAll(".mut-layer-item__id").map(node => node.text())).toEqual(["water-b", "water-a"]);
    expect(wrapper.findAll(".mut-layer-item__id mark").map(node => node.text())).toEqual(["water", "water"]);
    expect(wrapper.find(".mut-layer-group__toggle--static mark").text()).toBe("water");
    expect(wrapper.find(".mut-layer-group__toggle--static").text()).toContain("water");
    expect(wrapper.find(".mut-layer-group__toggle--static").text()).toContain("2");
    expect(wrapper.find("[data-wd-key='skip-target-layer-list']").attributes("disabled")).toBeDefined();
    expect(wrapper.find(".mut-layer-item").attributes("draggable")).toBe("false");

    // 在筛选框按 Enter 选中第一条筛选结果
    await filter.trigger("keydown", { key: "Enter" });
    expect(wrapper.find("[data-layer-index='1']").classes()).toContain("is-selected");

    // 按原始 type 筛选命中，徽标与 title 均展示中文类型名；中文类型名同样可筛选并高亮
    await filter.setValue("circle");
    expect(wrapper.findAll(".mut-layer-item__id").map(node => node.text())).toEqual(["water-b"]);
    expect(wrapper.find(".mut-layer-item__type").text()).toBe("圆");
    expect(wrapper.find(".mut-layer-item__type").attributes("title")).toBe("圆");
    expect(wrapper.find(".mut-layer-item__type mark").exists()).toBe(false);
    await filter.setValue("圆");
    expect(wrapper.findAll(".mut-layer-item__id").map(node => node.text())).toEqual(["water-b"]);
    expect(wrapper.find(".mut-layer-item__type mark").text()).toBe("圆");
    expect(wrapper.find("[data-wd-key='layer-list-filter-count']").text()).toBe("1 / 4");

    // 按 source-layer 筛选
    await filter.setValue("transport");
    expect(wrapper.findAll(".mut-layer-item__id").map(node => node.text())).toEqual(["roads-line"]);
    expect(wrapper.find("[data-wd-key='layer-list-filter-count']").text()).toBe("1 / 4");

    // 无匹配空态与清除
    await filter.setValue("no-such-layer");
    expect(wrapper.findAll(".mut-layer-item")).toHaveLength(0);
    expect(wrapper.find(".mut-layer-list__no-matches").text()).toContain("没有匹配的图层");
    await wrapper.find("[data-wd-key='layer-list-filter-reset']").trigger("click");
    expect((filter.element as HTMLInputElement).value).toBe("");
    expect(wrapper.find(".mut-panel-header .mut-badge").text()).toBe("4");
    expect(wrapper.find("[data-wd-key='layer-list-group:water-0']").attributes("aria-expanded")).toBe("false");

    // Escape 也可清除筛选
    await filter.setValue("roads");
    expect(wrapper.find("[data-wd-key='layer-list-filter-clear']").exists()).toBe(true);
    await filter.trigger("keydown", { key: "Escape" });
    expect((filter.element as HTMLInputElement).value).toBe("");
    expect(wrapper.find(".mut-panel-header .mut-badge").text()).toBe("4");
  });

  it("头部 Add Layer 按钮打开 ModalAddLayer 弹窗", async () => {
    const ctx = createTestContext();
    const wrapper = mountWithCordis(LayerList, ctx);
    await wrapper.find("[data-wd-key='layer-list:add-layer']").trigger("click");
    expect(wrapper.find("[data-wd-key='modal:add-layer']").exists()).toBe(true);
  });

  it("图层列表头部按钮保留完整可访问名称与可收起标签包装", () => {
    const wrapper = mountWithCordis(LayerList, createTestContext());
    const add = wrapper.find("[data-wd-key='layer-list:add-layer']");
    expect(add.attributes("aria-label")).toBe("添加图层");
    expect(add.attributes("title")).toBe("添加图层");
    expect(add.find(".mut-layer-list__btn-label").text()).toBe("添加图层");
    const collapse = wrapper.find("[data-wd-key='skip-target-layer-list']");
    expect(collapse.attributes("aria-label")).toBeTruthy();
    expect(collapse.find(".mut-layer-list__btn-label").exists()).toBe(true);
    wrapper.unmount();
  });
});