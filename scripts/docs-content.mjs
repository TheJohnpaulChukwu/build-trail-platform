import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unified } from "unified";
import remarkParse from "remark-parse";

const root = fileURLToPath(new URL("../", import.meta.url));
export const pages = [
  { source: "README.md", slug: "index", title: "Getting started" },
  {
    source: "docs/decisions/0014-trusted-course-importer.md",
    slug: "course-import",
    title: "Course import",
  },
  {
    source: "docs/decisions/0016-repository-modules.md",
    slug: "architecture",
    title: "Repository architecture",
  },
  {
    source: "docs/decisions/0018-public-reading-apis.md",
    slug: "reading-api",
    title: "Reading API contracts",
  },
  {
    source: "docs/verification/reading-apis/README.md",
    slug: "api-examples",
    title: "Trying the APIs",
  },
  {
    source: "docs/local-runtime.md",
    slug: "local-runtime",
    title: "Local runtime troubleshooting",
  },
];
const repository =
  "https://github.com/TheJohnpaulChukwu/build-trail-platform/blob/main/";

/** Resolve links relative to the original guide, never the generated copy. */
export function rewriteLink(url, source) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(url)) return url;
  const separator = url.search(/[?#]/);
  const pathname = separator < 0 ? url : url.slice(0, separator);
  const suffix = separator < 0 ? "" : url.slice(separator);
  const resolved = path.resolve(
    root,
    path.dirname(source),
    decodeURIComponent(pathname),
  );
  const relative = path.relative(root, resolved).split(path.sep).join("/");
  if (relative.startsWith("../") || path.isAbsolute(relative))
    throw new Error(`Link outside repository: ${url}`);
  if (!existsSync(resolved))
    throw new Error(`Missing link target: ${source}: ${url}`);
  const selected = pages.find((page) => page.source === relative);
  if (selected)
    return `/docs${selected.slug === "index" ? "" : `/${selected.slug}`}${suffix}`;
  return `${repository}${relative.split("/").map(encodeURIComponent).join("/")}${suffix}`;
}

/** Generate disposable Markdown; authored files and frozen specifications stay untouched. */
export function prepareDocs() {
  const output = path.join(root, "docs-site/.generated");
  mkdirSync(output, { recursive: true });
  for (const page of pages) {
    let markdown = readFileSync(path.join(root, page.source), "utf8");
    const tree = unified().use(remarkParse).parse(markdown);
    const edits = [];
    function visit(node) {
      if (["link", "image", "definition"].includes(node.type)) {
        const next = rewriteLink(node.url, page.source);
        const start = node.position.start.offset;
        const end = node.position.end.offset;
        const original = markdown.slice(start, end);
        // Work only on parsed link nodes, leaving code examples unchanged.
        const index = original.lastIndexOf(node.url);
        if (index < 0)
          throw new Error(
            `Unsupported link encoding: ${page.source}: ${node.url}`,
          );
        edits.push({
          start: start + index,
          end: start + index + node.url.length,
          text: next,
        });
      }
      for (const child of node.children ?? []) visit(child);
    }
    visit(tree);
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
      markdown =
        markdown.slice(0, edit.start) + edit.text + markdown.slice(edit.end);
    }
    markdown = markdown.replace(/^# .+\r?\n/, "");
    const content = `---\ntitle: ${JSON.stringify(page.title)}\n---\n\n[View source on GitHub](${repository}${page.source})\n\n${markdown}`;
    const destination = path.join(output, `${page.slug}.md`);
    if (
      !existsSync(destination) ||
      readFileSync(destination, "utf8") !== content
    )
      writeFileSync(destination, content);
  }
  const metaPath = path.join(output, "meta.json");
  const meta = JSON.stringify({ pages: pages.map((page) => page.slug) });
  if (!existsSync(metaPath) || readFileSync(metaPath, "utf8") !== meta)
    writeFileSync(metaPath, meta);
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  prepareDocs();
