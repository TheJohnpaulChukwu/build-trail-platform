import { lazy, Suspense } from "react";
import type { Demo } from "../../../../shared/contracts/content/demos.js";
const TokenBucket = lazy(() =>
  import("./token-bucket.js").then((module) => ({
    default: module.TokenBucketDemo,
  })),
);
/** Only shipped demos execute; content supplies a validated preset binding, never code. */
export function LessonDemos({ demos }: { demos: Demo[] }) {
  return demos.map((demo) =>
    demo.id === "token-bucket" ? (
      <Suspense
        key={`${demo.id}:${demo.sectionId}:${demo.preset}`}
        fallback={<p role="status">Loading teaching demonstration…</p>}
      >
        <TokenBucket preset={demo.preset} />
      </Suspense>
    ) : (
      <p key={`${demo.id}:${demo.sectionId}:${demo.preset}`}>
        This teaching demonstration is not available yet.
      </p>
    ),
  );
}
