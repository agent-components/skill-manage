import { config } from "../../config/env.js";
import { REST_TOOLS } from "../../shared/rest-tools.js";
import { TOOL_DEFINITIONS } from "../../shared/tool-definitions.js";

const skillSetRefSchema = {
  type: "object",
  required: ["id", "name", "slug"],
  properties: {
    id: { type: "string" },
    name: { type: "string" },
    slug: { type: "string" },
  },
} as const;

const skillListItemSchema = {
  type: "object",
  required: ["id", "slug", "displayName", "tags", "latestVersion", "versionCount", "skillSets"],
  properties: {
    id: { type: "string" },
    slug: { type: "string" },
    displayName: { type: "string" },
    summary: { type: ["string", "null"] },
    tags: { type: "array", items: { type: "string" } },
    icon: { type: ["string", "null"], description: "PNG data URL" },
    latestVersion: { type: ["string", "null"] },
    versionCount: { type: "integer" },
    skillSets: { type: "array", items: skillSetRefSchema },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
} as const;

const skillSetListItemSchema = {
  type: "object",
  required: ["id", "name", "slug", "skillCount"],
  properties: {
    id: { type: "string" },
    name: { type: "string" },
    slug: { type: "string" },
    description: { type: ["string", "null"] },
    icon: { type: ["string", "null"] },
    skillCount: { type: "integer" },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
} as const;

const pageSchema = (item: unknown) => ({
  type: "object",
  required: ["list", "total"],
  properties: {
    list: { type: "array", items: item },
    total: { type: "integer" },
  },
});

const errorSchema = {
  type: "object",
  required: ["message"],
  properties: {
    message: { type: "string" },
  },
} as const;

const okSchema = {
  type: "object",
  required: ["ok"],
  properties: { ok: { type: "boolean" } },
} as const;

type JsonSchema = {
  type?: string | string[];
  properties?: Record<string, unknown>;
  required?: string[];
  description?: string;
  items?: unknown;
  enum?: unknown[];
  format?: string;
};

function splitInput(path: string, schema: JsonSchema) {
  const pathNames = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1] ?? "");
  const properties = schema.properties ?? {};
  const required = new Set(schema.required ?? []);
  const parameters = pathNames.map((name) => ({
    name,
    in: "path" as const,
    required: true,
    schema: (properties[name] as JsonSchema | undefined) ?? { type: "string" },
  }));
  const restProperties: Record<string, unknown> = {};
  const restRequired: string[] = [];
  for (const [key, value] of Object.entries(properties)) {
    if (pathNames.includes(key)) continue;
    restProperties[key] = value;
    if (required.has(key)) restRequired.push(key);
  }
  return {
    parameters,
    rest: {
      type: "object" as const,
      properties: restProperties,
      ...(restRequired.length > 0 ? { required: restRequired } : {}),
    },
    hasRest: Object.keys(restProperties).length > 0,
  };
}

const titles = new Map<string, string>(TOOL_DEFINITIONS.map((tool) => [tool.name, tool.title]));

const tagsFor: Record<string, string> = {
  list_skill_sets: "skill-sets",
  create_skill_set: "skill-sets",
  update_skill_set: "skill-sets",
  delete_skill_set: "skill-sets",
  list_skills: "skills",
  upload_skill: "skills",
  update_skill: "skills",
  read_skill: "skills",
  list_skill_files: "skills",
  download_skill: "skills",
  delete_skill: "skills",
};

function jsonResponse(description: string, schema: unknown) {
  return {
    description,
    content: { "application/json": { schema } },
  };
}

function responseFor(name: string) {
  if (name === "list_skills") return jsonResponse("技能分页", pageSchema(skillListItemSchema));
  if (name === "list_skill_sets")
    return jsonResponse("技能集分页", pageSchema(skillSetListItemSchema));
  if (name === "create_skill_set" || name === "update_skill_set") {
    return jsonResponse("技能集", skillSetListItemSchema);
  }
  if (name === "delete_skill" || name === "delete_skill_set")
    return jsonResponse("已删除", okSchema);
  if (name === "upload_skill") {
    return jsonResponse("上传结果", {
      type: "object",
      required: ["id", "slug", "displayName", "version", "versionId", "fileCount", "action"],
      properties: {
        id: { type: "string" },
        slug: { type: "string" },
        displayName: { type: "string" },
        summary: { type: ["string", "null"] },
        tags: { type: "array", items: { type: "string" } },
        version: { type: "string" },
        versionId: { type: "string" },
        fileCount: { type: "integer" },
        action: { type: "string", enum: ["create", "update"] },
      },
    });
  }
  if (name === "read_skill") {
    return jsonResponse("文本文件", {
      type: "object",
      required: ["id", "slug", "displayName", "version", "path", "content"],
      properties: {
        id: { type: "string" },
        slug: { type: "string" },
        displayName: { type: "string" },
        version: { type: "string" },
        path: { type: "string" },
        content: { type: "string" },
      },
    });
  }
  if (name === "list_skill_files") {
    return jsonResponse("包内文件", {
      type: "object",
      required: ["version", "files"],
      properties: {
        version: { type: "string" },
        files: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "filePath", "fileSize", "sha256"],
            properties: {
              id: { type: "string" },
              filePath: { type: "string" },
              fileSize: { type: "string", description: "字节数，十进制字符串" },
              contentType: { type: ["string", "null"] },
              sha256: { type: "string" },
            },
          },
        },
      },
    });
  }
  if (name === "update_skill") return jsonResponse("技能", skillListItemSchema);
  if (name === "download_skill") {
    return {
      description: "zip 字节",
      content: {
        "application/zip": { schema: { type: "string", format: "binary" } },
      },
    };
  }
  return jsonResponse("成功", { type: "object" });
}

