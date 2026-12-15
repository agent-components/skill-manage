import type { FastifyInstance } from "fastify";
import {
  changeSkillSetSkills,
  createSkillSet,
  deleteSkillSet,
  getSkillSetDetail,
  listSkillSetIcons,
  listSkillSets,
  updateSkillSet,
} from "../../modules/skill-sets/skill-set.service.js";
import { resolveSkillIdsBySlug } from "../../modules/skills/skill.service.js";
import { CORS_HEADERS, paramsOf, queryOf, replyWithError, requireOpenApiUser } from "./helpers.js";
/** 技能集 REST 接口。控制台走 tRPC，这里给 OpenAPI 与外部客户端。 */
export function registerSkillSetRoutes(app: FastifyInstance) {
  app.get("/api/openapi/skill-sets", async (req, reply) => {
    const user = await requireOpenApiUser(req, reply, "list_skill_sets");
    if (!user) return reply;
    const q = queryOf(req);
    const data = await listSkillSets(user.id, {
      current: Number(q.current ?? 1),
      pageSize: Number(q.pageSize ?? 20),
      name: q.query,
    });
    return reply.headers(CORS_HEADERS).send(data);
  });

  app.post("/api/openapi/skill-sets", async (req, reply) => {
    const user = await requireOpenApiUser(req, reply, "create_skill_set");
    if (!user) return reply;
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const created = await createSkillSet(user.id, body);
      return reply.code(201).headers(CORS_HEADERS).send(created);
    } catch (error) {
      return replyWithError(reply, error);
    }
  });

  app.get("/api/openapi/skill-sets/icons", async (req, reply) => {
    const user = await requireOpenApiUser(req, reply, "list_skill_sets");
    if (!user) return reply;
    const q = queryOf(req);
    const list = await listSkillSetIcons(user.id, (q.ids ?? "").split(","));
    return reply.headers(CORS_HEADERS).send({ list });
  });

  app.get("/api/openapi/skill-sets/:id", async (req, reply) => {
    const user = await requireOpenApiUser(req, reply, "get_skill_set");
    if (!user) return reply;
    const { id } = paramsOf<{ id: string }>(req);
    try {
      return reply.headers(CORS_HEADERS).send(await getSkillSetDetail(user.id, id));
    } catch (error) {
      return replyWithError(reply, error);
    }
  });

  app.put("/api/openapi/skill-sets/:id", async (req, reply) => {
    const user = await requireOpenApiUser(req, reply, "update_skill_set");
    if (!user) return reply;
    const { id } = paramsOf<{ id: string }>(req);
    try {
      const body = { ...((req.body ?? {}) as Record<string, unknown>) };
      if ("skillIds" in body) delete body.skillIds;
      if (Array.isArray(body.skillSlugs)) {
        const slugs = body.skillSlugs.filter((item): item is string => typeof item === "string");
        body.skillIds = await resolveSkillIdsBySlug(user.id, slugs);
        delete body.skillSlugs;
      }
      return reply.headers(CORS_HEADERS).send(await updateSkillSet(user.id, id, body));
    } catch (error) {
      return replyWithError(reply, error);
    }
  });

  app.delete("/api/openapi/skill-sets/:id", async (req, reply) => {
    const user = await requireOpenApiUser(req, reply, "delete_skill_set");
    if (!user) return reply;
    const { id } = paramsOf<{ id: string }>(req);
    try {
      await deleteSkillSet(user.id, id);
      return reply.headers(CORS_HEADERS).send({ ok: true });
    } catch (error) {
      return replyWithError(reply, error);
    }
  });

  app.patch("/api/openapi/skill-sets/:id/skills", async (req, reply) => {
    const user = await requireOpenApiUser(req, reply, "change_skill_set_skills");
    if (!user) return reply;
    const { id } = paramsOf<{ id: string }>(req);
    try {
      const body = (req.body ?? {}) as { add?: unknown; remove?: unknown };
      const add = Array.isArray(body.add)
        ? body.add.filter((item): item is string => typeof item === "string")
        : [];
      const remove = Array.isArray(body.remove)
        ? body.remove.filter((item): item is string => typeof item === "string")
        : [];
      return reply.headers(CORS_HEADERS).send(
        await changeSkillSetSkills(user.id, id, {
          add: await resolveSkillIdsBySlug(user.id, add),
          remove: await resolveSkillIdsBySlug(user.id, remove),
        })
      );
    } catch (error) {
      return replyWithError(reply, error);
    }
  });
}
