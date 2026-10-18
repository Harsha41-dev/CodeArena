import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { seedCatalog } from "./catalog";
const db = new PrismaClient();
async function initialize() {
  await db.$transaction(
    async (tx) => {
      const email = "catalog@example.invalid";
      const owner = await tx.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          username: "codearena_catalog",
          displayName: "CodeArena",
          passwordHash: randomBytes(48).toString("hex"),
          status: "INACTIVE",
          role: "USER"
        }
      });
      const { problemIds } = await seedCatalog(tx, owner, true);
      const slug = "starter-contest";
      if (!(await tx.contest.findUnique({ where: { slug } }))) {
        const contest = await tx.contest.create({
          data: {
            slug,
            title: "CodeArena Starter Contest",
            description: "Solve three warm-up problems and compare your score.",
            startTime: new Date(Date.now() - 60000),
            endTime: new Date(Date.now() + 30 * 86400000),
            status: "LIVE",
            visibility: "PUBLIC",
            createdById: owner.id
          }
        });
        await tx.contestProblem.createMany({
          data: problemIds
            .slice(0, 3)
            .map((problemId, i) => ({ contestId: contest.id, problemId, order: i + 1, points: 100 }))
        });
      }
    },
    { timeout: 90000 }
  );
}
initialize()
  .catch((e) => {
    console.error("Catalog initialization failed", e.code ?? e.name);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
