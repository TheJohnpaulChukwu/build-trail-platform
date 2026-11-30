import { createServer } from "node:http";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createApplicationHandler } from "../../src/composition.js";
import { loadServerConfig } from "../../src/config.js";
/** Real local HTTP plus Data API transport for frontend study helper integration. */
export async function studyHttp(client: SupabaseClient) {
  const url = process.env.TEST_SUPABASE_URL!,
    key = process.env.TEST_SUPABASE_ANON_KEY!;
  if (
    !url ||
    !key ||
    !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
  )
    throw Error("Local integration runner required");
  const server = createServer(
    createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        SUPABASE_URL: url,
        SUPABASE_PUBLISHABLE_KEY: key,
        APP_ORIGIN: "http://localhost:5173",
        RELEASE: "test",
        REQUEST_TIMEOUT_MS: "5000",
      }),
      fetch,
      () => {},
    ),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No server");
  const base = `http://127.0.0.1:${address.port}`;
  return {
    base,
    request: async (_id: string, path: string, init?: RequestInit) =>
      fetch(path.startsWith("/rpc/") ? `${url}/rest/v1${path}` : base + path, {
        ...init,
        headers: {
          ...Object.fromEntries(new Headers(init?.headers)),
          apikey: key,
          Authorization: `Bearer ${(await client.auth.getSession()).data.session!.access_token}`,
        },
      }),
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
