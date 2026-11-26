/**
 * One-off visual check: load artwork, pick a view, screenshot the 3D pane only.
 *   node scripts/shot.mjs [skuId] [viewLabel] [outfile]
 */
import { chromium } from "@playwright/test";

const [sku = "sq-45", view = "3/4", out = "shot.png"] = process.argv.slice(2);

const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: {
    width: Number(process.env.W ?? 1500),
    height: Number(process.env.H ?? 900),
  },
  deviceScaleFactor: Number(process.env.DSF ?? 1),
  isMobile: process.env.W ? Number(process.env.W) < 600 : false,
  hasTouch: process.env.W ? Number(process.env.W) < 600 : false,
});
await page.goto("http://localhost:3100/", { waitUntil: "networkidle" });

// The shape picker is a row of silhouette buttons, not a <select>: find the one whose
// label matches "W x H".
const SIZES = {
  "sq-40": "40 \u00d7 40",
  "sq-45": "45 \u00d7 45",
  "sq-50": "50 \u00d7 50",
  "lu-30x50": "50 \u00d7 30",
  "lu-40x60": "60 \u00d7 40",
  "rd-40": "40 \u00d7 40",
  "rd-45": "45 \u00d7 45",
  "ac-01": "84 \u00d7 78",
};
await page.evaluate((label) => {
  const btn = [...document.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === label,
  );
  if (!btn) throw new Error("no shape chip labelled " + label);
  btn.click();
}, SIZES[sku] ?? "45 \u00d7 45");
await page.waitForTimeout(600);

await page.evaluate(async (name) => {
  const res = await fetch("/dev/" + name);
  const file = new File([await res.blob()], name, { type: "image/png" });
  const input = document.querySelector("input[type=file]");
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}, process.env.IMG ?? "calibration.png");
await page.waitForTimeout(2000);

await page.evaluate((label) => {
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent.trim() === label)
    ?.click();
}, view);
await page.waitForTimeout(1800);

if (process.env.SCROLL) {
  await page.evaluate((y) => {
    const panel = [...document.querySelectorAll("div")].find(
      (d) => d.scrollHeight > d.clientHeight + 40 && d.clientHeight > 300,
    );
    if (panel) panel.scrollTop = Number(y);
  }, process.env.SCROLL);
  await page.waitForTimeout(400);
}

// Section components render as <section>, so target the stage explicitly; pass
// FULL=1 to capture the whole viewport instead.
if (process.env.FULL) {
  await page.screenshot({ path: out });
} else {
  await page.locator(".stage").first().screenshot({ path: out });
}
console.log(`wrote ${out}  (sku=${sku} view=${view})`);
await browser.close();
