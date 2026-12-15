import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { mcpUsage } from "./document.js";
import { registerSkillTools, type McpRequestContext } from "./tools.js";

/** 为单次 MCP 请求创建一个无状态服务实例。 */
export function createMcpServer(ctx: McpRequestContext) {
  const server = new McpServer(
    { name: "skill-manage", version: "0.1.0" },
    {
      capabilities: { tools: {} },
      instructions: ["本服务管理当前账号的技能库。", mcpUsage()].join("\n"),
    }
  );

  registerSkillTools(server, ctx);
  return server;
}
