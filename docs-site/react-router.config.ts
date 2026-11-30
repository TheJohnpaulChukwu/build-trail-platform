import type { Config } from "@react-router/dev/config";
export default {
  ssr: false,
  buildDirectory: "../dist/docs",
  prerender: [
    "/docs",
    "/docs/course-import",
    "/docs/architecture",
    "/docs/reading-api",
    "/docs/api-examples",
    "/docs/local-runtime",
  ],
} satisfies Config;
