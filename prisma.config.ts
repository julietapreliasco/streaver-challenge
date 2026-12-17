import { defineConfig, env } from "prisma/config";

// Prisma 7 does not load .env by itself. Node's built-in loader avoids a dotenv dependency.
process.loadEnvFile();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
