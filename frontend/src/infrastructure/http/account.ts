import { AccountContextSchema } from "../../../../shared/contracts/identity.js";
export class AccountReadError extends Error {
  constructor(public readonly kind: "guest" | "forbidden" | "unavailable") {
    super(kind);
  }
}
/** The backend verifies the bearer and active application identity; SDK metadata grants no access. */
export async function readAccount(token: string, signal: AbortSignal) {
  const response = await fetch("/api/v1/me", {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    credentials: "omit",
    cache: "no-store",
  });
  if (response.status === 401) throw new AccountReadError("guest");
  if (response.status === 403) throw new AccountReadError("forbidden");
  if (!response.ok) throw new AccountReadError("unavailable");
  return AccountContextSchema.parse(await response.json());
}
