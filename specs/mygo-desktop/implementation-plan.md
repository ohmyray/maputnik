# MyGo × Maputnik 桌面版实现方案

状态：设计稿（待评审）
范围：整体架构、上游合并策略、本地化数据、代理引擎、三个新增管理页面、里程碑与验收

---

## 1. 目标

1. 用 [egoist/mygo](https://github.com/egoist/mygo) 把 Maputnik 封装成单二进制桌面应用，保留现有编辑器全部能力。
2. **可配置的代理/转发**：既能给编辑器内部的地图请求（style / tiles / sprite / glyphs）用，也能作为独立 HTTP 端点给外部工具用；支持路径前缀到远端服务或本地目录的映射。
3. **可持续合并上游**：`maplibre/maputnik` 升级时，rebase 成本可控且可自动校验，不产生"永久分叉"。
4. 新增三个管理页面，风格与 Maputnik 一致：数据源管理、雪碧图（sprite）调试、字体（glyphs）管理。
5. **数据全部本地化**：样式、数据源、代理规则、密钥、字体与图集缓存都落在本机用户数据目录，可导出/导入，默认不依赖云端。
6. 对标 Mapbox Studio 的信息架构：Styles / Tilesets（数据源）/ Fonts / Icons（Sprite）/ 设置。

非目标（本期不做）：协作、云端样式库、账号体系、瓦片服务端。

---

## 2. 现状事实（已核对，含位置）

| 事实 | 位置 |
| --- | --- |
| 无路由库，页面级视图 = `AppState.isOpen` 全屏 modal | `src/components/App.tsx:133-142`，注册点 `:959-1007` |
| 布局装配唯一入口 | `src/components/App.tsx:896-1018`（`render()` / `:1009`） |
| 状态是自研 `class App extends React.Component`，无 store 库 | `src/components/App.tsx:105-196` |
| 持久化直接 `window.localStorage`，无统一 storage 层 | `src/libs/store/stylestore.ts:8-11`（`maputnik:latest_style`、`maputnik:style:<id>`） |
| 桌面端 API 调用集中在 apistore，用 `window.location.port` 拼地址 | `src/libs/store/apistore.ts:17-24` |
| 桌面端后端仅 `/styles`（单文件）、`/styles/{id}`、`/ws`，且 styleId 被忽略（上游 TODO） | `desktop/maputnik.go:57-66`、`desktop/api.go:46-81` |
| 已存在唯一 `transformRequest` 接缝（仅处理相对路径） | `src/components/MapMaplibreGl.tsx:157-163` |
| sprite 数据层与预览绘制已具备 | `src/libs/sprites.ts:14-45`、`src/libs/metadata.ts:37-51`、`src/components/InputSprite.tsx:32-111` |
| glyphs 抓取与字体输入已具备 | `src/libs/metadata.ts:20-35`、`src/components/InputFont.tsx:14-60` |
| 数据源图库是构建期静态 JSON | `src/config/tilesets.json`、`src/components/modals/ModalSources.tsx:15-42` |
| 设计变量与可复用 class 在上游 SCSS | `src/styles/_vars.scss:1-27`、`_components.scss:99-207` |
| 构建 mode 差异只有 `base` | `vite.config.ts:26` |
| 桌面形态由 `MODE === "desktop"` 决定 store | `src/libs/store/style-store-factory.ts:11` |

mygo 关键约束（官方文档 `docs/frontend.md` / `configuration.md`）：

- 构建后页面 origin：`mygo://localhost`（macOS/Linux）、`http://mygo.localhost`（Windows），**与 `mygo dev` 的 Vite origin 不同，localStorage 不共享**。
- 配置文件 `mygo.config.ts`：`frontendDist`（内含 dist 目录）、`buildCommand`、`devUrl`、`devCommand`、`out`、`bindings`、`identifier`、`updates`。
- 自定义协议 `mygo.Protocol.Handle`，每 scheme 独立 origin；Windows 上有 1MB/4MB Range 与串行读取限制，**不适合瓦片与大图集**。
- 允许并建议使用回环 HTTP 服务（`127.0.0.1:0` + `http.Serve`）承载媒体/大文件。
- 官方建议：需要持久的数据放 Go 侧（`App.Path(mygo.PathUserData)`），不要放 localStorage。

---

## 3. 总体架构

```
┌────────────────────────── 单二进制 (Go) ──────────────────────────┐
│  mygo 主进程                                                      │
│   ├─ mygo.App / Window  ──加载──> mygo://localhost/ (内嵌 dist)    │
│   ├─ 回环 HTTP Server (127.0.0.1:<随机端口>, token 鉴权 = 数据面)   │
│   │    ├─ /api/*            配置、样式、数据源、字体、规则 CRUD     │
│   │    ├─ /proxy/<rule>/*   转发（远端 URL / 本地目录）             │
│   │    ├─ /assets/*         图集、字体、图片（支持 Range/缓存）      │
│   │    └─ /ws               样式文件外部变更通知                     │
│   ├─ 领域层：style store / proxy engine / sprite atlas / glyph index │
│   └─ 用户数据目录 (PathUserData)                                    │
└───────────────────────────────────────────────────────────────────┘
        ▲ 页面内 fetch（同源直连回环，token 放在 query/header）
        │
   React 前端（内嵌 dist）
    ├─ 上游 Maputnik（只读引用 + 4 处 seam）
    └─ src/ext/（本方所有新增代码：桥接层、管理页、样式）
```

### 决策 1：数据面统一走回环 HTTP，不用 mygo 自定义协议

- 理由：MapLibre 需要一个**可作为 URL** 的资源地址；自定义协议在 Windows 上有 Range 上限与串行限制；回环 HTTP 还能被外部工具（QGIS、curl、浏览器）直接使用，正好满足"代理目录可对外"。
- **P0 已证实这是必需的**：前端 origin 上未命中的路径会回落 `index.html`（`/api/health` 返回 200 HTML），同源无法承载 API。
- 端口随机（`127.0.0.1:0`）后由 Go 决定，窗口 URL 注入：`/?api=http://127.0.0.1:<port>&token=<t>`；`mygo dev` 时同一 query 透传给 Vite 页面。
- 鉴权：启动时生成随机 token，`/api/*` 与 `/proxy/*` 校验 `Authorization: Bearer`（或 `?token=`，供 `<img>` / MapLibre 这类不能加头的场景）。只监听 127.0.0.1。

### 决策 2：mygo 只做宿主，业务能力全部在自有目录

- 新增 `mygo/`（独立 Go module，`main` 包）承载：窗口、单实例、菜单、文件关联、回环 server、更新检查。
- 上游 `desktop/`（gorilla + go.rice）**本期保留不动**，确认稳定后再删；两者互不 import。
- 若 P0 验证发现 mygo 不可用，只需替换宿主层（`mygo/` → Wails 或旧 desktop），`src/ext/` 与 API 契约不变。

### 决策 3：新增页面做成"全屏 Modal"，不引入路由

- 上游没有 router，`Modal.tsx` + `isOpen` 就是既有的"页面"机制；引入 router 会撕裂 `App.tsx`，与合并目标冲突。
- 三个页面各占一个 `isOpen` 键，入口在工具栏新增的 "本地" 菜单里（见 §5 seam）。

---

## 4. 上游合并策略

### 4.1 三层隔离

| 层 | 目录 | 合并时 |
| --- | --- | --- |
| fork 自有 | `mygo/`、`src/ext/`、`specs/`、`scripts/` | 上游不存在，零冲突 |
| 接缝 seam | 4 处上游文件，改动用 `// MYGO-SEAM:begin` / `// MYGO-SEAM:end` 包裹 | 定点重放，冲突可脚本化处理 |
| 只读引用 | `src/libs/sprites.ts`、`src/styles/_vars.scss`、`src/components/{Block,Input*,Modal}.tsx` | 只 import 不改写 |

### 4.2 seam 清单（冻结为 5 处，全部已落地）

1. `src/index.jsx` — 追加 `import "./ext/bootstrap";`，在 React 挂载前读取宿主凭据。**已落地**。
2. `src/components/App.tsx` — 三小段：import 注册表、`isOpen` 初始值合并 `extModalState`、渲染处调用 `renderExtPanels(...)`。**已落地**。
3. `src/components/AppToolbar.tsx` — 在 `nav:global-state` 之后追加扩展面板入口，仅 `isDesktopHost()` 时显示。**已落地**。
4. `src/libs/store/apistore.ts` — 基址改为宿主注入的 `?api=`、请求带 `Bearer`、WebSocket 带 `?token=`、初始化前等迁移完成、空库时播种首个样式。**已落地**（P0 发现 2.2 的修复点）。
5. `src/components/MapMaplibreGl.tsx:159` — `transformRequest` 命中规则时改用回环代理 URL，并把 MapLibre 的资源类型映射到规则 scope。**已落地**。

> 目标：`git diff upstream/main -- src/ | grep -c MYGO-SEAM` ≤ 5 组。新增需求优先放到 `src/ext/`，只有"必须挂在 App 内部"的能力才动 seam。
> 实测规模：上游 `src/` 改动约 94 行（`index.jsx` 3、`App.tsx` 14、`AppToolbar.tsx` 17、`apistore.ts` 57），其中 `apistore.ts` 含首启播种与鉴权，是最大的一块。

### 4.3 升级流程

```bash
git fetch upstream
node scripts/verify-seams.mjs          # 合并前：seam 是否齐全
git rebase upstream/main               # 逐个 seam 重放
npm run lint && npm run test-unit
npx playwright test e2e/smoke.spec.ts  # 冒烟
```

`scripts/verify-seams.mjs` 校验：4 处标记存在、`src/ext/` 未被上游同名文件覆盖、`tilesets.json` 与本地库的兼容性。

---

## 5. 本地化数据布局

`App.Path(mygo.PathUserData)` 下（Windows `%APPDATA%\<slug>`、macOS `~/Library/Application Support/<slug>`、Linux `~/.config/<slug>`）：

```
config.json            应用设置（端口、语言、默认样式目录、更新源、token 轮换周期）
styles/<id>.json       本地样式（单一真源，替代 localStorage）
proxy/rules.json       代理规则（有序数组）
sources/tilesets.json  数据源库（与上游 tilesets.json 同格式的超集）
sources/secrets.json   API key（0600，可用系统钥匙串时优先钥匙串）
fonts/                 字体缓存 + 可选本地字体目录软链
sprites/<hash>/        atlas json + png 缓存
cache/tiles/           瓦片磁盘缓存（可一键清空）
logs/
```

### 首次启动迁移（必须做，否则用户数据"丢失"）

构建后 origin 从 `http://localhost:8000` 变为 `mygo://localhost`，localStorage 不再可见。

- 启动后前端读取本 origin 的 `maputnik:latest_style` 与 `maputnik:style:*`；
- 若存在，`POST /api/migrate/localstorage` 一次性写入 `styles/`，成功后写 `config.json` 的 `migratedAt` 标记；
- 迁移完成弹一次性提示，之后样式 CRUD 全部走 `/api/styles/*`；
- 保留 `localStorage` 作为只读 fallback 一个版本周期。

---

## 6. 代理/转发引擎

### 6.1 规则模型

```ts
interface ProxyRule {
  id: string;
  name: string;
  enabled: boolean;
  scope: "all" | "style" | "tiles" | "sprites" | "glyphs";
  match:
    | { type: "prefix"; value: string }      // /tiles/internal
    | { type: "host"; value: string }        // tiles.internal.corp:8080
    | { type: "glob"; value: string }        // https://cdn/*/tiles/**
    | { type: "regex"; value: string };
  target:
    | { kind: "remote"; baseURL: string; stripPrefix?: boolean; replacePrefix?: string }
    | { kind: "dir"; path: string };         // 本地目录，等价旧 --static
  headers?: { set?: Record<string, string>; remove?: string[] };
  query?: { set?: Record<string, string>; remove?: string[] };
  timeoutMs?: number;
  cache?: { enabled: boolean; ttlSeconds?: number };
}
```

### 6.2 匹配与转发

- 规则数组**有序**，first-match-wins；UI 支持拖拽排序。
- 出口一（编辑器内）：`transformRequest` 对每个 URL 求值，命中则返回 `http://127.0.0.1:<port>/proxy/<ruleId>/<原始 URL 的 host+path+query>`（URL 编码），由 Go 转发。**收益**：彻底绕开 CORS、可在 Go 侧注入鉴权头、可缓存、不把 token 暴露给页面。
- 出口二（外部可用）：同一路径可直接被浏览器/curl/QGIS 访问，即"代理目录可配置转发"的对外形态。
- 本地目录规则直接由 `http.FileServer` 提供，不走转发。

### 6.3 安全

- 仅监听 `127.0.0.1`；`/proxy/*` 需 token；
- 目标仅允许 `http` / `https`；`allowPrivateHosts` 默认关闭（开启需在设置页显式确认），防 SSRF；
- 不转发 `Host` 以外的 hop-by-hop 头；限制响应体上限（默认 64MB）与超时；
- 响应透传 `ETag` / `Last-Modified`，磁盘缓存按 URL 哈希分桶。

### 6.4 与现有 `--static` 的关系

旧 `--static ./localFolder` → 「kind: dir」规则，`match: prefix /static`，行为兼容。

---

## 7. 页面设计

统一外壳：`Modal.tsx` 全屏 modal + 上游 `Block` / `Fieldset` / `InputString` / `InputSelect` / `InputButton`；新增样式放 `src/ext/styles/`，`@use "../src/styles/vars"` 复用变量与 `.maputnik-*` class，不改上游 SCSS。

### 7.1 数据源管理（对齐 Mapbox Studio 的 Tilesets）

列表 + 详情两栏。

- 列表：`title`、`type`、`url/tiles`、`min/maxzoom`、连通状态（绿/黄/红）。
- 详情字段：`id`、`title`、`type`(`vector|raster|raster-dem|geojson|pmtiles`)、`url` 或 `tiles[]`、`proxyRuleId`、`scheme`(`xyz|tms`)、`attribution`、密钥引用（`secretRef`）。
- 「探测」按钮：经代理请求 `tiles.json`，展示图层名、字段、bounds、版本、响应耗时；失败给出可读诊断（CORS/401/404/超时）。
- 「插入到当前样式」：写入 `sources` 并按类型生成一个示例 layer。
- 导入/导出：兼容上游 `src/config/tilesets.json` 结构，便于与社区样式互操作。
- 集成方式：`ModalSources` 的候选来源优先 `GET /api/sources`，失败回退内置 JSON（一处 seam 或通过 `src/ext` 注入的 provider）。

### 7.2 雪碧图调试（Sprite Debug）

数据：`GET /api/sprites/resolve?url=<sprite|from-style>`，Go 侧经代理拉 `<url>.json` + `<url>.png`，返回解析后的 `{name, x, y, width, height, pixelRatio, sdf?}`，PNG 以 `/assets/sprites/<hash>.png` 提供（同源，canvas 不污染）。

- 网格：缩略图 + 名称，支持搜索、按命名空间（`ns:name`）分组、按尺寸排序；
- 详情：大图（棋盘背景）、名称一键复制、`pixelRatio` / SDF 标记、在样式中的引用次数；
- 诊断分区：
  - 样式引用但图集缺失（点开可定位 layer）；
  - 图集存在但样式未使用（便于清理）；
  - 重名、越界（`x+width > 图集宽`）、`pixelRatio` 与样式 `sprite` 不一致；
- 复用 `src/libs/sprites.ts` 的 `drawSprite` / `decodeSdf`（只读 import）。

### 7.3 字体管理（Fonts / Glyphs）

- 字体栈来源：`glyphs` URL 的 `/fontstacks.json`（tileserver-gl 特例已有逻辑可参考 `src/libs/metadata.ts:20-35`）、本地 glyphs 目录枚举、或手工维护列表。
- 列表：字体栈名、字号覆盖范围、来源（远端/本地）。
- 预览：优先 `FontFace` + canvas（本地 ttf/otf/woff2，可配置本地字体目录）；仅有 PBF 时降级为**字符覆盖检查**（解析 `{range}.pbf` 的 glyph id 是否存在），不做字形绘制——避免实现 PBF→path 的高成本路线。
- 诊断：样式 `text-font` 引用但本库缺失的字体栈；对样式中的实际文本抽样做缺字检测；字体 fallback 顺序展示。
- 「设为当前样式 glyphs」：写入样式 `glyphs` 字段。

### 7.4 代理设置（Proxy）

- 规则表格（拖拽排序、启用开关、命中测试框：粘贴任意 URL 显示命中的规则与实际转发结果）；
- 每条规则编辑：match / target / headers / query / 超时 / 缓存；
- 「连通性测试」：返回状态码、耗时、响应头摘要；
- 缓存统计与清空；导入/导出 `rules.json`；
- 显示当前回环端口与 token 是否已轮换。

---

## 8. API 契约（回环 server）

| Method | Path | 说明 |
| --- | --- | --- |
| GET | `/api/health` | `{version, port, dataDir}` |
| GET/PUT | `/api/config` | 应用设置 |
| GET | `/api/styles` | 样式 id 数组，最近修改在前（沿用既有客户端契约）；`?detail=1` 返回 `{id,size,updatedAt}` |
| POST | `/api/styles` | 新建（`{id, style}`），已存在返回 409 |
| GET/PUT/DELETE | `/api/styles/{id}` | 读 / 写 / 删；写入走临时文件 + rename，id 白名单防目录穿越 |
| WS | `/api/ws?token=` | 样式被外部程序修改时推送整份 JSON |
| GET/PUT | `/api/styles/{id}/revisions` | 可选：版本历史 |
| GET/PUT | `/api/proxy/rules` | 规则读写（整体替换，保留顺序，非法规则 400） |
| POST | `/api/proxy/test` | `{url, resource}` → 命中规则、改写后的目标、状态码与耗时 |
| GET/PUT | `/api/sources` | 数据源库 |
| POST | `/api/sources/probe` | 探测 `tiles.json` |
| GET | `/api/sprites/resolve?url=` | 图集元数据 + png 地址 |
| GET | `/api/glyphs/stacks?url=` | 字体栈列表 |
| POST | `/api/glyphs/coverage` | `{stack, text}` → 缺失码点 |
| POST | `/api/migrate/localstorage` | 一次性迁移 |
| GET | `/proxy?rule=<id>&url=` | 按规则转发（改写 + 注入请求头）；无 `rule` 时为纯转发 |
| GET | `/assets/**` | 图集 / 字体 / 图片，支持 Range |

错误统一 `{error:{code,message,detail?}}`，前端 `src/ext/api/client.ts` 做统一解包与 toast。

---

## 9. 里程碑

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| **P0 技术验证** ✅ | mygo 窗口加载现有 `mode=desktop` 产物；确认 Go 版本要求；验证 origin、`transformRequest` → 回环代理取瓦片、sprite PNG 不污染 canvas、dev HMR | 已完成，结论见 `specs/mygo-desktop/p0-findings.md`（6 项全通过，单实例留到 P1） |
| **P1 骨架** ✅ | `mygo/` 宿主 + 回环 server + `src/ext/bootstrap` + 3 处 seam + 工具栏入口 + 三个面板骨架 | 已完成：typecheck / eslint / 4 个单测 / 4 个 e2e 全绿；真实宿主内验证入口、面板、数据面连通与 token 抹除 |
| **P2 样式存储** ✅ | 多文件 `/api/styles`（修上游 TODO）、原子写、首启播种、localStorage 迁移、外部变更推送 | 已完成：Go 单测 7 例、前端 65 单测、e2e 4 例通过；真实宿主内验证「UI 改名→落盘→重启读回→外部改动实时推送」 |
| **P3 代理引擎 + 代理页** ✅ | 规则模型（prefix/host/glob/regex）、有序匹配、路径改写、头/查询编辑、超时、命中测试、设置页 | 已完成：Go 9 例 + 前端 7 例单测；真机对照实验：规则启用 0 次浏览器直连/4 次代理转发，停用后 4 次直连/0 次转发 |
| **P4 数据源管理页** | CRUD + 探测 + 插入样式 + 兼容导入导出 | e2e：新增源→插入样式→地图加载该源 |
| **P5 雪碧图调试页** | 解析、网格、搜索、诊断 | e2e：缺失/未使用图标诊断正确 |
| **P6 字体管理页** | 字体栈枚举、覆盖检查、本地字体预览 | e2e：缺失字体栈告警；预览可渲染 |
| **P7 发布** | `mygo build` 三平台产物、安装器、`updates`（publicKey + 自建源）、文档、CI | 三平台可安装运行；更新通道可用 |

每阶段按 DoD：AC 全覆盖、错误与边界处理、真实集成分（无 mock 数据）、e2e 走 `MaputnikDriver` 分层（交互写进 driver，不写进 spec）。

### P0 验证清单（先做这 6 条）

1. Go 版本、WebView2 / WebKitGTK 依赖是否满足（`mygo doctor`）。
2. `frontendDist: "dist"` + `buildCommand: "npm run build:desktop"` 能否产出可运行窗口，`base: "/"` 是否仍正确。
3. `mygo dev` 下 `devUrl: "http://localhost:8888"` 的 HMR 与 `?api=` 注入是否可用。
4. `transformRequest` 改写到 `http://127.0.0.1:<port>/proxy/...` 后，maplibre 能否正常取瓦片（含 vector tile 的 gzip/br）。
5. sprite PNG 经回环 HTTP 提供后，`canvas.getImageData` 是否不抛 tainted（`InputSprite` 现在用 `crossOrigin="anonymous"`）。
6. 单实例、窗口尺寸记忆、退出时 server 是否干净关闭。

---

## 10. 风险与对策

| 风险 | 对策 |
| --- | --- |
| mygo 较新（Go 1.27.3+、纯 Go 无 cgo），可能有平台坑 | P0 一周内出结论；宿主层与业务解耦，可退 Wails/旧 desktop |
| `App.tsx` 是单体，seam 易被上游重构冲掉 | seam 冻结为 4 处 + `verify-seams.mjs` + rebase 后自动跑冒烟 |
| mygo 自定义协议 Windows 限制 | 大文件全部走回环 HTTP，协议只作为兜底 |
| 字体 PBF 渲染成本高 | 线上预览只做覆盖检查；字形预览限本地字体文件 |
| 代理 SSRF | 仅回环、token、私网白名单默认关闭、目标限 http(s) |
| origin 变更导致用户数据丢失 | 首启迁移 + 保留一版 localStorage fallback |

---

## 11. 待确认

1. 三平台优先级（Windows 优先？）决定 P0/P7 验证顺序。
2. 数据源密钥存储是否接受明文 `secrets.json`（0600），还是必须用系统钥匙串。
3. 更新通道用 GitHub Release 还是自建地址。
4. 字体预览是否允许用户指定本地字体目录（涉及文件系统授权范围）。
