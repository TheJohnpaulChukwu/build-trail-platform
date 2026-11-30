import js from "@eslint/js";
import tseslint from "typescript-eslint";
export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "docs-site/.generated/**",
      "docs-site/.react-router/**",
      "docs-site/.source/**",
      "coverage/**",
      "node_modules/**",
      "docs/specifications/**",
      "shared/contracts/database.types.ts",
      ".local/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["frontend/src/**/*.{ts,tsx}", "shared/contracts/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["**/backend/**", "**/database/**", "node:*", "pg"] },
      ],
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: { process: "readonly", console: "readonly", URL: "readonly" },
    },
  },
);
