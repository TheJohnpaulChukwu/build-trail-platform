import { createProgressReadAccess } from "./adapters/supabase/progress-read-access.js";
import { createDownloadAccess } from "./adapters/supabase/download-access.js";
import { createSupabaseContentAccess } from "./adapters/supabase/content-access.js";
import { createSupabaseAccountAccess } from "./adapters/supabase/account-access.js";
import { createSupabaseLessonAccess } from "./adapters/supabase/lesson-access.js";
import type { ServerConfig } from "./config.js";
import {
  createHandler,
  type CompletionLogger,
  type NodeHandler,
} from "./handler.js";

/** This composition boundary is the only place HTTP selects an identity provider. */
export function createApplicationHandler(
  config: ServerConfig,
  fetcher: typeof fetch = fetch,
  logger?: CompletionLogger,
): NodeHandler {
  return createHandler(
    config,
    createSupabaseAccountAccess(config, fetcher),
    logger,
    createSupabaseLessonAccess(config, fetcher),
    createSupabaseContentAccess(config, fetcher),
    createDownloadAccess(config, fetcher),
    createProgressReadAccess(config, fetcher),
  );
}
