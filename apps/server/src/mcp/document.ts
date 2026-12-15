import { config } from "../config/env.js";
import { REST_TOOLS, toolInputSchema } from "../shared/rest-tools.js";
import { TOOL_DEFINITIONS } from "../shared/tool-definitions.js";

const protocolVersions = ["2024-11-05", "2025-03-26", "2025-06-18"] as const;

/** download_skill 在 MCP 里只签发短链，和直接返回 zip 的 OpenAPI 不同。 */
export function mcpDownloadDescription() {
  return `签发技能 zip 的临时下载地址。结果里没有文件内容，请用返回的链接自行下载。链接 ${config.downloadLinkTtlSeconds} 秒内有效，无需再带登录凭证。`;
}

/** 写进 MCP instructions，也给 /api/mcp.json 用。 */
export function mcpUsage() {
  return [
    "先用 list_skills 或 list_skill_sets 找到目标。",
    "阅读说明用 read_skill，默认读取最新版本的 SKILL.md。",
    "需要包内其他文件时，先 list_skill_files 列出路径，再用 read_skill 指定 path。",
    mcpDownloadDescription(),
    "上传用 upload_skill，把 zip 放在 zipBase64 里。文件名必须是 {slug}-{version}.zip。",
    "修改用 update_skill 或 update_skill_set，未传入的字段保持不变。删除技能集不会删除技能本身。",
  ].join("\n");
}

/** MCP 工具说明。下载不把 zip 放进工具结果。 */
export function mcpDocument(origin: string) {
  return {
    name: "skill-manage",
    version: "0.1.0",
    protocolVersions: [...protocolVersions],
    transport: "streamable-http",
    endpoint: `${origin}/mcp`,
    authentication:
      "请求头 Authorization: Bearer <登录会话或个人访问令牌>。访问令牌只能调用已授权的工具。",
    instructions: mcpUsage(),
    tools: REST_TOOLS.map((tool) => {
      const defined = TOOL_DEFINITIONS.find((item) => item.name === tool.name);
      return {
        name: tool.name,
        title: defined?.title ?? tool.name,
        description: tool.name === "download_skill" ? mcpDownloadDescription() : tool.description,
        inputSchema:
          tool.name === "download_skill" && defined
            ? toolInputSchema(defined.params)
            : tool.inputSchema,
      };
    }),
  };
}
