import { useParams } from "react-router";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsBody, DocsPage, DocsTitle } from "fumadocs-ui/page";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { source } from "../lib/source";
export default function Documentation() {
  const params = useParams();
  const page = source.getPage((params["*"] ?? "").split("/").filter(Boolean));
  if (!page)
    return (
      <main>
        <h1>Documentation page not found</h1>
        <a href="/docs">Back to documentation</a>
      </main>
    );
  const Content = page.data.body;
  return (
    <DocsLayout
      tree={source.pageTree}
      nav={{ title: "BuildTrail Docs", url: "/docs" }}
    >
      <title>{`${page.data.title} | BuildTrail Docs`}</title>
      <DocsPage toc={page.data.toc}>
        <DocsTitle>{page.data.title}</DocsTitle>
        <DocsBody>
          <Content components={defaultMdxComponents} />
        </DocsBody>
      </DocsPage>
    </DocsLayout>
  );
}
