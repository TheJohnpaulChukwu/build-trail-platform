import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  test: {
    // Integration fixtures mutate singleton issuer/owner state; files must not overlap.
    fileParallelism: false,
    include: [
      "backend/tests/unit/**/*.test.ts",
      "backend/tests/integration/**/*.test.ts",
    ],
    testTimeout: 15000,
    hookTimeout: 30000,
    coverage: {
      provider: "v8",
      include: ["backend/src/**/*.ts", "shared/contracts/**/*.ts"],
      exclude: ["shared/contracts/database.types.ts"],
      reporter: ["text", "json-summary", "html"],
      thresholds: {
        perFile: true,
        statements: 80,
        lines: 80,
        branches: 60,
        functions: 80,
      },
    },
  },
});
