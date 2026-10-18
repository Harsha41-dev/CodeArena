const { execFileSync } = require("node:child_process");
if (process.env.VERCEL_ENV === "production") {
  if (!process.env.DATABASE_URL_UNPOOLED) throw Error("Missing direct Neon connection");
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
  execFileSync("npm", ["run", "db:migrate:deploy"], { stdio: "inherit" });
  execFileSync(process.execPath, ["apps/api/dist/prisma/production.js"], { stdio: "inherit" });
}
