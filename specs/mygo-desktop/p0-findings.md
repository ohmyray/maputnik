# P0 技术验证结论

环境：Windows 11 / Go 1.27.3 / Node 24.14.1 / mygo v0.10.0 / WebView2 136 / NSIS 3.13
验证对象：`mygo/` 宿主 + 未修改的 Maputnik `mode=desktop` 产物

结论：**mygo 路线可行，全部 6 项通过**。方案中的关键假设已被实测确认，另发现 3 处需要在实现时修正的细节。

---

## 1. 逐项结果

| # | 验证项 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 工具链 | 通过 | `mygo doctor`：go ✓、webview2 ✓、makensis ✓；bun 缺失但不影响（CLI 走 Node） |
| 2 | 窗口加载 dist | 通过 | 页面 origin `http://mygo.localhost`，`isSecureContext: true`，`window.mygo` 存在 |
| 3 | 应用渲染 | 通过 | `.maplibregl-map` 与 `.maputnik-toolbar` 同时存在，`.loading` 已隐藏，默认样式加载成功 |
| 4 | API 注入与鉴权 | 通过 | 窗口 URL 带 `?api=http://127.0.0.1:<port>&token=<t>`；带 token `200 application/json`，无 token `401` |
| 5 | 代理绕过 CORS | 通过 | 直连跨源无 CORS 端点 → `TypeError: Failed to fetch`；同请求经 `/proxy?url=` → `200 image/png` |
| 6 | 资源可被 canvas 使用 | 通过 | 代理返回的 PNG 画入 canvas 后 `getImageData` 成功（size 96×32），**不 taint** → raster 瓦片与 sprite 图集可用 |
| 7 | dev 循环 / HMR | 通过 | `devUrl: http://localhost:8888` + CSS 分片改动：样式值 1→2 生效且页面未整页刷新（哨兵仍在） |
| 8 | 生产构建 | 通过 | `mygo build` 产出 `Maputnik.exe` 45.5MB + `maputnik-setup-3.1.0-amd64.exe` 8.7MB；运行后 origin/渲染/API 全部正常 |

---

## 2. 需要修正的实现细节

### 2.1 API 不能放在前端同源（已验证）

在 `mygo://localhost` / `http://mygo.localhost` 上，**未命中的路径一律回落 `index.html`**：`fetch('/api/health')` 返回 `200 text/html` 而不是 404。因此 API 必须留在独立回环端口——方案中"回环 HTTP 数据面"的决策被证实是必需的，不是偏好。

### 2.2 现有 apistore 的基址假设失效

`src/libs/store/apistore.ts:17-24` 用 `window.location.port` 拼 `http://localhost:${port}`。生产 origin 是 `http://mygo.localhost`（**port 为空**），会指向 80 端口并失败。

修正：P2 改为读取注入的 `?api=`（并保留 `window.location.port` 分支给旧的浏览器部署方式）。

同时注意：dev 现在也以 `--mode=desktop` 运行，`style-store-factory.ts:11` 的 `MODE === "desktop"` 在开发态同样成立，`init()` 失败后会回退 localStorage（既有逻辑），开发期不会白屏。

### 2.3 Vite dev 必须以 desktop 模式启动

窗口的 `/` 解析到 `devUrl` 的 origin，而 Maputnik 生产模式 base 是 `/maputnik/`，路径对不上。配置为：

```ts
devUrl: "http://localhost:8888",
devCommand: "npm --prefix .. run start -- --mode=desktop",
```

`--mode=desktop` 同时把 base 变回 `/`（`vite.config.ts:26`），与窗口 URL 一致。

### 2.4 构建脚本

`mygo build` 会在 `mygo/` 目录内执行 `buildCommand`，因此复用根仓库脚本：

```ts
buildCommand: "npm --prefix .. run build:web-desktop"  // tsc && vite build --mode=desktop
```

为此在根 `package.json` 增加了 `build:web-desktop`（与 `build-desktop` 的区别：不触发旧 `desktop/make`）。

### 2.5 入口文件改动会整页刷新

`src/index.jsx` 是入口模块，无可接受的 HMR 边界，改动它必然整页刷新（实测）。组件与样式分片走 HMR 正常。seam 放进 `index.jsx` 意味着"改 seam 会刷新页面"，不影响正确性。

---

## 3. 其他结论

- `?api=` / `?token=` 与 Maputnik 自己的 `?layer=` 参数共存无冲突（App 的 `history.replaceState` 会保留它们）。
- token 出现在地址栏，仅回环监听 + 随机端口，风险可接受；P1 可在 bootstrap 读完后从 URL 上抹掉。
- Bun 不是必需依赖；Node ≥ 22.6 即可驱动 CLI。
- 生产构建耗时约 1 分 41 秒（前端 18s + 编译 53s + 安装包 24s）。
- Go 依赖只有 `github.com/egoist/mygo v0.10.0` + 3 个 indirect，`go vet` / `gofmt` 干净。

---

## 4. 遗留到 P1

| 事项 | 说明 |
| --- | --- |
| 单实例 | `App.RequestSingleInstanceLock()` + `OnSecondInstance` 尚未接入（实测会允许开两个窗口） |
| 退出清理 | `OnQuit` 已挂 `srv.Close()`；进程被强杀时由 OS 释放端口，未做额外校验 |
| 端口/token 抹除 | bootstrap 读取后从地址栏移除，避免用户复制链接时泄露 token |
| seam 落位 | 4 处 seam 尚未写入，本次验证刻意零改动上游 `src/` |
