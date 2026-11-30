import { authConfig } from "./config.js";
export const browserAuthConfig = authConfig(
  import.meta.env.VITE_PUBLIC_SUPABASE_URL,
  import.meta.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
