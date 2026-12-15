import { TOOL_DEFINITIONS } from "../../shared/tool-definitions.js";

type PermissionDef = {
  key: string;
  group: string;
  label: string;
  method: string;
  path: string;
  /** mcp：同时控制 MCP 工具和同名 OpenAPI；openapi：只有 REST，没有对应 MCP 工具。 */
  surface: "mcp" | "openapi";
};

const groupByTool: Record<string, string> = {
  list_skill_sets: "技能集",
  create_skill_set: "技能集",
  update_skill_set: "技能集",
  delete_skill_set: "技能集",
  list_skills: "技能",
  upload_skill: "技能",
  update_skill: "技能",
  read_skill: "技能",
  list_skill_files: "技能",
  download_skill: "技能",
  delete_skill: "技能",
};

const extraPermissions: PermissionDef[] = [
  {
    key: "get_skill_set",
    group: "仅 OpenAPI",
    label: "技能集详情",
    method: "GET",
    path: "/api/openapi/skill-sets/{id}",
    surface: "openapi",
  },
  {
    key: "change_skill_set_skills",
    group: "仅 OpenAPI",
    label: "增减技能集成员",
    method: "PATCH",
    path: "/api/openapi/skill-sets/{id}/skills",
    surface: "openapi",
  },
  {
    key: "get_skill",
    group: "仅 OpenAPI",
    label: "技能详情",
    method: "GET",
    path: "/api/openapi/skills/{skill}/detail",
    surface: "openapi",
  },
  {
    key: "list_square_skills",
    group: "仅 OpenAPI",
    label: "浏览技能广场",
    method: "GET",
    path: "/api/openapi/skill-square",
    surface: "openapi",
  },
  {
    key: "list_square_categories",
    group: "仅 OpenAPI",
    label: "技能广场分类",
    method: "GET",
    path: "/api/openapi/skill-square/categories",
    surface: "openapi",
  },
  {
    key: "import_square_skill",
    group: "仅 OpenAPI",
    label: "导入广场技能",
    method: "POST",
    path: "/api/openapi/skill-square/imports",
    surface: "openapi",
  },
  {
    key: "get_square_skill",
    group: "仅 OpenAPI",
    label: "广场技能详情",
    method: "GET",
    path: "/api/openapi/skill-square/{slug}",
    surface: "openapi",
  },
  {
    key: "list_square_files",
    group: "仅 OpenAPI",
    label: "广场技能文件",
    method: "GET",
    path: "/api/openapi/skill-square/{slug}/files",
    surface: "openapi",
  },
  {
    key: "read_square_file",
    group: "仅 OpenAPI",
    label: "阅读广场技能文件",
    method: "GET",
    path: "/api/openapi/skill-square/{slug}/files/content",
    surface: "openapi",
  },
];

/** 令牌可选权限：与对外操作一一对应，同一分组排在一起。 */
export const API_PERMISSIONS: PermissionDef[] = (() => {
  const tools = TOOL_DEFINITIONS.map((tool) => ({
    key: tool.name,
    group: `MCP · ${groupByTool[tool.name] ?? "技能"}`,
    label: tool.title,
    method: "MCP",
    path: tool.name,
    surface: "mcp" as const,
  }));
  const extras = [...extraPermissions];
  const result: PermissionDef[] = [];
  const seen = new Set<string>();
  for (const item of tools) {
    if (!seen.has(item.group)) {
      seen.add(item.group);
    }
    result.push(item);
    const pending = extras.filter((extra) => extra.group === item.group);
    if (
      pending.length > 0 &&
      tools.filter((tool) => tool.group === item.group).at(-1)?.key === item.key
    ) {
      result.push(...pending);
    }
  }
  for (const extra of extras) {
    if (!seen.has(extra.group)) result.push(extra);
  }
  return result;
})();

export type ApiPermissionKey = (typeof API_PERMISSIONS)[number]["key"];

const permissionKeySet = new Set<string>(API_PERMISSIONS.map((item) => item.key));

export function normalizePermissions(keys: string[]): ApiPermissionKey[] {
  const picked = new Set(keys);
  return API_PERMISSIONS.flatMap((item) => (picked.has(item.key) ? [item.key] : []));
}

export function isApiPermissionKey(key: string): key is ApiPermissionKey {
  return permissionKeySet.has(key);
}
