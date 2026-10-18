import { Prisma } from "@prisma/client";
import { languageCatalog } from "../src/constants/languageCatalog";
import { problemFixtures } from "../src/constants/problemFixtures";

async function seedLanguageCatalog(prisma: Prisma.TransactionClient, production: boolean) {
  const languageByKey = new Map<string, Awaited<ReturnType<typeof prisma.language.upsert>>>();
  const defaultVersionByKey = new Map<string, Awaited<ReturnType<typeof prisma.languageVersion.upsert>>>();

  for (const languageSeed of languageCatalog) {
    if (production && !["c", "cpp", "java", "python", "javascript"].includes(languageSeed.key)) continue;
    const language = await prisma.language.upsert({
      where: { key: languageSeed.key },
      update: {
        displayName: languageSeed.displayName,
        monacoId: languageSeed.monacoId,
        fileExtension: languageSeed.fileExtension,
        category: languageSeed.category,
        isCompiled: languageSeed.isCompiled,
        sortOrder: languageSeed.sortOrder
      },
      create: {
        key: languageSeed.key,
        displayName: languageSeed.displayName,
        monacoId: languageSeed.monacoId,
        fileExtension: languageSeed.fileExtension,
        category: languageSeed.category,
        isActive: true,
        isCompiled: languageSeed.isCompiled,
        sortOrder: languageSeed.sortOrder
      }
    });
    languageByKey.set(language.key, language);

    for (const original of languageSeed.versions) {
      const versionSeed =
        production && languageSeed.key === "javascript"
          ? { ...original, version: "Node.js 24", label: "JavaScript Node.js 24" }
          : original;
      if (versionSeed.isDefault) {
        await prisma.languageVersion.updateMany({ where: { languageId: language.id }, data: { isDefault: false } });
      }
      const version = await prisma.languageVersion.upsert({
        where: { languageId_version: { languageId: language.id, version: versionSeed.version } },
        update: {
          label: versionSeed.label,
          judge0Id: versionSeed.judge0Id ?? null,
          dockerImage: versionSeed.dockerImage ?? null,
          compileCommand: versionSeed.compileCommand ?? null,
          runCommand: versionSeed.runCommand ?? null,
          timeLimitMultiplier: versionSeed.timeLimitMultiplier ?? 1,
          memoryLimitMultiplier: versionSeed.memoryLimitMultiplier ?? 1,
          sourceFileName: versionSeed.sourceFileName,
          executableFileName: versionSeed.executableFileName ?? null,
          starterTemplate: versionSeed.starterTemplate,
          isDefault: versionSeed.isDefault ?? false,
          isActive: versionSeed.isActive ?? true
        },
        create: {
          languageId: language.id,
          version: versionSeed.version,
          label: versionSeed.label,
          judge0Id: versionSeed.judge0Id ?? null,
          dockerImage: versionSeed.dockerImage ?? null,
          compileCommand: versionSeed.compileCommand ?? null,
          runCommand: versionSeed.runCommand ?? null,
          timeLimitMultiplier: versionSeed.timeLimitMultiplier ?? 1,
          memoryLimitMultiplier: versionSeed.memoryLimitMultiplier ?? 1,
          sourceFileName: versionSeed.sourceFileName,
          executableFileName: versionSeed.executableFileName ?? null,
          starterTemplate: versionSeed.starterTemplate,
          isDefault: versionSeed.isDefault ?? false,
          isActive: versionSeed.isActive ?? true
        }
      });

      if (version.isDefault || !defaultVersionByKey.has(language.key)) {
        defaultVersionByKey.set(language.key, version);
      }

      if (production) {
        const data = { languageVersionId: version.id, executorType: "SANDBOX" as const };
        await prisma.executionProfile.upsert({
          where: { languageVersionId_executorType: data },
          create: { ...data, isActive: true },
          update: {}
        });
        continue;
      }
      await prisma.executionProfile.upsert({
        where: { languageVersionId_executorType: { languageVersionId: version.id, executorType: "MOCK" } },
        update: { isActive: true },
        create: { languageVersionId: version.id, executorType: "MOCK", isActive: true }
      });
      if (version.judge0Id) {
        await prisma.executionProfile.upsert({
          where: { languageVersionId_executorType: { languageVersionId: version.id, executorType: "JUDGE0" } },
          update: { judge0Id: version.judge0Id, isActive: true },
          create: { languageVersionId: version.id, executorType: "JUDGE0", judge0Id: version.judge0Id, isActive: true }
        });
      }
      if (version.dockerImage && (version.compileCommand || version.runCommand)) {
        await prisma.executionProfile.upsert({
          where: { languageVersionId_executorType: { languageVersionId: version.id, executorType: "DOCKER" } },
          update: {
            dockerImage: version.dockerImage,
            compileCommand: version.compileCommand,
            runCommand: version.runCommand,
            isActive: true
          },
          create: {
            languageVersionId: version.id,
            executorType: "DOCKER",
            dockerImage: version.dockerImage,
            compileCommand: version.compileCommand,
            runCommand: version.runCommand,
            isActive: true
          }
        });
      }
    }
  }

  return { languageByKey, defaultVersionByKey };
}

