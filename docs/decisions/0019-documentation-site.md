# Repository documentation preview

The owner approved a small, separate Fumadocs site and requested connecting selected Markdown guides first. Keep one root npm package/lockfile and the learner app unchanged. `docs-site/` is an ordinary module, not a Git submodule. This extends decision 0016; frozen specifications are unchanged.

`scripts/docs-content.mjs` lists six guides: README, trusted importer, repository modules, public reading contracts, API examples and local runtime. The generated Markdown under ignored `docs-site/.generated/` is disposable. Edit original guides, never generated copies. The generator rewrites parsed Markdown links relative to their original file: selected guides become local routes, other repository targets link to GitHub main. Missing file targets fail generation; remote availability and heading anchors are not validated. GitHub links to pending changes become current after merge.

Run `npm run dev:docs` from the repository root and visit http://127.0.0.1:5174/docs. Original-guide saves regenerate pages and reload the browser. Changes to page selection/configuration require restarting. Only trusted repository Markdown is compiled; this is not a course-upload rendering path. No API, database, secrets, CMS, analytics or hosted search service is involved.

`npm run build:docs` checks strict types and prerenders the six routes to `dist/docs/client`. A future static host must serve directory indexes and handle unknown routes appropriately. Default Fumadocs styling/sidebar/code blocks are used. Search is disabled until the next bounded step. No deployment or new public exposure is authorized by the local preview.

Current limitations: imported guides include historical implementation records, not a rewritten user handbook; the browser preview bundles this small selected collection together; search, dedicated docs CI and broader mobile/accessibility verification remain follow-up work. Framework deprecation/future-option notices and Fumadocs' unused server-runtime externalization warning are reported during builds. Do not represent this slice as a completed hosted documentation product.
