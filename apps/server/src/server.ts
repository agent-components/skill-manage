import "dotenv/config";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fastifyTRPCPlugin } from "@trpc/server/adapters/fastify";
import type { CreateFastifyContextOptions } from "@trpc/server/adapters/fastify";
import { isTest } from "./config/env.js";
import { registerDocsRoutes } from "./http/docs.routes.js";
import { registerOpenApiRoutes } from "./http/openapi/index.js";
import { registerMcpRoutes } from "./mcp/routes.js";
import { appRouter, createContext } from "./trpc/router.js";

/** 解析前端静态资源目录：显式 WEB_DIST_DIR > 镜像 public > 本地 web/dist。 */
function resolveWebDistDir() {
  const configured = process.env.WEB_DIST_DIR?.trim();
  if (configured) return configured;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [path.resolve(here, "../public"), path.resolve(here, "../../web/dist")];
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0];
}

const webDistDir = resolveWebDistDir();

const API_PREFIXES = ["/trpc", "/api", "/mcp"];

/** 组装 Fastify 实例：挂载 tRPC、REST、公开文档和 MCP。 */
export async function buildServer() {
  const app = Fastify({
    logger: !isTest,
    bodyLimit: 60 * 1024 * 1024,
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Authorization",
      "Content-Type",
      "Accept",
      "trpc-accept",
      "mcp-protocol-version",
      "mcp-session-id",
      "last-event-id",
    ],
    exposedHeaders: ["Mcp-Session-Id"],
  });

  await app.register(multipart, {
    limits: { fileSize: 60 * 1024 * 1024, files: 5 },
  });

  await app.register(fastifyTRPCPlugin, {
    prefix: "/trpc",
    trpcOptions: {
      router: appRouter,
      createContext: ({ req }: CreateFastifyContextOptions) =>
        createContext({ headers: req.headers }),
      onError({ error, path }: { error: { code: string }; path?: string }) {
        if (error.code === "INTERNAL_SERVER_ERROR") {
          console.error(`tRPC error on ${path ?? "<no-path>"}:`, error);
        }
      },
    },
  });

  await registerOpenApiRoutes(app);
  await registerDocsRoutes(app);
  await registerMcpRoutes(app);

  // 生产部署由本服务同时提供前端静态文件；SPA 路由回退到 index.html。
  if (existsSync(webDistDir)) {
    await app.register(fastifyStatic, { root: webDistDir });
    app.setNotFoundHandler((req, reply) => {
      const url = req.raw.url ?? "";
      if (API_PREFIXES.some((prefix) => url.startsWith(prefix))) {
        return reply.code(404).send({ error: "Not Found" });
      }
      return reply.sendFile("index.html");
    });
  }

  return app;
}