function errorResponses() {
  return {
    "400": jsonResponse("参数或业务错误", errorSchema),
    "401": jsonResponse("未登录或令牌无效", errorSchema),
    "404": jsonResponse("资源不存在", errorSchema),
  };
}

function bearerOperation(operation: Record<string, unknown>) {
  return {
    security: [{ bearerAuth: [] }],
    ...operation,
    responses: {
      ...(operation.responses as Record<string, unknown>),
      ...errorResponses(),
    },
  };
}

/** 由工具清单生成 OpenAPI 3.1 文档，避免和 REST 路由各写一份。 */
export function openApiDocument(origin: string) {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const tool of REST_TOOLS) {
    const method = tool.method.toLowerCase();
    const split = splitInput(tool.path, tool.inputSchema);
    const operation: Record<string, unknown> = {
      operationId: tool.name,
      summary: titles.get(tool.name) ?? tool.description,
      description:
        tool.name === "download_skill"
          ? `直接返回 zip 字节。MCP 不走这条接口，而是签发 ${config.downloadLinkTtlSeconds} 秒有效的 GET /api/d/{token}。`
          : tool.name === "upload_skill"
            ? `${tool.description} 正文是 JSON，zip 放在 zipBase64。也可改用 multipart，字段名为 file 或 zip。`
            : tool.description,
      tags: [tagsFor[tool.name] ?? "skills"],
      responses: { "200": responseFor(tool.name) },
    };
    if (tool.name === "upload_skill" || tool.name === "create_skill_set") {
      operation.responses = { "201": responseFor(tool.name) };
    }

    if (split.parameters.length > 0) operation.parameters = split.parameters;

    if (split.hasRest) {
      if (method === "get" || method === "delete") {
        const query = Object.entries(split.rest.properties).map(([name, schema]) => ({
          name,
          in: "query",
          required: split.rest.required?.includes(name) ?? false,
          schema,
        }));
        operation.parameters = [...((operation.parameters as unknown[]) ?? []), ...query];
      } else {
        operation.requestBody = {
          required: (split.rest.required?.length ?? 0) > 0,
          content: { "application/json": { schema: split.rest } },
        };
      }
    }

    const bucket = paths[tool.path] ?? {};
    bucket[method] = bearerOperation(operation);
    paths[tool.path] = bucket;
  }

  addOperation(paths, "/api/openapi/skills/{skill}/detail", "get", {
    operationId: "get_skill",
    summary: "技能详情",
    description: "读取技能元数据，不含文件内容。",
    tags: ["skills"],
    parameters: [{ name: "skill", in: "path", required: true, schema: { type: "string" } }],
    responses: { "200": jsonResponse("技能详情", skillListItemSchema) },
  });

  addOperation(paths, "/api/openapi/skill-sets/{id}", "get", {
    operationId: "get_skill_set",
    summary: "技能集详情",
    description: "读取技能集及其包含的技能。",
    tags: ["skill-sets"],
    parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
    responses: { "200": jsonResponse("技能集详情", skillSetListItemSchema) },
  });

  addOperation(paths, "/api/openapi/skill-sets/{id}/skills", "patch", {
    operationId: "change_skill_set_skills",
    summary: "增减技能集成员",
    description: "按 add / remove 调整技能集里的技能，技能本身会保留。",
    tags: ["skill-sets"],
    parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            properties: {
              add: { type: "array", items: { type: "string" }, description: "要加入的技能 slug" },
              remove: {
                type: "array",
                items: { type: "string" },
                description: "要移出的技能 slug",
              },
            },
          },
        },
      },
    },
    responses: {
      "200": jsonResponse("成员变更结果", {
        type: "object",
        required: ["skills"],
        properties: { skills: { type: "array", items: { type: "object" } } },
      }),
    },
  });

  addOperation(paths, "/api/d/{token}", "get", {
    operationId: "download_skill_link",
    summary: "凭临时链接下载",
    description: "使用 download_skill 签发的 token 下载 zip。无需登录，过期后失效。",
    tags: ["skills"],
    security: [],
    parameters: [
      {
        name: "token",
        in: "path",
        required: true,
        schema: { type: "string", description: "download_skill 返回的临时 token" },
      },
    ],
    responses: {
      "200": {
        description: "zip 字节",
        content: { "application/zip": { schema: { type: "string", format: "binary" } } },
      },
      "410": jsonResponse("链接无效或已过期", errorSchema),
    },
  });

  addSquarePaths(paths);

  return {
    openapi: "3.1.0",
    info: {
      title: "技能管理 OpenAPI",
      version: "0.1.0",
      description: [
        "当前账号的技能与技能集接口。",
        "认证使用 Authorization: Bearer <登录会话或个人访问令牌>。访问令牌只能调用已授权的操作。",
        "阅读技能默认取最新版本的文本文件。下载整包时，OpenAPI 直接返回 zip；MCP 只签发临时地址。",
        "技能广场接口读取上游 SkillHub，导入后写入当前账号的技能库。",
      ].join("\n"),
    },
    servers: [{ url: origin }],
    tags: [
      { name: "skills", description: "个人技能" },
      { name: "skill-sets", description: "技能集" },
      { name: "skill-square", description: "技能广场" },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "登录会话或个人访问令牌",
        },
      },
      schemas: {
        SkillListItem: skillListItemSchema,
        SkillSetListItem: skillSetListItemSchema,
        Error: errorSchema,
      },
    },
    paths,
  };
}

