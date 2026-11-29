import assert from "node:assert/strict";
import { test } from "node:test";
import { ESLint } from "eslint";

const eslint = new ESLint();
for (const dependency of [
  "../../server/local.js",
  "../../api/v1/health.js",
  "node:fs",
  "pg",
]) {
  test(`browser imports reject ${dependency}`, async () => {
    const [result] = await eslint.lintText(
      `import value from "${dependency}"; export default value;`,
      { filePath: "src/app/boundary.tsx" },
    );
    assert.ok(
      result.messages.some(
        (message) => message.ruleId === "no-restricted-imports",
      ),
    );
  });
}
test("browser imports allow shared contracts", async () => {
  const [result] = await eslint.lintText(
    'import value from "../contracts/identity.js"; export default value;',
    { filePath: "src/app/boundary.tsx" },
  );
  assert.equal(result.errorCount, 0);
});
