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

const first = await page.evaluate(() => {
  const r = document.querySelectorAll("input[type=range]")[0];
  return {
    inputValue: document.querySelector("input[type=file]").value,
    min: r.min,
    max: r.max,
    disabled: r.disabled,
    label: document.body.innerText.includes("calibration.png"),
  };
});
check("artwork loaded", first.label);
check(
  "file input value cleared after pick (so the same file can be re-chosen)",
  first.inputValue === "",
  JSON.stringify(first.inputValue),
);
check(
  "zoom slider has usable travel",
  !first.disabled && Number(first.max) - Number(first.min) > 0.5,
  `min=${first.min} max=${first.max}`,
);

// Replace with the EXACT same file -- previously a silent no-op.
await page.evaluate(() => {
  window.__epochBefore = null;
});
const beforeEpoch = await page.evaluate(
  () => document.body.innerText.match(/calibration\.png[^\n]*/)?.[0] ?? "",
);
await uploadSameFile("calibration.png");
await page.waitForTimeout(1800);
const afterReplace = await page.evaluate(() => ({
  inputValue: document.querySelector("input[type=file]").value,
  label: document.body.innerText.match(/calibration\.png[^\n]*/)?.[0] ?? "",
  ready: /Izaberite drugu sliku/.test(document.body.innerText),
}));
check(
  "replacing with the same file keeps the design in a ready state",
  afterReplace.ready && afterReplace.label === beforeEpoch,
);

// Drive the zoom slider for real.
await page.evaluate(() => {
  const r = document.querySelectorAll("input[type=range]")[0];
  const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(r), "value");
  d.set.call(r, "250");
  r.dispatchEvent(new Event("input", { bubbles: true }));
  r.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(800);

const zoomed = await page.evaluate(() => {
  const t = document.body.innerText;
  const nums = [...document.querySelectorAll("input[type=number]")];
  return {
    zoomLabel: nums[0]?.value ?? null,
    dpi: t.match(/(\d+) DPI/)?.[1] ?? null,
    guidance:
      t.match(/Oštro do \d+%/)?.[0] ??
      t.match(/Već na početnom uvećanju[^\n]*/)?.[0] ??
      null,
  };
});
check("zoom actually changes", zoomed.zoomLabel === "250", `${zoomed.zoomLabel}%`);
check(
  "DPI falls as zoom rises (the warning is live, not a block)",
  Number(zoomed.dpi) > 0 && Number(zoomed.dpi) < 90,
  `${zoomed.dpi} DPI`,
);
check("quality guidance is shown", zoomed.guidance !== null, zoomed.guidance ?? "");

await page.screenshot({ path: "smoke.png" });
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
