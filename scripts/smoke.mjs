/**
 * Manual smoke check against a running dev server.
 *
 *   ./node_modules/.bin/next dev -p 3100
 *   node scripts/smoke.mjs
 *
 * Drives the real UI: uploads artwork, replaces it with the SAME file (the case a file
 * input silently ignores unless its value is cleared), and moves the zoom slider.
 *
 * All three SwiftShader flags are required. Since ~Chrome 130 the automatic fallback is
 * gone: omit --enable-unsafe-swiftshader and WebGL context creation fails with a blank
 * canvas and NO console error, which would make this script pass while testing nothing.
 */
import { chromium } from "@playwright/test";

const URL = process.env.URL ?? "http://localhost:3100/";
const FLAGS = [
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
];

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: FLAGS });
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
await page.goto(URL, { waitUntil: "networkidle" });

// WebGL must really be alive, or every later assertion is meaningless.
const glVersion = await page.evaluate(() => {
  const c = document.createElement("canvas");
  const gl = c.getContext("webgl2");
  return gl ? gl.getParameter(gl.VERSION) : null;
});
check("WebGL2 context is available", glVersion !== null, String(glVersion));

const uploadSameFile = (name) =>
  page.evaluate(async (n) => {
    const res = await fetch("/dev/" + n);
    const file = new File([await res.blob()], n, { type: "image/png" });
    const input = document.querySelector("input[type=file]");
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, name);

await uploadSameFile("calibration.png");
await page.waitForTimeout(1800);

const readDesign = () =>
  page.evaluate(() => JSON.parse(document.querySelector("[data-design]").dataset.design));

const first = await page.evaluate(() => {
  const r = document.querySelectorAll("input[type=range]")[0];
  return {
    inputValue: document.querySelector("input[type=file]").value,
    min: r.min,
    max: r.max,
    disabled: r.disabled,
  };
});
const d0 = await readDesign();
check("artwork loaded", d0.ready === true, JSON.stringify(d0));
check(
  "file input value cleared after pick (so the same file can be re-chosen)",
  first.inputValue === "",
  JSON.stringify(first.inputValue),
);
check(
  "zoom slider has usable travel",
  !first.disabled && Number(first.max) / Number(first.min) >= 3,
  `min=${first.min} max=${first.max}`,
);

// Replace with the EXACT same file -- previously a silent no-op.
await page.evaluate(() => {
  window.__epochBefore = null;
});

await uploadSameFile("calibration.png");
await page.waitForTimeout(1800);
const afterReplace = await readDesign();
check(
  "replacing with the same file keeps the design in a ready state",
  afterReplace.ready === true,
  JSON.stringify(afterReplace),
);

// Drive the zoom slider for real.
await page.evaluate(() => {
  const r = document.querySelectorAll("input[type=range]")[0];
  const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(r), "value");
  d.set.call(r, "2.5");
  r.dispatchEvent(new Event("input", { bubbles: true }));
  r.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(800);

const zoomed = await readDesign();
const guidance = await page.evaluate(() =>
  /premala za ovu veličinu|zadovoljavajuća|Oštra štampa/.test(document.body.innerText),
);
check("zoom actually changes", Math.abs(zoomed.zoom - 2.5) < 0.02, `zoom ${zoomed.zoom}`);
check(
  "DPI falls as zoom rises (the warning is live, not a block)",
  zoomed.dpi > 0 && zoomed.dpi < d0.dpi,
  `${d0.dpi} -> ${zoomed.dpi} DPI`,
);
check("sharpness verdict is shown in words", guidance);

await page.screenshot({ path: "smoke.png" });
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
