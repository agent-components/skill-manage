import type { FastifyInstance } from "fastify";
import { registerDownloadRoutes } from "../download.routes.js";
import { CORS_HEADERS } from "./helpers.js";
import { registerSkillRoutes } from "./skills.routes.js";
import { registerSkillSetRoutes } from "./skill-sets.routes.js";
import { registerSkillSquareRoutes } from "./skill-square.routes.js";

/**
 * REST API：给 OpenAPI / 外部客户端用的稳定契约。
 *
 * Web 应用自身只走 tRPC（/trpc）。
 */
export function registerOpenApiRoutes(app: FastifyInstance) {
  registerDownloadRoutes(app);
  registerSkillSetRoutes(app);
  registerSkillRoutes(app);
  registerSkillSquareRoutes(app);

  app.options("/api/openapi/*", async (_req, reply) =>
    reply.code(204).headers(CORS_HEADERS).send()
  );
}
