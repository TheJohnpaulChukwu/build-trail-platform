import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";
import { JSDOM } from "jsdom";
import { pages } from "../../scripts/docs-content.mjs";

test("all prerendered guide links resolve to emitted pages and real anchors", async () => {
  const documents = new Map();
  for (const page of pages) {
    const route = `/docs${page.slug === "index" ? "" : `/${page.slug}`}`;
    const html = await readFile(
      new URL(`../../dist/docs/client${route}/index.html`, import.meta.url),
      "utf8",
    );
    const document = new JSDOM(html).window.document;
    assert.equal(document.querySelector("h1")?.textContent, page.title);
    assert.equal(document.title, `${page.title} | BuildTrail Docs`);
    documents.set(route, document);
  }
  let checked = 0;
  for (const [route, document] of documents) {
    for (const link of document.querySelectorAll("a[href]")) {
      const href = link.getAttribute("href");
      if (!href.startsWith("/") && !href.startsWith("#")) continue;
      const url = new URL(href, `https://docs.example${route}`);
      const target = documents.get(url.pathname);
      assert.ok(target, `${route}: missing output page ${href}`);
      if (url.hash)
        assert.ok(
          target.getElementById(decodeURIComponent(url.hash.slice(1))),
          `${route}: missing anchor ${href}`,
        );
      checked++;
    }
  }
  assert.ok(checked > 50, `Expected navigation and body links, got ${checked}`);
});
