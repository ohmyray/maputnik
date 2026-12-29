---
title: "提交、发布与推送"
description: "分支策略、CHANGELOG 更新、提交消息、远端推送与工作区清理清单。"
---

# 提交、发布与推送

Vue + Cordis 版本在独立分支开发，远端推送目标是个人 fork `https://github.com/ohmyray/maputnik.git`。本页说明提交流程与检查项。

## 分支与远端

| 项 | 值 |
| --- | --- |
| 开发分支 | `feat/vue-cordis-workspace` |
| 推送远端 | `https://github.com/ohmyray/maputnik.git` |
| 仓库 `origin` | 上游 `maplibre/maputnik`（不要直接推到 origin） |
| 工作目录 | 仓库根目录（包含 `package.json`、`packages/` 与 `apps/` 的目录） |

查看当前状态：

```bash
git status --short --branch
git log --oneline -5
```

推送命令必须显式指定仓库 URL 与分支：

```bash
git push https://github.com/ohmyray/maputnik.git feat/vue-cordis-workspace
```

## 提交前准备

1. **同步最新代码**：如果远端分支有新提交，先拉取并合并，解决冲突后再验证。
2. **更新文档**：
   - `CHANGELOG.md` 顶部记录本批变更与验证结论；
   - `packages/README.md` 更新架构/接口/测试统计；
   - 本网站对应页面（[使用指南](/usage/editor/)、[设计文档](/design/architecture/)、[接口参考](/api/core/)、[维护指南](/maintenance/development/) 等）。
3. **全量验证**：

   ```bash
   npm run test-workspace
   npm run typecheck-workspace
   npm run vue:build
   ```

   涉及文档站改动时（在仓库根目录执行，`docs:build` 会先运行搜索索引与一致性检查）：

   ```bash
   npm run docs:check
   npm run docs:typecheck
   npm run docs:build
   ```

4. **清理临时状态**：
   - 停止 `vue:dev` / `vite preview` / `batfish` 预览服务；
   - 确认没有未跟踪的截图、benchmark raw 数据、临时日志或 `docs-site/dist` 等产物；
   - 检查 `.gitignore` 是否覆盖了新产物目录。

## 提交消息风格

仓库沿用 Conventional Commits 风格，Vue + Cordis 相关提交示例：

```text
feat: add Vue + Cordis workspace core packages
fix: align Vue layer selection and modal validation
docs: add Batfish documentation site
test: cover mapbox 1.13 webgl2 engine selection
refactor: decouple map service from Vue components
```

- 标题简洁说明“做了什么”，必要时在正文列出关键变更与验证结果。
- 不提交 `node_modules/`、`dist/`、`.batfish_tmp/`、`docs-site/.batfish_tmp/`、本地回归脚本与原始压测数据。
- 避免把无关格式化改动混入功能提交。

## 本仓库常用流程

```bash
# 1. 检查改动
git status --short
git diff --stat

# 2. 暂存本次改动
git add packages apps docs-site package.json CHANGELOG.md README.md packages/README.md

# 3. 提交
git commit -m "docs: add Batfish documentation site"

# 4. 推送 fork
git push https://github.com/ohmyray/maputnik.git feat/vue-cordis-workspace

# 5. 确认工作区干净
git status --short --branch
```

`docs-site/package-lock.json` 应当随文档站配置一起提交；`docs-site/node_modules`、`docs-site/dist`、`docs-site/.batfish_tmp` 与生成的 `docs-site/src/pages/search-index.json` 已被 `docs-site/.gitignore` 忽略。

## 版本与发布说明

- 5 个 workspace 包当前版本均为 `0.1.0`，以源码形式在 monorepo 内消费，**不单独发布到 npm**。
- React 原版 Maputnik 的版本号与发布流程（bump PR / GitHub Release / Docker 镜像）独立于 Vue workspace；修改 Vue 版时不要把根 `package.json` 的版本号或 React 发布配置一并改动，除非任务明确要求。
- 文档站 `@maputnik/docs-site` 为 `private: true`，不发布 npm；其 `dist/` 为静态站点产物，可部署到任意静态托管。当前 `siteBasePath` 为 `/`，部署到子路径时需要同步调整 `batfish.config.cjs` 与搜索索引加载路径（见 [文档站维护](/maintenance/docs-site/)）。
- 若未来发布 workspace 包，需要先补充包构建产物（`types` / `dist`）与发布配置，当前 `main` / `exports` 直指源码，不适合直接作为 npm 包分发。

## 回滚与后续处理

- 本批改动若发现问题，优先追加修复提交，不回退历史。
- 若需撤销某次提交，使用 `git revert <sha>` 产生反向提交后再推送。
- 推送后检查远端分支页面确认提交已出现，并在需要时通知协作方。
