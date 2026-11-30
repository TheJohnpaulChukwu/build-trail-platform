import { authConfig } from "./src/infrastructure/auth/config.js";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL(".", import.meta.url));
  const env = loadEnv(mode, root, "VITE_PUBLIC_");
  if (
    (env.VITE_PUBLIC_SUPABASE_URL ||
      env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY) &&
    !authConfig(
      env.VITE_PUBLIC_SUPABASE_URL,
      env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    )
  )
    throw new Error(
      "Invalid public authentication configuration. Use a public project URL and anon/publishable key; never an administrative secret.",
    );
  return {
    root,
    plugins: [react()],
    // Only index.html and its browser imports are bundled. Never expose process.env.
    publicDir: false,
    envPrefix: "VITE_PUBLIC_",
    build: { outDir: "../dist/web", emptyOutDir: true },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: { "/api": "http://127.0.0.1:3001" },
    },
    preview: {
      host: "127.0.0.1",
      port: 4173,
      strictPort: true,
      proxy: { "/api": "http://127.0.0.1:3001" },
    },
  };
});