function addOperation(
  paths: Record<string, Record<string, unknown>>,
  path: string,
  method: string,
  operation: Record<string, unknown>
) {
  const bucket = paths[path] ?? {};
  const secured = operation.security ? operation : bearerOperation(operation);
  bucket[method] = secured;
  paths[path] = bucket;
}

function addSquarePaths(paths: Record<string, Record<string, unknown>>) {
  addOperation(paths, "/api/openapi/skill-square", "get", {
    operationId: "list_square_skills",
    summary: "浏览技能广场",
    description: "分页列出上游 SkillHub 的公开技能。",
    tags: ["skill-square"],
    parameters: [
      { name: "current", in: "query", schema: { type: "integer", description: "页码" } },
      { name: "pageSize", in: "query", schema: { type: "integer", description: "每页条数" } },
      { name: "name", in: "query", schema: { type: "string", description: "关键词" } },
      { name: "category", in: "query", schema: { type: "string", description: "分类" } },
      {
        name: "sortBy",
        in: "query",
        schema: {
          type: "string",
          description: "排序：score、downloads、updated_at、stars、installs",
        },
      },
    ],
    responses: { "200": jsonResponse("广场技能分页", pageSchema({ type: "object" })) },
  });

  addOperation(paths, "/api/openapi/skill-square/categories", "get", {
    operationId: "list_square_categories",
    summary: "技能广场分类",
    description: "列出上游可用分类。",
    tags: ["skill-square"],
    responses: {
      "200": jsonResponse("分类", {
        type: "object",
        required: ["list"],
        properties: {
          list: {
            type: "array",
            items: {
              type: "object",
              required: ["key", "name"],
              properties: { key: { type: "string" }, name: { type: "string" } },
            },
          },
        },
      }),
    },
  });

  addOperation(paths, "/api/openapi/skill-square/imports", "post", {
    operationId: "import_square_skill",
    summary: "导入广场技能",
    description: "把上游技能下载并写入当前账号的技能库。",
    tags: ["skill-square"],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["slug"],
            properties: {
              slug: { type: "string", description: "上游技能标识" },
              skillSetIds: {
                type: "array",
                items: { type: "string" },
                description: "导入后挂到这些技能集，可空",
              },
            },
          },
        },
      },
    },
    responses: { "201": responseFor("upload_skill") },
  });

  addOperation(paths, "/api/openapi/skill-square/{slug}", "get", {
    operationId: "get_square_skill",
    summary: "广场技能详情",
    description: "读取上游技能的公开信息。",
    tags: ["skill-square"],
    parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
    responses: { "200": jsonResponse("广场技能", { type: "object" }) },
  });

  addOperation(paths, "/api/openapi/skill-square/{slug}/files", "get", {
    operationId: "list_square_files",
    summary: "广场技能文件",
    description: "列出上游技能包内文件，不返回内容。",
    tags: ["skill-square"],
    parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
    responses: { "200": jsonResponse("文件列表", { type: "object" }) },
  });

  addOperation(paths, "/api/openapi/skill-square/{slug}/files/content", "get", {
    operationId: "read_square_file",
    summary: "阅读广场技能文件",
    description: "读取上游技能包内的文本文件，默认 SKILL.md。",
    tags: ["skill-square"],
    parameters: [
      { name: "slug", in: "path", required: true, schema: { type: "string" } },
      {
        name: "path",
        in: "query",
        schema: { type: "string", description: "包内相对路径，默认 SKILL.md" },
      },
    ],
    responses: { "200": jsonResponse("文本文件", { type: "object" }) },
  });
}
