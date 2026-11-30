import { afterAll, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { createBrowserAuth } from "../../../frontend/src/infrastructure/auth/supabase.js";
import { AccountContextSchema } from "../../../shared/contracts/identity.js";
import { sql } from "../helpers/local-database.js";
const url = process.env.TEST_SUPABASE_URL!;
const key = process.env.TEST_SUPABASE_ANON_KEY!;
const secret = process.env.TEST_SUPABASE_SERVICE_KEY!;
if (
  !url ||
  !key ||
  !secret ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
)
  throw Error("Use the local integration runner");
const admin = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});
let subject: string | undefined;
let appId: string | undefined;
afterAll(async () => {
  if (subject) {
    const { error } = await admin.auth.admin.deleteUser(subject);
    if (error) throw error;
  }
  if (appId && /^[0-9a-f-]{36}$/.test(appId))
    await sql(`delete from private.app_users where id='${appId}';`);
});
it("restores a real local session through the browser adapter, verifies portable identity and clears it on sign-out", async () => {
  const email = `browser-${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  subject = created.data.user.id;
  appId = await sql(
    `select user_id from private.auth_identities where provider='supabase' and subject='${subject}';`,
  );
  const entries = new Map<string, string>();
  const storage = {
    getItem: (k: string) => entries.get(k) ?? null,
    setItem: (k: string, v: string) => {
      entries.set(k, v);
    },
    removeItem: (k: string) => {
      entries.delete(k);
    },
  };
  const fixture = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      storage,
      storageKey: `buildtrail.auth.${new URL(url).host}`,
    },
  });
  const signed = await fixture.auth.signInWithPassword({ email, password });
  if (signed.error) throw signed.error;
  // Password is a synthetic local fixture only; the application exposes OAuth, not a password screen.
  const browser = createBrowserAuth({ url, key }, storage);
  let unsubscribe = () => {};
  const token = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Session restoration timed out")),
      5000,
    );
    unsubscribe = browser.subscribe((value) => {
      if (value) {
        clearTimeout(timer);
        resolve(value);
      }
    });
  });
  const verified = await admin.auth.getUser(token);
  expect(verified.error).toBeNull();
  expect(verified.data.user?.id).toBe(subject);
  const caller = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const context = await caller.rpc("account_context");
  expect(context.error).toBeNull();
  const account = AccountContextSchema.parse(context.data.account);
  appId = account.userId;
  expect(appId).not.toBe(subject);
  expect(account.isOwner).toBe(false);
  await expect(browser.signIn("google")).rejects.toThrow(
    "Sign-in provider unavailable",
  );
  await browser.signOut();
  expect(entries.get(`buildtrail.auth.${new URL(url).host}`)).toBeUndefined();
  unsubscribe();
  const empty = await new Promise<string | null>((resolve) => {
    const stop = browser.subscribe((value) => {
      resolve(value);
      queueMicrotask(stop);
    });
  });
  expect(empty).toBeNull();
});
