# Reading API verification

From the repository root:

```sh
npm run db:start
node scripts/test-integration.mjs backend/tests/integration/content-read.test.ts
npx vitest run --config backend/vitest.config.ts backend/tests/unit/content-read.test.ts backend/tests/unit/content-read-http.test.ts
npm run verify
```

Integration fixtures use only loopback local dependencies and remove their own temporary courses/files. They cover bounded catalogue pages, active-version metadata, historical course/lesson routes, retained editions, lesson and reference ASTs, withdrawal, absent/mismatched IDs, drafts, UUID casing and invalid HTTP inputs. Existing content RLS tests additionally cover owner/member/anonymous visibility and direct write denial.

To try the endpoints manually, import a supported course using the documented trusted command, start `npm run dev:api`, then:

```sh
curl 'http://127.0.0.1:3001/api/v1/content/courses?limit=20'
curl 'http://127.0.0.1:3001/api/v1/content/course?slug=rate-limiter-python'
```

Use the returned stable course ID and edition version ID in `/outline?courseId=...&versionId=...`, then an outline lesson/reference slug in `/lesson` or `/reference` with the same IDs. No sign-in is required for published public content. Response text is public course data, not saved learner state. The API does not automatically import a course or enroll a visitor.

The [decision](../../decisions/0018-public-reading-apis.md) defines scope and client pinning responsibilities. Test execution results belong in BUILD_LOG.md; these commands alone do not claim a pass.
