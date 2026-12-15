import type { FastifyReply, FastifyRequest } from "fastify";
import type { AuthUser } from "@skill-manage/shared";
import { extractBearerToken, getCurrentUser } from "../../modules/auth/auth.service.js";
import { noteApiTokenUse, resolvePatActor } from "../../modules/tokens/token.service.js";
import { isAppError, SkillError } from "../../shared/errors.js";

/** 对外 REST 接口的 CORS。 */
export const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, PUT, PATCH, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "Authorization, Content-Type, Accept",
};

/** 统一错误响应体。 */
export function openApiError(reply: FastifyReply, message: string, status = 400) {
  return reply
    .code(status as 400)
    .headers(CORS_HEADERS)
    .send({ message });
}

/**
 * 解析 OpenAPI 调用方。
 * 登录会话可用全部接口；个人访问令牌只能调用已授权的操作。
 */
export async function requireOpenApiUser(
  req: FastifyRequest,
  reply: FastifyReply,
  operation: string
): Promise<AuthUser | null> {
  const user = await getCurrentUser({ headers: req.headers });
  if (user) return user;

  const header = req.headers.authorization;
  const secret = extractBearerToken(Array.isArray(header) ? header[0] : header);
  const pat = secret ? await resolvePatActor(secret) : null;
  if (!pat) {
    openApiError(reply, "未登录", 401);
    return null;
  }
  if (!pat.permissions.includes(operation)) {
    openApiError(reply, "缺少操作权限", 403);
    return null;
  }
  if (secret) noteApiTokenUse(secret);
  return pat.user;
}

/** 把业务错误转成 { message } + 状态码；未知错误继续向上抛。 */
export function replyWithError(reply: FastifyReply, error: unknown) {
  if (isAppError(error)) {
    return openApiError(reply, error.message, error.status);
  }
  throw error;
}

/** 技能集 ID 列表：支持数组或逗号分隔字符串。 */
export function skillSetIdsFrom(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) {
    if (!value.every((item) => typeof item === "string")) {
      throw new SkillError("技能集参数无效");
    }
    return (value as string[]).map((item) => item.trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  throw new SkillError("技能集参数无效");
}

/** 读取 query 参数。 */
export function queryOf(req: FastifyRequest) {
  return req.query as Record<string, string | undefined>;
}

/** 读取 path 参数。 */
export function paramsOf<T>(req: FastifyRequest): T {
  return req.params as T;
}
