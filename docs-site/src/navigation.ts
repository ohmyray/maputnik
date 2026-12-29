import type { BatfishLocation } from "./types";

export interface NavItem {
  title: string;
  href: string;
  sourcePath: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export interface FlatNavItem extends NavItem {
  groupTitle: string;
}

export const navigation: NavGroup[] = [
  {
    title: "开始",
    items: [
      {
        title: "文档概览",
        href: "/overview/",
        sourcePath: "docs-site/src/pages/overview.md",
      },
      {
        title: "快速开始",
        href: "/getting-started/",
        sourcePath: "docs-site/src/pages/getting-started.md",
      },
    ],
  },
  {
    title: "使用指南",
    items: [
      {
        title: "编辑器界面与操作",
        href: "/usage/editor/",
        sourcePath: "docs-site/src/pages/usage/editor.md",
      },
      {
        title: "图层、属性与数据源",
        href: "/usage/editing/",
        sourcePath: "docs-site/src/pages/usage/editing.md",
      },
      {
        title: "渲染器与引擎版本",
        href: "/usage/engines/",
        sourcePath: "docs-site/src/pages/usage/engines.md",
      },
      {
        title: "打开、导出与快捷键",
        href: "/usage/import-export-shortcuts/",
        sourcePath: "docs-site/src/pages/usage/import-export-shortcuts.md",
      },
    ],
  },
  {
    title: "设计文档",
    items: [
      {
        title: "总体架构与分层",
        href: "/design/architecture/",
        sourcePath: "docs-site/src/pages/design/architecture.md",
      },
      {
        title: "Cordis 服务层设计",
        href: "/design/cordis-layer/",
        sourcePath: "docs-site/src/pages/design/cordis-layer.md",
      },
      {
        title: "地图服务层设计",
        href: "/design/map-layer/",
        sourcePath: "docs-site/src/pages/design/map-layer.md",
      },
      {
        title: "UI 组件与插件化设计",
        href: "/design/ui-layer/",
        sourcePath: "docs-site/src/pages/design/ui-layer.md",
      },
      {
        title: "数据流与状态同步",
        href: "/design/dataflow/",
        sourcePath: "docs-site/src/pages/design/dataflow.md",
      },
      {
        title: "测试策略与 React 对齐",
        href: "/design/testing/",
        sourcePath: "docs-site/src/pages/design/testing.md",
      },
    ],
  },
  {
    title: "接口参考",
    items: [
      {
        title: "@maputnik/core",
        href: "/api/core/",
        sourcePath: "docs-site/src/pages/api/core.md",
      },
      {
        title: "@maputnik/cordis",
        href: "/api/cordis/",
        sourcePath: "docs-site/src/pages/api/cordis.md",
      },
      {
        title: "@maputnik/map",
        href: "/api/map/",
        sourcePath: "docs-site/src/pages/api/map.md",
      },
      {
        title: "@maputnik/vue-ui",
        href: "/api/vue-ui/",
        sourcePath: "docs-site/src/pages/api/vue-ui.md",
      },
      {
        title: "@maputnik/vue-app",
        href: "/api/vue-app/",
        sourcePath: "docs-site/src/pages/api/vue-app.md",
      },
      {
        title: "DOM 契约与 data-wd-key",
        href: "/api/dom-contracts/",
        sourcePath: "docs-site/src/pages/api/dom-contracts.md",
      },
    ],
  },
  {
    title: "维护指南",
    items: [
      {
        title: "开发环境与仓库结构",
        href: "/maintenance/development/",
        sourcePath: "docs-site/src/pages/maintenance/development.md",
      },
      {
        title: "扩展开发指南",
        href: "/maintenance/extending/",
        sourcePath: "docs-site/src/pages/maintenance/extending.md",
      },
      {
        title: "测试与浏览器回归",
        href: "/maintenance/testing/",
        sourcePath: "docs-site/src/pages/maintenance/testing.md",
      },
      {
        title: "提交、发布与推送",
        href: "/maintenance/release/",
        sourcePath: "docs-site/src/pages/maintenance/release.md",
      },
      {
        title: "文档站维护",
        href: "/maintenance/docs-site/",
        sourcePath: "docs-site/src/pages/maintenance/docs-site.md",
      },
      {
        title: "故障排查",
        href: "/maintenance/troubleshooting/",
        sourcePath: "docs-site/src/pages/maintenance/troubleshooting.md",
      },
    ],
  },
];

export function normalizePath(pathname?: string): string {
  if (!pathname || pathname === "/") return "/";
  const withoutTrailingSlash = pathname.replace(/\/+$/, "");
  return `${withoutTrailingSlash}/`;
}

export function flattenNavigation(): FlatNavItem[] {
  return navigation.flatMap((group) =>
    group.items.map((item) => ({ ...item, groupTitle: group.title }))
  );
}

export function getCurrentNavItem(
  location?: BatfishLocation
): FlatNavItem | undefined {
  const currentPath = normalizePath(location?.pathname);
  return flattenNavigation().find(
    (item) => normalizePath(item.href) === currentPath
  );
}

export function getAdjacentNavItems(location?: BatfishLocation): {
  previous?: FlatNavItem;
  next?: FlatNavItem;
} {
  const items = flattenNavigation();
  const currentPath = normalizePath(location?.pathname);
  const index = items.findIndex(
    (item) => normalizePath(item.href) === currentPath
  );
  if (index === -1) return {};
  return {
    previous: index > 0 ? items[index - 1] : undefined,
    next: index < items.length - 1 ? items[index + 1] : undefined,
  };
}
