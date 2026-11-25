/**
 * One-off visual check: load artwork, pick a view, screenshot the 3D pane only.
 *   node scripts/shot.mjs [skuId] [viewLabel] [outfile]
 */
import { chromium } from "@playwright/test";

const [sku = "sq-45", view = "3/4", out = "shot.png"] = process.argv.slice(2);

const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
await page.goto("http://localhost:3100/", { waitUntil: "networkidle" });

await page.evaluate((s) => {
  const el = document.querySelector("select");
  const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value");
  d.set.call(el, s);
  el.dispatchEvent(new Event("change", { bubbles: true }));
}, sku);
await page.waitForTimeout(600);

await page.evaluate(async () => {
  const res = await fetch("/dev/calibration.png");
  const file = new File([await res.blob()], "calibration.png", { type: "image/png" });
  const input = document.querySelector("input[type=file]");
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(2000);

await page.evaluate((label) => {
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent.trim() === label)
    ?.click();
}, view);
await page.waitForTimeout(1800);

const pane = page.locator("section").first();
await pane.screenshot({ path: out });
console.log(`wrote ${out}  (sku=${sku} view=${view})`);
await browser.close();