export async function seedCatalog(prisma: Prisma.TransactionClient, admin: { id: string }, production = false) {
  const { languageByKey, defaultVersionByKey } = await seedLanguageCatalog(prisma, production);
  const problemIds: string[] = [];
  const problemBySlug = new Map<string, { id: string; title: string }>();
  for (const fixture of problemFixtures) {
    if (production) {
      const existing = await prisma.problem.findUnique({ where: { slug: fixture.slug } });
      if (existing) {
        problemIds.push(existing.id);
        continue;
      }
    }
    const tags = await Promise.all(
      fixture.tags.map((name) => {
        const slug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        return prisma.tag.upsert({
          where: { slug },
          update: { name },
          create: { name, slug }
        });
      })
    );

    const problem = await prisma.problem.upsert({
      where: { slug: fixture.slug },
      update: {
        title: fixture.title,
        difficulty: fixture.difficulty,
        description: fixture.description,
        constraints: fixture.constraints,
        inputFormat: fixture.inputFormat,
        outputFormat: fixture.outputFormat,
        starterCode: fixture.starterCode as unknown as Prisma.InputJsonValue,
        visibility: "PUBLIC",
        timeLimitMs: 2000,
        memoryLimitMb: 256
      },
      create: {
        slug: fixture.slug,
        title: fixture.title,
        difficulty: fixture.difficulty,
        description: fixture.description,
        constraints: fixture.constraints,
        inputFormat: fixture.inputFormat,
        outputFormat: fixture.outputFormat,
        starterCode: fixture.starterCode as unknown as Prisma.InputJsonValue,
        visibility: "PUBLIC",
        timeLimitMs: 2000,
        memoryLimitMb: 256,
        createdById: admin.id
      }
    });
    problemIds.push(problem.id);
    problemBySlug.set(fixture.slug, { id: problem.id, title: problem.title });

    await prisma.problemTag.deleteMany({ where: { problemId: problem.id } });
    await prisma.problemTag.createMany({
      data: tags.map((tag) => ({ problemId: problem.id, tagId: tag.id })),
      skipDuplicates: true
    });

    await prisma.testCase.deleteMany({ where: { problemId: problem.id } });
    const testCases = [
      ...fixture.sampleCases.map((testCase) => ({ ...testCase, isSample: true })),
      ...fixture.hiddenCases.map((testCase) => ({ ...testCase, isSample: false }))
    ];
    await prisma.testCase.createMany({
      data: testCases.map((testCase, index) => ({
        problemId: problem.id,
        input: testCase.input,
        expectedOutput: testCase.expectedOutput,
        isSample: testCase.isSample,
        isStrict: true,
        explanation:
          "explanation" in testCase && typeof testCase.explanation === "string" ? testCase.explanation : null,
        order: index + 1
      }))
    });

    await prisma.editorial.upsert({
      where: { problemId: problem.id },
      update: {
        title: `${fixture.title} Editorial`,
        content: fixture.editorial,
        authorId: admin.id,
        isPublished: true,
        publishedAt: new Date()
      },
      create: {
        problemId: problem.id,
        title: `${fixture.title} Editorial`,
        content: fixture.editorial,
        authorId: admin.id,
        isPublished: true,
        publishedAt: new Date()
      }
    });

    for (const [languageKey, language] of languageByKey.entries()) {
      const version = defaultVersionByKey.get(languageKey);
      if (!version) continue;
      await prisma.problemLanguage.upsert({
        where: { problemId_languageId: { problemId: problem.id, languageId: language.id } },
        update: { languageVersionId: version.id, isEnabled: true },
        create: { problemId: problem.id, languageId: language.id, languageVersionId: version.id, isEnabled: true }
      });
      const starterCode = version.starterTemplate ?? "";
      const existingStarter = await prisma.problemStarterCode.findFirst({
        where: { problemId: problem.id, languageId: language.id, languageVersionId: version.id }
      });
      if (existingStarter) {
        await prisma.problemStarterCode.update({ where: { id: existingStarter.id }, data: { code: starterCode } });
      } else {
        await prisma.problemStarterCode.create({
          data: { problemId: problem.id, languageId: language.id, languageVersionId: version.id, code: starterCode }
        });
      }
    }
  }

  return { languageByKey, defaultVersionByKey, problemIds, problemBySlug };
}
