export type AuthConfig = { url: string; key: string };
/** Only the public project key belongs in the browser build. */
export function authConfig(url: unknown, key: unknown): AuthConfig | null {
  if (
    typeof url !== "string" ||
    typeof key !== "string" ||
    !key ||
    key.startsWith("sb_secret_")
  )
    return null;
  try {
    const target = new URL(url);
    if (
      target.username ||
      target.password ||
      target.search ||
      target.hash ||
      target.pathname !== "/"
    )
      return null;
    if (
      target.protocol !== "https:" &&
      !(
        target.protocol === "http:" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname)
      )
    )
      return null;
    if (!key.startsWith("sb_publishable_")) {
      const payload = JSON.parse(
        atob(key.split(".")[1]!.replaceAll("-", "+").replaceAll("_", "/")),
      ) as { role?: unknown };
      if (payload.role !== "anon") return null;
    }
    return { url: target.origin, key };
  } catch {
    return null;
  }
}
