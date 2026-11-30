export type LoginProvider = "google" | "github";
/** Provider sessions are credentials, not verified BuildTrail account identities. */
export interface AuthPort {
  subscribe(
    listener: (token: string | null, failed?: boolean) => void,
  ): () => void;
  signIn(provider: LoginProvider): Promise<void>;
  complete(code: string, flowId?: string): Promise<void>;
  signOut(): Promise<void>;
}

export type SessionRequest = (
  accountId: string,
  path: string,
  init?: RequestInit,
) => Promise<Response>;
