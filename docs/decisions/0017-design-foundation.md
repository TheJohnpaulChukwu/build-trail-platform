# Design foundation and study-layout preview

## Decision

The owner selected canvas alternative A refined and approved applying it to React as the working foundation on 2026-11-29. Further visual polish can be revisited after reader functionality. The subsequent request authorizes committing, pushing and opening a PR; deployment is not authorized.

Combine CodeCrafters-style compact course navigation with Designed to Scale-style explanatory diagrams. Use graphite dark surfaces, teal accents, system sans-serif lesson text at 18px/1.7, restrained 6px panel radii and readable code. Light mode remains supported. The [accepted canvas reference](../review-assets/design-foundation/accepted-canvas-reference.jpg) is a prototype image, not a screenshot of the final React implementation.

## Scope and implementation

- Shared semantic tokens in `frontend/src/app/theme.css` cover surfaces, text, borders, selection, warnings, code and focus in both themes. Interactive borders are stronger than decorative borders.
- Shared shell provides navigation, skip link, visible keyboard focus, theme control and responsive empty/error states. JetBrains Mono Regular/Bold and its OFL are bundled locally for code and optional monospace reading; no runtime font CDN or new package dependencies.
- The development-only `/design-preview` uses actual excerpts from committed lessons 1, 11 and 22. It is lazy-loaded in development and excluded from the production build. Production receives the shared shell and tokens; the course catalogue remains a placeholder.
- Desktop uses a compact outline and reading area. The token-bucket graph sits beside its explanation on wide screens and stacks below 1200px. Below 800px a labelled native lesson selector replaces the outline. Code and narrow-screen graphs scroll within focusable regions.
- Native lesson-section anchors, hint disclosure and reading-font controls remain. Changing lessons closes the hint, resets the token trace and focuses the new title.

## State and teaching behavior

Theme stores only `light` or `dark` under `buildtrail:theme` in local storage. Missing/invalid values and unavailable storage fall back to light; switching still works in memory. Theme applies before React mounts and on shell mount. Reading font and trace selection are in-session only. No account saves or study progress are claimed.

Timestamp buttons inspect a fixed worked example: five requests empty five tokens at 0s; 0.5 token at 1s is insufficient; at 2s one token permits a request and returns the balance to zero. The selected button, diagram ring and live caption update together. This is not a running limiter simulation. Other figures illustrate the counter and atomic Redis examples without fabricated telemetry.

The excerpt renderer reads named Markdown sections and renders text/inline code through React escaping. It is a design fixture, not the production AST renderer. Live reads, course navigation, starter downloads and saved work remain separate roadmap tasks.

## Verification and limitations

Automated tests cover route recovery, existing API responses, theme restoration/storage failure, desktop/mobile selection, heading focus, reading-font selection and timestamp/ring/caption/reset behavior. Palette checks cover specified normal text at 4.5:1 and control/focus pairings at 3:1; these are not whole-page accessibility certification.

Earlier candidates were inspected in the browser at desktop and phone sizes. Access to the final React revision was rejected by browser URL security policy, so those earlier results do not certify the current layout. Final screenshots, full keyboard/200% zoom checks, real-device testing and cross-theme/lesson viewport checks remain pending. The canvas reference is explicitly labelled to avoid presenting it as implementation evidence.

See BUILD_LOG.md for actual command outcomes and test-first evidence. No backend, database, course content or hosting behavior changed. Reading APIs remain the next bounded feature task.
