import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { AuthUser } from "@skill-manage/shared";
import {
  createSkillSet,
  deleteSkillSet,
  listSkillSets,
  updateSkillSet,
} from "../modules/skill-sets/skill-set.service.js";
import {
  deleteSkill,
  listSkillVersionFiles,
  listSkills,
  readSkillFile,
  resolveSkillIdsBySlug,
  resolveSkillRef,
  resolveSkillVersionForDownload,
  updateSkill,
  uploadSkillPackage,
  zipBufferFromBase64,
} from "../modules/skills/skill.service.js";
import {
  createSkillDownloadLink,
  downloadLinkTtlMs,
} from "../modules/skills/download-link.service.js";
import { mcpDownloadDescription } from "./document.js";
import {
  createSkillSetTool,
  deleteSkillSetTool,
  deleteSkillTool,
  downloadSkillTool,
  listSkillFilesTool,
  listSkillsTool,
  listSkillSetsTool,
  readSkillTool,
  updateSkillSetTool,
  updateSkillTool,
  uploadSkillTool,
} from "../shared/tool-definitions.js";
import { isAppError } from "../shared/errors.js";

export type McpRequestContext = {
  user: AuthUser;
  /** 拼接下载绝对链接用，如 https://example.com */
  baseUrl: string;
  /** null 表示登录会话；访问令牌只暴露已授权的工具。 */
  permissions: readonly string[] | null;
};

function textResult(data: unknown): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

