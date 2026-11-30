import type {
  ContentQuery,
  ContentResponse,
} from "../../shared/contracts/content/read.js";
/** Public content only; learner workspace pins and private records are read separately. */
export interface ContentAccess {
  read(
    query: ContentQuery,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: ContentResponse }
    | { kind: "not-found" | "unavailable" }
  >;
}
