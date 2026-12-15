import type { FastifyInstance, FastifyReply } from "fastify";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { publicOrigin } from "../http/docs.routes.js";
import { extractBearerToken, getCurrentUser } from "../modules/auth/auth.service.js";
import { noteApiTokenUse, resolvePatActor } from "../modules/tokens/token.service.js";
import { createMcpServer } from "./server.js";

function jsonRpcError(reply: FastifyReply, status: number, message: string) {
  return reply
    .code(status)
    .header("content-type", "application/json")
    .send({ jsonrpc: "2.0", error: { code: -32000, message }, id: null });
}

/**
 * Streamable HTTP MCP 端点：无状态，每个请求新建 server + transport。
 * 登录会话可使用全部工具；个人访问令牌只暴露已授权的工具。
 */
export function registerMcpRoutes(app: FastifyInstance) {
  app.post("/mcp", async (req, reply) => {
    const user = await getCurrentUser({ headers: req.headers });
    const header = req.headers.authorization;
    const secret = extractBearerToken(Array.isArray(header) ? header[0] : header);
    const pat = user || !secret ? null : await resolvePatActor(secret);
    if (!user && !pat) {
      return jsonRpcError(reply, 401, "未登录，请携带 Authorization: Bearer <token>");
    }
    if (pat && secret) noteApiTokenUse(secret);

    const server = createMcpServer({
      user: user ?? pat!.user,
      baseUrl: publicOrigin(req),
      permissions: user ? null : pat!.permissions,
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    reply.hijack();
    try {
      await server.connect(transport);
      await transport.handleRequest(req.raw, reply.raw, req.body);
    } catch (error) {
      app.log.error(error);
      if (!reply.raw.headersSent) {
        reply.raw.writeHead(500, { "content-type": "application/json" });
        reply.raw.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32603, message: "MCP 请求处理失败" },
            id: null,
          })
        );
      } else {
        reply.raw.end();
      }
    } finally {
      await server.close().catch(() => undefined);
    }
  });

  // 无状态 JSON 模式不提供 SSE / 会话删除。
  for (const method of ["get", "delete"] as const) {
    app[method]("/mcp", async (_req, reply) =>
      jsonRpcError(reply, 405, "该 MCP 端点仅支持 POST")
    );
  }
}
