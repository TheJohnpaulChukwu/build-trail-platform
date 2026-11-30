import {
  useReadingPreferences,
  PreferenceSave,
} from "../settings/preferences.js";
import { LessonDemos } from "../demos/lesson-demos.js";
import { LessonVisual } from "./visuals.js";
import { createElement, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import type { z } from "zod";
import type {
  Block,
  Inline,
} from "../../../../shared/contracts/content/ast.js";
import type {
  LessonSchema,
  OutlineSchema,
} from "../../../../shared/contracts/content/read.js";
import styles from "./reader.module.css";
import { DownloadButton, downloadUrl } from "./downloads.js";
export interface ReaderContext {
  courseSlug: string;
  outline: z.infer<typeof OutlineSchema>;
}
function destination(value: string, context: ReaderContext): string | null {
  const internal = /^(lesson|reference):([0-9a-f-]{36})(#[a-z0-9-]+)?$/.exec(
    value,
  );
  if (internal) {
    const resource =
      internal[1] === "lesson"
        ? context.outline.lessons.find((l) => l.lessonId === internal[2])
        : context.outline.references.find((r) => r.referenceId === internal[2]);
    return resource
      ? `/courses/${context.courseSlug}/${internal[1] === "lesson" ? "lessons" : "reference"}/${resource.slug}?version=${context.outline.versionId}${internal[3] ?? ""}`
      : null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
function Inlines({
  nodes,
  context,
}: {
  nodes: Inline[];
  context: ReaderContext;
}) {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return node.value;
      case "inlineCode":
        return <code key={index}>{node.value}</code>;
      case "break":
        return <br key={index} />;
      case "emphasis":
        return (
          <em key={index}>
            <Inlines nodes={node.children} context={context} />
          </em>
        );
      case "strong":
        return (
          <strong key={index}>
            <Inlines nodes={node.children} context={context} />
          </strong>
        );
      case "link": {
        const asset = /^asset:([0-9a-f-]{36})$/.exec(node.destination);
        if (asset)
          return (
            <DownloadButton
              key={index}
              href={downloadUrl(
                "file",
                context.outline.courseId,
                context.outline.versionId,
                asset[1],
              )}
            >
              <Inlines nodes={node.children} context={context} />
            </DownloadButton>
          );
        const href = destination(node.destination, context);
        const children = <Inlines nodes={node.children} context={context} />;
        if (!href)
          return (
            <span key={index}>
              {children} <small>(resource unavailable)</small>
            </span>
          );
        return href.startsWith("/") ? (
          <Link key={index} to={href}>
            {children}
          </Link>
        ) : (
          <a key={index} href={href} rel="noreferrer">
            {children}
          </a>
        );
      }
    }
  });
}
function CodeBlock({ block }: { block: Extract<Block, { type: "code" }> }) {
  const [wrapped, setWrapped] = useState(false);
  const [status, setStatus] = useState("");
  const [copying, setCopying] = useState(false);
  async function copy() {
    setCopying(true);
    setStatus("");
    try {
      await navigator.clipboard.writeText(block.text);
      setStatus("Copied.");
    } catch {
      setStatus("Copy failed. Select the code and copy it manually.");
    } finally {
      setCopying(false);
    }
  }
  return (
    <div className={styles.code}>
      <div className={styles.codeTools}>
        <span>{block.language || "Code"}</span>
        <button disabled={copying} onClick={() => void copy()}>
          Copy code
        </button>
        <button aria-pressed={wrapped} onClick={() => setWrapped(!wrapped)}>
          Wrap code
        </button>
      </div>
      <pre
        tabIndex={0}
        aria-label={`${block.language || "Text"} code`}
        className={wrapped ? styles.wrapped : undefined}
      >
        <code>{block.text}</code>
      </pre>
      <p role="status">{status}</p>
    </div>
  );
}
/** Render the inert AST explicitly. No uploaded HTML, executable widgets or remote images. */
export function ContentBlocks({
  blocks,
  context,
}: {
  blocks: Block[];
  context: ReaderContext;
}) {
  return blocks.map((block, index) => {
    switch (block.type) {
      case "heading":
        return createElement(
          `h${block.level}`,
          {
            key: index,
            id: `content-${block.anchor}`,
            "data-anchor": block.anchor,
            tabIndex: -1,
          },
          block.text,
        );
      case "paragraph":
        return (
          <p key={index}>
            <Inlines nodes={block.inlines} context={context} />
          </p>
        );
      case "code":
        return <CodeBlock key={index} block={block} />;
      case "blockquote":
        return (
          <blockquote key={index}>
            <ContentBlocks blocks={block.blocks} context={context} />
          </blockquote>
        );
      case "thematicBreak":
        return <hr key={index} />;
      case "image":
        return (
          <figure key={index}>
            <figcaption>
              {block.alt} <small>(Image delivery is not available yet.)</small>
            </figcaption>
          </figure>
        );
      case "list": {
        const Tag = block.ordered ? "ol" : "ul";
        return (
          <Tag
            key={index}
            {...(block.ordered && block.start !== undefined
              ? { start: block.start }
              : {})}
          >
            {block.items.map((item, i) => (
              <li key={i}>
                {item.checked !== undefined && (
                  <span
                    aria-label={
                      item.checked ? "Checked example" : "Unchecked example"
                    }
                  >
                    {item.checked ? "☑" : "☐"}{" "}
                  </span>
                )}
                <ContentBlocks blocks={item.blocks} context={context} />
              </li>
            ))}
          </Tag>
        );
      }
      case "table":
        return (
          <div
            key={index}
            className={styles.table}
            tabIndex={0}
            role="region"
            aria-label="Lesson table"
          >
            <table>
              <thead>
                <tr>
                  {block.headers.map((cell, i) => (
                    <th key={i} scope="col">
                      <Inlines nodes={cell} context={context} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j}>
                        <Inlines nodes={cell} context={context} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
    }
  });
}
const stages = ["understand", "build", "verify", "reflect"] as const;
function fragment(hash: string) {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return "";
  }
}
/** Stable authored anchors also work when their section is hidden in a different reading view. */
export function LessonDocument({
  lesson,
  context,
}: {
  lesson: z.infer<typeof LessonSchema>;
  context: ReaderContext;
}) {
  const [view, setView] = useState("full");
  const preferences = useReadingPreferences();
  const [size, setSize] = useState("comfortable");
  const [font, setFont] = useState("sans");
  const { hash, pathname, search } = useLocation();
  const anchor = fragment(hash);
  const root = useRef<HTMLDivElement>(null);
  const targeted = lesson.sections.find((s) => s.anchor === anchor);
  const targetStage = lesson.teaching.find(
    (t) => t.sectionId === targeted?.id,
  )?.stage;
  useEffect(() => {
    if (anchor) {
      setView((current) =>
        current === "full" ? current : (targetStage ?? "full"),
      );
    }
  }, [anchor, targetStage]);
  useEffect(() => {
    if (!anchor) return;
    const node = root.current?.querySelector<HTMLElement>(
      `[data-anchor="${CSS.escape(anchor)}"]`,
    );
    node?.scrollIntoView?.({ block: "start" });
    node?.focus({ preventScroll: true });
  }, [anchor, view]);
  return (
    <div
      ref={root}
      className={styles.document}
      data-size={
        preferences
          ? {
              normal: "comfortable",
              large: "large",
              extra_large: "extra-large",
            }[preferences.values.readingSize]
          : size
      }
      data-font={
        preferences
          ? preferences.values.readingFont === "mono"
            ? "mono"
            : "sans"
          : font
      }
    >
      <div className={styles.controls}>
        <label>
          Reading view{" "}
          <select value={view} onChange={(e) => setView(e.target.value)}>
            <option value="full">Full lesson</option>
            {stages
              .filter((stage) => lesson.teaching.some((t) => t.stage === stage))
              .map((stage) => (
                <option key={stage} value={stage}>
                  {stage[0]!.toUpperCase() + stage.slice(1)}
                </option>
              ))}
          </select>
        </label>
        <label>
          Text size{" "}
          <select
            disabled={preferences?.disabled}
            value={
              preferences
                ? {
                    normal: "comfortable",
                    large: "large",
                    extra_large: "extra-large",
                  }[preferences.values.readingSize]
                : size
            }
            onChange={(e) => {
              setSize(e.target.value);
              preferences?.edit({
                readingSize:
                  e.target.value === "large"
                    ? "large"
                    : e.target.value === "extra-large"
                      ? "extra_large"
                      : "normal",
              });
            }}
          >
            <option value="comfortable">Comfortable</option>
            <option value="large">Large</option>
            <option value="extra-large">Extra large</option>
          </select>
        </label>
        <label>
          Reading font{" "}
          <select
            disabled={preferences?.disabled}
            value={
              preferences
                ? preferences.values.readingFont === "mono"
                  ? "mono"
                  : "sans"
                : font
            }
            onChange={(e) => {
              setFont(e.target.value);
              preferences?.edit({
                readingFont:
                  e.target.value === "mono" ? "mono" : "proportional",
              });
            }}
          >
            <option value="sans">Sans serif</option>
            <option value="mono">Monospace</option>
          </select>
        </label>
        {preferences && (
          <>
            <label>
              Theme{" "}
              <select
                disabled={preferences.disabled}
                value={preferences.values.theme}
                onChange={(e) =>
                  preferences.edit({
                    theme:
                      e.target.value === "dark"
                        ? "dark"
                        : e.target.value === "light"
                          ? "light"
                          : "system",
                  })
                }
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={preferences.values.focus}
                disabled={preferences.disabled}
                onChange={(e) => preferences.edit({ focus: e.target.checked })}
              />{" "}
              Focus mode
            </label>
          </>
        )}
      </div>
      <PreferenceSave />
      <nav className={styles.sections} aria-label="Lesson sections">
        {lesson.sections.map((s) => (
          <Link
            key={s.id}
            to={`${pathname}${search}#${s.anchor}`}
            onClick={() => setView("full")}
          >
            {lesson.items.find((i) => i.itemId === s.id)?.label ?? s.anchor}
          </Link>
        ))}
      </nav>
      {lesson.sections.map((section) => {
        const teaching = lesson.teaching.find(
          (t) => t.sectionId === section.id,
        );
        if (view !== "full" && teaching?.stage !== view) return null;
        const blocks = lesson.ast.blocks.slice(section.start, section.end);
        if (teaching?.role === "hint")
          return (
            <details
              key={`${section.id}:${anchor === section.anchor}`}
              open={anchor === section.anchor}
              className={styles.hint}
            >
              <summary
                data-anchor={section.anchor}
                id={`content-${section.anchor}`}
                tabIndex={0}
              >
                {lesson.items.find((i) => i.itemId === section.id)?.label ??
                  "Hint"}
              </summary>
              <ContentBlocks blocks={blocks.slice(1)} context={context} />
              <LessonDemos demos={teaching.demos} />
              {teaching.visuals.map((visual) => (
                <LessonVisual key={visual.id} visual={visual} />
              ))}
            </details>
          );
        return (
          <section key={section.id}>
            <ContentBlocks blocks={blocks} context={context} />
            {teaching && <LessonDemos demos={teaching.demos} />}
            {teaching?.visuals.map((visual) => (
              <LessonVisual key={visual.id} visual={visual} />
            ))}
          </section>
        );
      })}
    </div>
  );
}
export function ReferenceDocument({
  blocks,
  context,
  title,
}: {
  blocks: Block[];
  title?: string;
  context: ReaderContext;
}) {
  const { hash } = useLocation();
  const root = useRef<HTMLDivElement>(null);
  const first = blocks[0];
  // The route owns the page title; retain the authored title anchor on the body.
  const titleAnchor =
    first?.type === "heading" && first.level === 2 && first.text === title
      ? first.anchor
      : undefined;
  useEffect(() => {
    const anchor = fragment(hash);
    if (!anchor) return;
    const node =
      anchor === titleAnchor
        ? root.current
        : root.current?.querySelector<HTMLElement>(
            `[data-anchor="${CSS.escape(anchor)}"]`,
          );
    node?.scrollIntoView?.({ block: "start" });
    node?.focus({ preventScroll: true });
  }, [hash, titleAnchor]);
  return (
    <div
      ref={root}
      className={styles.document}
      data-anchor={titleAnchor}
      id={titleAnchor ? `content-${titleAnchor}` : undefined}
      tabIndex={titleAnchor ? -1 : undefined}
      role={titleAnchor ? "region" : undefined}
      aria-label={titleAnchor ? title : undefined}
    >
      <ContentBlocks
        blocks={titleAnchor ? blocks.slice(1) : blocks}
        context={context}
      />
    </div>
  );
}
