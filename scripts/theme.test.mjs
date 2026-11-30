import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const css = readFileSync("frontend/src/app/theme.css", "utf8");
function tokens(block) {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
}
function luminance(hex) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
const light = tokens(css.match(/:root\s*\{([^}]+)\}/)[1]);
const dark = {
  ...light,
  ...tokens(css.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/)[1]),
};
for (const [name, palette] of Object.entries({ light, dark })) {
  test(`${name} theme meets contrast targets for its semantic pairings`, () => {
    for (const [foreground, background] of [
      ["text", "canvas"],
      ["text", "surface"],
      ["text-muted", "canvas"],
      ["text-muted", "surface"],
      ["text-muted", "accent-soft"],
      ["accent", "surface"],
      ["accent-text", "accent-soft"],
      ["insight-text", "insight"],
      ["text", "insight"],
      ["warning-text", "warning"],
      ["code-text", "code-bg"],
    ]) {
      const a = luminance(palette[foreground]);
      const b = luminance(palette[background]);
      assert.ok(
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
        `${foreground} on ${background}`,
      );
    }
    for (const foreground of ["control-border", "focus"]) {
      const a = luminance(palette[foreground]);
      const b = luminance(palette.surface);
      assert.ok(
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 3,
        foreground,
      );
    }
  });
}