function toolError(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

/** 业务错误转成工具错误；未知错误继续向上抛。 */
function toolCatch(error: unknown): CallToolResult {
  if (isAppError(error)) return toolError(error.message);
  throw error;
}

function splitSlugs(raw: string | undefined) {
  if (!raw?.trim()) return [];
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function definedBody(input: object) {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
const DESTRUCTIVE = { readOnlyHint: false, destructiveHint: true, openWorldHint: false } as const;

export function registerSkillTools(server: McpServer, ctx: McpRequestContext) {
  const allow = (name: string) => !ctx.permissions || ctx.permissions.includes(name);

  if (allow(listSkillsTool.name))
  server.registerTool(
    listSkillsTool.name,
    {
      title: listSkillsTool.title,
      description: listSkillsTool.description,
      inputSchema: listSkillsTool.params,
      annotations: READ_ONLY,
    },
    async ({ query, skillSet, current, pageSize }) => {
      try {
        const data = await listSkills(
          ctx.user.id,
          { current, pageSize, name: query },
          splitSlugs(skillSet)
        );
        return textResult(data);
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(listSkillSetsTool.name))
  server.registerTool(
    listSkillSetsTool.name,
    {
      title: listSkillSetsTool.title,
      description: listSkillSetsTool.description,
      inputSchema: listSkillSetsTool.params,
      annotations: READ_ONLY,
    },
    async ({ query, current, pageSize }) => {
      try {
        return textResult(await listSkillSets(ctx.user.id, { current, pageSize, name: query }));
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(readSkillTool.name))
  server.registerTool(
    readSkillTool.name,
    {
      title: readSkillTool.title,
      description: readSkillTool.description,
      inputSchema: readSkillTool.params,
      annotations: READ_ONLY,
    },
    async ({ skill, path }) => {
      try {
        const target = await resolveSkillRef(ctx.user.id, skill);
        const file = await readSkillFile(ctx.user.id, target.id, path ?? null);
        return textResult(file.content);
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(listSkillFilesTool.name))
  server.registerTool(
    listSkillFilesTool.name,
    {
      title: listSkillFilesTool.title,
      description: listSkillFilesTool.description,
      inputSchema: listSkillFilesTool.params,
      annotations: READ_ONLY,
    },
    async ({ skill }) => {
      try {
        const target = await resolveSkillRef(ctx.user.id, skill);
        return textResult(await listSkillVersionFiles(ctx.user.id, target.id));
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(downloadSkillTool.name))
  server.registerTool(
    downloadSkillTool.name,
    {
      title: downloadSkillTool.title,
      description: mcpDownloadDescription(),
      inputSchema: downloadSkillTool.params,
      annotations: READ_ONLY,
    },
    async ({ skill, version }) => {
      try {
        const { skill: target, version: ver } = await resolveSkillVersionForDownload(
          ctx.user.id,
          skill,
          version ?? null
        );
        const link = await createSkillDownloadLink({
          versionId: ver.id,
          createdBy: ctx.user.id,
        });
        return textResult({
          slug: target.slug,
          version: ver.version,
          filename: `${target.slug}-${ver.version}.zip`,
          mimeType: "application/zip",
          url: `${ctx.baseUrl}/api/d/${link.token}`,
          method: "GET",
          expiresAt: link.expiresAt.toISOString(),
          ttlSeconds: Math.round(downloadLinkTtlMs() / 1000),
          note: "短链无需鉴权，过期自动失效，请自行下载并解压。",
        });
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(createSkillSetTool.name))
  server.registerTool(
    createSkillSetTool.name,
    {
      title: createSkillSetTool.title,
      description: createSkillSetTool.description,
      inputSchema: createSkillSetTool.params,
      annotations: WRITE,
    },
    async (input) => {
      try {
        return textResult(await createSkillSet(ctx.user.id, definedBody(input)));
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(updateSkillSetTool.name))
  server.registerTool(
    updateSkillSetTool.name,
    {
      title: updateSkillSetTool.title,
      description: updateSkillSetTool.description,
      inputSchema: updateSkillSetTool.params,
      annotations: WRITE,
    },
    async ({ id, skillSlugs, ...rest }) => {
      try {
        const body = definedBody(rest);
        if (skillSlugs !== undefined) {
          body.skillIds = await resolveSkillIdsBySlug(ctx.user.id, skillSlugs);
        }
        return textResult(await updateSkillSet(ctx.user.id, id, body));
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(deleteSkillSetTool.name))
  server.registerTool(
    deleteSkillSetTool.name,
    {
      title: deleteSkillSetTool.title,
      description: deleteSkillSetTool.description,
      inputSchema: deleteSkillSetTool.params,
      annotations: DESTRUCTIVE,
    },
    async ({ id }) => {
      try {
        await deleteSkillSet(ctx.user.id, id);
        return textResult({ ok: true });
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(uploadSkillTool.name))
  server.registerTool(
    uploadSkillTool.name,
    {
      title: uploadSkillTool.title,
      description: uploadSkillTool.description,
      inputSchema: uploadSkillTool.params,
      annotations: WRITE,
    },
    async ({ filename, zipBase64, skillSetIds }) => {
      try {
        const zipBuffer = zipBufferFromBase64(zipBase64);
        if (!zipBuffer) return toolError("无效的 zipBase64");
        return textResult(
          await uploadSkillPackage(ctx.user.id, {
            zipBuffer,
            filename,
            skillSetIds,
            matchFilename: true,
          })
        );
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(updateSkillTool.name))
  server.registerTool(
    updateSkillTool.name,
    {
      title: updateSkillTool.title,
      description: updateSkillTool.description,
      inputSchema: updateSkillTool.params,
      annotations: WRITE,
    },
    async ({ skill, ...rest }) => {
      try {
        const target = await resolveSkillRef(ctx.user.id, skill);
        return textResult(await updateSkill(ctx.user.id, target.id, definedBody(rest)));
      } catch (error) {
        return toolCatch(error);
      }
    }
  );

  if (allow(deleteSkillTool.name))
  server.registerTool(
    deleteSkillTool.name,
    {
      title: deleteSkillTool.title,
      description: deleteSkillTool.description,
      inputSchema: deleteSkillTool.params,
      annotations: DESTRUCTIVE,
    },
    async ({ skill }) => {
      try {
        const target = await resolveSkillRef(ctx.user.id, skill);
        await deleteSkill(ctx.user.id, target.id);
        return textResult({ ok: true });
      } catch (error) {
        return toolCatch(error);
      }
    }
  );
}
