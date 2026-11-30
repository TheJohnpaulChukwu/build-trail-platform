import { AstSchema } from "../../../shared/contracts/content/ast.js";
import { posix } from "node:path";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Nodes, RootContent, PhrasingContent } from "mdast";
import type { CourseManifest } from "../../../shared/contracts/content/manifest.js";

import type {
  Inline,
  Block,
  SectionMapping,
} from "../../../shared/contracts/content/ast.js";
const markdownLimits = {
  depth: 32,
  nodes: 50_000,
  codeCharacters: 100_000,
  storedBytes: 4194304,
};
const parser = unified().use(remarkParse).use(remarkGfm);

/** Convert supported Markdown into inert render data; no HTML or uploaded code executes. */
export function parseCourseMarkdown(
  body: string,
  path: string,
  manifest: CourseManifest,
) {
  const document = [...manifest.lessons, ...manifest.references].find(
    (item) => item.path === path,
  )!;
  const tree = parser.parse(body);
  let nodes = 0;
  const inspect = (node: Nodes, depth: number): void => {
    if (++nodes > markdownLimits.nodes || depth > markdownLimits.depth)
      throw new Error(`${path}: AST limit exceeded`);
    if ("children" in node)
      for (const child of node.children) inspect(child, depth + 1);
  };
  inspect(tree, 0);
  const fail = (node: Nodes, message: string): never => {
    throw new Error(`${path}:${node.position?.start.line ?? 1}: ${message}`);
  };
  const definitions = new Map(
    tree.children
      .filter((node) => node.type === "definition")
      .map((node) => [node.identifier, node]),
  );
  const controls = (value: string) =>
    [...value].some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    );
  function destination(url: string, node: Nodes, image = false): string {
    if (/^https:\/\//i.test(url) && !image) {
      const parsed = new URL(url);
      if (parsed.username || parsed.password)
        return fail(node, "URL credentials are not allowed");
      return parsed.href;
    }
    if (
      /[\\\s]/u.test(url) ||
      controls(url) ||
      url.startsWith("/") ||
      /^[a-z][a-z\d+.-]*:/i.test(url)
    )
      return fail(node, "Unsupported URL or remote image");
    let decoded: string;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      return fail(node, "Invalid URL encoding");
    }
    if (
      /[\\:?%]/u.test(decoded) ||
      controls(decoded) ||
      decoded.startsWith("/")
    )
      return fail(node, "Unsupported local URL");
    const [relative, anchor, extra] = decoded.split("#");
    if (extra !== undefined) return fail(node, "Invalid fragment");
    const target = relative
      ? posix.normalize(posix.join(posix.dirname(path), relative))
      : path;
    const lesson = manifest.lessons.find((item) => item.path === target);
    const reference = manifest.references.find((item) => item.path === target);
    const asset = manifest.assets.find((item) => item.path === target);
    const starter = manifest.starter.files.find((item) => item.path === target);
    if (image) {
      if (!asset || anchor !== undefined || !asset.alt?.trim())
        return fail(node, "Image needs a declared asset and alternative text");
      return asset.id;
    }
    const page = lesson ?? reference;
    if (page) {
      if (
        anchor !== undefined &&
        !page.sections.some((section) => section.anchor === anchor)
      )
        return fail(node, "Unknown section anchor");
      return `${lesson ? "lesson" : "reference"}:${page.id}${anchor === undefined ? "" : `#${anchor}`}`;
    }
    if ((asset || starter) && anchor === undefined)
      return `asset:${(asset ?? starter)!.id}`;
    return fail(node, "Link does not resolve to a declared file");
  }
  function inlines(children: PhrasingContent[]): Inline[] {
    return children.map((node) => {
      switch (node.type) {
        case "text":
        case "inlineCode":
          return { type: node.type, value: node.value };
        case "emphasis":
        case "strong":
          return { type: node.type, children: inlines(node.children) };
        case "break":
          return { type: "break" };
        case "link":
          return {
            type: "link",
            destination: destination(node.url, node),
            children: inlines(node.children),
          };
        case "linkReference": {
          const definition = definitions.get(node.identifier);
          if (!definition) return fail(node, "Missing link definition");
          return {
            type: "link",
            destination: destination(definition.url, node),
            children: inlines(node.children),
          };
        }
        default:
          return fail(node, `Unsupported Markdown node: ${node.type}`);
      }
    });
  }
  function inlineText(items: Inline[]): string {
    return items
      .map((item) => {
        if ("value" in item) return item.value;
        if ("children" in item) return inlineText(item.children);
        return "\n";
      })
      .join("");
  }
  const seen = new Set<string>();
  function block(node: RootContent, root = false): Block {
    switch (node.type) {
      case "heading": {
        const text = inlineText(inlines(node.children));
        const section = document.sections.find((item) => item.heading === text);
        if (!root || node.depth === 1 || !section || seen.has(section.id))
          return fail(node, "Heading must match exactly one declared section");
        seen.add(section.id);
        return {
          type: "heading",
          level: node.depth,
          text,
          anchor: section.anchor,
        };
      }
      case "paragraph": {
        const first = node.children[0];
        if (
          node.children.length === 1 &&
          (first?.type === "image" || first?.type === "imageReference")
        ) {
          const source =
            first.type === "image" ? first : definitions.get(first.identifier);
          if (!source || !first.alt?.trim())
            return fail(first, "Image needs a source and alternative text");
          return {
            type: "image",
            assetId: destination(source.url, first, true),
            alt: first.alt,
            ...(source.title ? { title: source.title } : {}),
          };
        }
        return { type: "paragraph", inlines: inlines(node.children) };
      }
      case "code":
        if (node.value.length > markdownLimits.codeCharacters || node.meta)
          return fail(
            node,
            "Code limit exceeded or unsupported fence metadata",
          );
        return {
          type: "code",
          language: node.lang ?? "text",
          text: node.value,
        };
      case "blockquote":
        return {
          type: "blockquote",
          blocks: node.children.map((child) => block(child)),
        };
      case "thematicBreak":
        return { type: "thematicBreak" };
      case "list":
        return {
          type: "list",
          ordered: node.ordered ?? false,
          ...(node.start !== null && node.start !== undefined
            ? { start: node.start }
            : {}),
          items: node.children.map((item) => ({
            blocks: item.children.map((child) => block(child)),
            ...(item.checked !== null && item.checked !== undefined
              ? { checked: item.checked }
              : {}),
          })),
        };
      case "table":
        return {
          type: "table",
          headers: node.children[0]!.children.map((cell) =>
            inlines(cell.children),
          ),
          rows: node.children
            .slice(1)
            .map((row) => row.children.map((cell) => inlines(cell.children))),
        };
      default:
        return fail(node, `Unsupported Markdown node: ${node.type}`);
    }
  }
  const blocks = tree.children
    .filter((node) => node.type !== "definition")
    .map((node) => block(node, true));
  if (seen.size !== document.sections.length || blocks[0]?.type !== "heading")
    throw new Error(
      `${path}: Missing section or unmapped introductory content`,
    );
  const mapping: SectionMapping[] = [];
  blocks.forEach((item, index) => {
    if (item.type !== "heading") return;
    const previous = mapping.at(-1);
    if (previous) previous.end = index;
    mapping.push({
      id: document.sections.find((section) => section.anchor === item.anchor)!
        .id,
      anchor: item.anchor,
      start: index,
      end: blocks.length,
    });
  });
  if (mapping.some((section) => section.end - section.start < 2))
    throw new Error(`${path}: Empty section`);
  function text(item: Block): string {
    switch (item.type) {
      case "heading":
      case "code":
        return item.text;
      case "paragraph":
        return inlineText(item.inlines);
      case "image":
        return item.alt;
      case "thematicBreak":
        return "";
      case "blockquote":
        return item.blocks.map(text).join("\n");
      case "list":
        return item.items.flatMap((item) => item.blocks.map(text)).join("\n");
      case "table":
        return [item.headers, ...item.rows]
          .map((row) => row.map(inlineText).join(" "))
          .join("\n");
    }
  }
  const ast = { schemaVersion: 1 as const, blocks };
  const pending: { value: unknown; depth: number }[] = [
    { value: ast, depth: 0 },
  ];
  let storedNodes = 0;
  while (pending.length) {
    const item = pending.pop()!;
    if (
      ++storedNodes > markdownLimits.nodes ||
      item.depth > markdownLimits.depth
    )
      throw new Error(`${path}: Stored AST limit exceeded`);
    if (item.value && typeof item.value === "object") {
      for (const value of Object.values(item.value))
        pending.push({ value, depth: item.depth + 1 });
    }
  }
  // PostgreSQL JSONB adds whitespace between entries; reserve a conservative
  // allowance so validation cannot approve a snapshot beyond its storage cap.
  if (
    Buffer.byteLength(JSON.stringify(ast)) + storedNodes * 2 >
    markdownLimits.storedBytes
  )
    throw new Error(`${path}: Stored AST byte limit exceeded`);
  return {
    ast: AstSchema.parse(ast),
    mapping,
    plainText: blocks.map(text).join("\n"),
  };
}
