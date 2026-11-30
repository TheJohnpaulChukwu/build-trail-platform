import { createClient } from "@supabase/supabase-js";
import type { AuthPort } from "../../features/auth/port.js";

/** Browser-only PKCE adapter. Never expose provider tokens or SDK payloads to feature components. */
export function createBrowserAuth(
  config: { url: string; key: string },
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
): AuthPort {
  const client = createClient(config.url, config.key, {
    auth: {
      flowType: "pkce",
      ...(storage ? { storage } : {}),
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
      storageKey: `buildtrail.auth.${new URL(config.url).host}`,
    },
  });
  let completion: Promise<void> | undefined;
  return {
    subscribe(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) =>
        listener(session?.access_token ?? null),
      );
      return () => data.subscription.unsubscribe();
    },
    async signIn(provider) {
      // Stay in the app when a local/hosted provider is disabled instead of navigating to a raw Auth error page.
      const response = await fetch(`${config.url}/auth/v1/settings`, {
        headers: { apikey: config.key },
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      const settings: unknown = response.ok ? await response.json() : null;
      if (
        !settings ||
        typeof settings !== "object" ||
        !("external" in settings) ||
        !settings.external ||
        typeof settings.external !== "object" ||
        !(provider in settings.external) ||
        (settings.external as Record<string, unknown>)[provider] !== true
      )
        throw new Error("Sign-in provider unavailable");
      const { error } = await client.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw new Error("Unable to start sign-in");
    },
    complete(code, flowId) {
      // React StrictMode may subscribe twice; a PKCE code is exchanged only once per page.
      completion ??= (async () => {
        const { data, error } = await client.auth.exchangeCodeForSession(
          code,
          flowId ? { flowId } : undefined,
        );
        if (error || !data.session) throw new Error("Unable to finish sign-in");
      })();
      return completion;
    },
    async signOut() {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw new Error("Unable to sign out");
    },
  };
}
