import { useCallback, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AppProvider,
  Layout,
  findMenuLeafByPath,
  setupZhCNLocale,
  useLayoutTabs,
  type LayoutMenuNode,
  type LayoutMenuSection,
} from "listpage-components";
import { logoutRequest, type ClientUser } from "@/services";
import { usePersistedProTheme } from "@/hooks";
import { DocsMark, McpConnectFloat, SkillMark, SkillSetMark, SkillSquareMark, SkillsLogo, TokenMark } from "@/components/ui";
import { AuthGuard } from "@/app";
import "@/styles/listpage-components.css";

setupZhCNLocale();

const MENU: LayoutMenuNode[] = [
  { key: "skill-sets", label: "专家列表", icon: <SkillSetMark />, href: "/skill-sets" },
  { key: "skills", label: "技能列表", icon: <SkillMark />, href: "/skills" },
  { key: "skill-square", label: "技能广场", icon: <SkillSquareMark />, href: "/skill-square" },
  { key: "docs", label: "接口文档", icon: <DocsMark />, href: "/docs" },
  { key: "tokens", label: "访问令牌", icon: <TokenMark />, href: "/tokens" },
];

/** 合并为单一 section，避免 leaf→section 归一化后的 16px 段间距 */
const MENU_SECTIONS: LayoutMenuSection[] = [
  {
    collapsible: false,
    items: MENU.map((node) => ({
      key: node.key,
      label: node.label,
      icon: node.icon,
      href: node.href,
    })),
  },
];

const APP_LOGO = <SkillsLogo size={28} />;

const TAB_ROUTES = MENU.filter((m) => m.href).map((m) => ({
  key: m.key,
  path: m.href!,
  label: m.label,
  icon: m.icon,
}));

/** 详情页等子路径归一到菜单路由，避免 useLayoutTabs 精确匹配失败后回退到 routes[0] */
function resolveTabPathname(pathname: string): string {
  let best: (typeof TAB_ROUTES)[number] | undefined;
  for (const route of TAB_ROUTES) {
    if (pathname === route.path || pathname.startsWith(`${route.path}/`)) {
      if (!best || route.path.length > best.path.length) {
        best = route;
      }
    }
  }
  return best?.path ?? pathname;
}

function ShellInner({ children, user }: { children: React.ReactNode; user: ClientUser | null }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { appProviderProps, sidebarTheme, themeUserProfileItem } = usePersistedProTheme();
  const [mcpOpen, setMcpOpen] = useState(false);

  const pathname = location.pathname;

  const tabPathname = useMemo(() => resolveTabPathname(pathname), [pathname]);
  const selected = findMenuLeafByPath(MENU, pathname) ?? findMenuLeafByPath(MENU, tabPathname);

  const onNavigate = useCallback(
    (path: string) => {
      navigate(path);
    },
    [navigate]
  );

  const { tabs, activeKey, activateTab, closeTab, reorderTabs, openTab } = useLayoutTabs({
    routes: TAB_ROUTES,
    pathname: tabPathname,
    navigate: onNavigate,
    homepageKey: "skills",
  });

  const layoutTabs = useMemo(
    () => ({
      items: tabs.map((t) => ({
        key: t.key,
        label: t.label,
        icon: t.icon,
        pinned: t.pinned,
        closable: !t.pinned,
      })),
      activeKey,
      onChange: (key: string) => activateTab(key),
      onClose: (key: string) => closeTab(key),
      onReorder: (fromKey: string, toIndex: number) => reorderTabs(fromKey, toIndex),
    }),
    [tabs, activeKey, activateTab, closeTab, reorderTabs]
  );

  const onLogout = async () => {
    try {
      await logoutRequest();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  return (
    <AppProvider {...appProviderProps}>
      <Layout
        title="技能管理"
        logo={APP_LOGO}
        menuSections={MENU_SECTIONS}
        selectedMenuKey={selected?.key}
        onMenuChange={(key) => openTab(key)}
        sidebarTheme={sidebarTheme}
        sideNavCollapsible
        contentPadding={16}
        height="fill"
        tabs={layoutTabs}
        userProfile={{
          name: user?.displayName || user?.account || "未登录",
          items: [
            {
              key: "mcp-connect",
              label: "接入 MCP",
              onClick: () => setMcpOpen(true),
            },
            themeUserProfileItem,
          ],
          logout: {
            key: "logout",
            label: "退出登录",
            onClick: () => {
              void onLogout();
            },
          },
        }}
      >
        {children}
      </Layout>
      <McpConnectFloat open={mcpOpen} onClose={() => setMcpOpen(false)} />
    </AppProvider>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const onUser = useCallback((u: ClientUser | null) => setUser(u), []);

  return (
    <div className="app-frame">
      <AuthGuard onUser={onUser}>
        <ShellInner user={user}>{children}</ShellInner>
      </AuthGuard>
    </div>
  );
}
