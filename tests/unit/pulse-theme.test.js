/**
 * Guards the Pulse rollout: the old neon styling (glow shadows, neon gradients,
 * scanlines, floating orbs, grid animation) must not come back in the stylesheets.
 */

import {expect, test} from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const cssRoot = path.resolve(here, "../../src/css");

function cssFiles(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return cssFiles(full);
    // admin.css is a separate admin page with its own styling
    return entry.name.endsWith(".css") && entry.name !== "admin.css" ? [full] : [];
  });
}

const sources = cssFiles(cssRoot).map((file) => ({
  name: path.relative(cssRoot, file),
  text: fs.readFileSync(file, "utf8"),
}));

test.describe("Pulse theme - no neon leftovers", () => {
  test("no glow text-shadow or drop-shadow declarations", () => {
    const offenders = sources.filter(({text}) =>
      /text-shadow:\s*0 0 \d+px/.test(text) || /drop-shadow\(/.test(text)
    );
    expect(offenders.map((o) => o.name)).toEqual([]);
  });

  test("no coloured zero-offset glow box-shadows", () => {
    const offenders = sources.filter(({text}) => /box-shadow:\s*0 0 \d+px rgba/.test(text));
    expect(offenders.map((o) => o.name)).toEqual([]);
  });

  test("no neon gradients (the dark page-fade overlay is allowed)", () => {
    const offenders = sources.filter(({text}) =>
      text.split("\n").some((line) => line.includes("linear-gradient(") && !line.includes("rgba(11, 13, 18"))
    );
    expect(offenders.map((o) => o.name)).toEqual([]);
  });

  test("retired background keyframes are gone", () => {
    const retired = ["backgroundShift", "gradientShift", "gridMove", "float", "glowPulse", "lightSweepLeft", "lightSweepRight", "scanline"];
    const found = sources.flatMap(({name, text}) =>
      retired.filter((k) => new RegExp(`@keyframes ${k}\\b`).test(text)).map((k) => `${name}:${k}`)
    );
    expect(found).toEqual([]);
  });
});
