import { mkdir, readFile, writeFile, cp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

function httpsOrigin(value) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.origin !== value ||
    url.username ||
    url.password
  )
    throw new Error("Expected an exact HTTPS origin");
  return value;
}

/** API routing precedes static lookup and SPA fallback, including unknown API paths. */
export function hostingRoutes(supabaseUrl) {
  httpsOrigin(supabaseUrl);
  return [
    {
      src: "/(.*)",
      headers: {
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        "Strict-Transport-Security": "max-age=31536000",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Content-Security-Policy": `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' ${supabaseUrl}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`,
      },
      continue: true,
    },
    { src: "^/api(?:/.*)?$", dest: "/api" },
    {
      src: "/assets/(.*)",
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
      continue: true,
    },
    { handle: "filesystem" },
    { src: "/assets/(.*)", status: 404 },
    {
      src: "/(.*)",
      dest: "/index.html",
      headers: { "Cache-Control": "no-cache" },
    },
  ];
}

async function main() {
  const [manifestPath] = process.argv.slice(2);
  if (!manifestPath || process.argv.length !== 3)
    throw new Error("Usage: npm run build:hosting -- <hosting.json>");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  httpsOrigin(manifest.appOrigin);
  httpsOrigin(manifest.supabaseUrl);
  if (
    !["staging", "production"].includes(manifest.environment) ||
    typeof manifest.release !== "string" ||
    !/^[A-Za-z0-9._-]{1,100}$/.test(manifest.release) ||
    manifest.region !== "pdx1" ||
    process.env.VITE_PUBLIC_SUPABASE_URL !== manifest.supabaseUrl ||
    !process.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  )
    throw new Error(
      "Hosting manifest and public build configuration must match",
    );
  const { loadServerConfig } = await import("../dist/backend/src/config.js");
  // Validate the actual runtime boundary, including rejecting administrative keys.
  loadServerConfig({
    APP_ENV: manifest.environment,
    APP_ORIGIN: manifest.appOrigin,
    SUPABASE_URL: manifest.supabaseUrl,
    SUPABASE_PUBLISHABLE_KEY: process.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    RELEASE: manifest.release,
    REQUEST_TIMEOUT_MS: "10000",
    BUILDTRAIL_ASSETS_BUCKET: "course-assets",
  });
  const output = resolve(".vercel/output");
  await rm(output, { recursive: true, force: true });
  const functionRoot = resolve(output, "functions/api.func");
  await mkdir(functionRoot, { recursive: true });
  await cp("dist/web", resolve(output, "static"), { recursive: true });
  await build({
    entryPoints: ["backend/src/runtime.ts"],
    outfile: resolve(functionRoot, "handler.mjs"),
    bundle: true,
    platform: "node",
    target: "node24",
    format: "esm",
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
  });
  const json = (value) => JSON.stringify(value, null, 2) + "\n";
  await writeFile(
    resolve(functionRoot, ".vc-config.json"),
    json({
      runtime: "nodejs24.x",
      handler: "handler.mjs",
      launcherType: "Nodejs",
      maxDuration: 60,
      regions: [manifest.region],
      supportsResponseStreaming: true,
      environment: {
        APP_ENV: manifest.environment,
        APP_ORIGIN: manifest.appOrigin,
        SUPABASE_URL: manifest.supabaseUrl,
        SUPABASE_PUBLISHABLE_KEY:
          process.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        RELEASE: manifest.release,
        REQUEST_TIMEOUT_MS: "10000",
        BUILDTRAIL_ASSETS_BUCKET: "course-assets",
      },
    }),
  );
  await writeFile(
    resolve(output, "config.json"),
    json({ version: 3, routes: hostingRoutes(manifest.supabaseUrl) }),
  );
  console.log(
    "Prepared local Vercel build output. Nothing uploaded or deployed.",
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    console.error(
      "Hosting packaging failed. Check the manifest, public build configuration and asset integrity.",
    );
    process.exitCode = 1;
  });
}
