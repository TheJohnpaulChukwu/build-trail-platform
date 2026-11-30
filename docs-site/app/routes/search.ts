import { createFromSource } from "fumadocs-core/search/server";
import { source } from "../lib/source";

const search = createFromSource(source);
/** Export once at build time; queries run in the browser, not on a server. */
export async function loader() {
  return search.staticGET();
}
