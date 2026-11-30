import { defineConfig } from "vite";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { fumadocsMdx } from "fumadocs-mdx/vite";
// @ts-expect-error Repository tooling is JavaScript, executed only by Vite.
import { pages, prepareDocs } from "../scripts/docs-content.mjs";
import path from "node:path";

export default defineConfig({
  plugins: [
    {
      name: "repository-guides",
      buildStart() {
        prepareDocs();
      },
      configureServer(server) {
        const files = pages.map((page: { source: string }) =>
          path.resolve("..", page.source),
        );
        server.watcher.add(files);
        server.watcher.on("change", (file) => {
          if (files.includes(file)) {
            prepareDocs();
            // The generated directory is hidden; explicitly invalidate compiled guides.
            server.moduleGraph.invalidateAll();
            server.ws.send({ type: "full-reload" });
          }
        });
      },
    },
    fumadocsMdx({ index: false }),
    tailwindcss(),
    reactRouter(),
  ],
  server: { host: "127.0.0.1", port: 5174, strictPort: true },
});
