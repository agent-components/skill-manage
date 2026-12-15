import { config } from "dotenv";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { createId } from "@paralleldrive/cuid2";
import { prisma } from "../infra/prisma.js";

config({ path: resolve(process.cwd(), "../../.env") });

const account = "admin";
const password = "123456";
const hashed = createHash("sha256").update(password).digest("hex");

const existing = await prisma.user.findUnique({ where: { account } });
if (existing) {
  console.log("exists");
} else {
  await prisma.user.create({
    data: {
      id: createId(),
      account,
      password: hashed,
      displayName: "管理员",
      role: "ADMIN",
      status: "ACTIVE",
      updatedAt: new Date(),
    },
  });
  console.log("created");
}

await prisma.$disconnect();
