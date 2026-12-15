import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { config } from "../config/env.js";
import { mcpDocument, mcpDownloadDescription } from "../mcp/document.js";
import { CORS_HEADERS } from "./openapi/helpers.js";
import { openApiDocument } from "./openapi/document.js";

function llmText() {
  return `# 技能管理

参数和路径以这两份文档为准。

- OpenAPI：GET /api/openapi.json
- MCP：GET /api/mcp.json
- 端点：POST /mcp
- 认证：Authorization: Bearer <登录会话或个人访问令牌>

技能库：

- 先列出技能或技能集，再用 read_skill 读取最新版本的 SKILL.md。
- 包内其他文件先 list_skill_files，再 read_skill 指定 path。
- ${mcpDownloadDescription()}
- OpenAPI 下载：GET /api/openapi/skills/{skill}/versions/download ，响应体是 zip 字节。
- 上传：POST /api/openapi/skills ，JSON 正文包含 filename 与 zipBase64。filename 必须是 {slug}-{version}.zip。

技能广场走 /api/openapi/skill-square* ，数据来自上游 SkillHub，导入后进入当前账号的技能库。

GET /api/openapi.json、GET /api/mcp.json 和 GET /api/llm.txt 无需登录。
`;
}

function firstHeader(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.split(",")[0]?.trim() || "";
}

/** 对外根地址：按反代头 / 请求 Host 推导。 */
export function publicOrigin(req: FastifyRequest): string {
  const proto = firstHeader(req.headers["x-forwarded-proto"]) || req.protocol || "http";
  const host =
    firstHeader(req.headers["x-forwarded-host"]) ||
    firstHeader(req.headers.host) ||
    `localhost:${config.port}`;
  return `${proto}://${host}`;
}

function sendJson(reply: FastifyReply, body: unknown) {
  return reply.headers(CORS_HEADERS).header("cache-control", "public, max-age=60").send(body);
}

/** 公开文档：OpenAPI、MCP 清单和给模型看的入口说明。 */
export function registerDocsRoutes(app: FastifyInstance) {
  app.get("/api/openapi.json", async (req, reply) => {
    return sendJson(reply, openApiDocument(publicOrigin(req)));
  });

  app.get("/api/mcp.json", async (req, reply) => {
    return sendJson(reply, mcpDocument(publicOrigin(req)));
  });

  app.get("/api/llm.txt", async (_req, reply) => {
    return reply
      .headers(CORS_HEADERS)
      .header("cache-control", "public, max-age=60")
      .type("text/plain; charset=utf-8")
      .send(llmText());
  });
}
