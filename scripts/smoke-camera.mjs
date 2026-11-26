/**
 * Verifies the two interactions that were silently broken by guessed action codes:
 * the wheel must DOLLY (not OFFSET), and one finger must ROTATE on touch (not ZOOM).
 *
 * Reads the settled camera state off data-cam, so these are assertions about the camera
 * rather than guesses from pixels.
 */
import { chromium, devices } from "@playwright/test";

const FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const results = [];
const check = (n, ok, d = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? `  ${d}` : ""}`);
};

const browser = await chromium.launch({ args: FLAGS });

const readCam = (page) =>
  page.evaluate(() => {
    const el = document.querySelector("[data-cam]");
    const [d, a, p] = (el?.dataset.cam ?? "").split(",").map(Number);
    return { dist: d, az: a, pol: p };
  });

const settle = (page) => page.waitForTimeout(1400);

// ---------- desktop: wheel must zoom ----------
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 880 } });
  await page.goto("http://localhost:3100/", { waitUntil: "networkidle" });
  await settle(page);
  const before = await readCam(page);
  check("camera state is published", Number.isFinite(before.dist), JSON.stringify(before));

  await page.mouse.move(500, 440);
  await page.mouse.wheel(0, -600);
  await settle(page);
  const afterWheel = await readCam(page);
  check(
    "wheel zooms the preview",
    afterWheel.dist < before.dist - 0.01,
    `${before.dist} -> ${afterWheel.dist}`,
  );

  // left-drag must orbit, not pan
  await page.mouse.move(500, 440);
  await page.mouse.down();
  await page.mouse.move(640, 440, { steps: 12 });
  await page.mouse.up();
  await settle(page);
  const afterDrag = await readCam(page);
  check(
    "left drag orbits the preview",
    Math.abs(afterDrag.az - afterWheel.az) > 3,
    `az ${afterWheel.az} -> ${afterDrag.az}`,
  );

  // the zoom buttons must work too
  const d0 = (await readCam(page)).dist;
  await page.getByLabel("Udaljite prikaz").click();
  await settle(page);
  const d1 = (await readCam(page)).dist;
  check("zoom-out button works", d1 > d0 + 0.01, `${d0} -> ${d1}`);
  await page.close();
}

// ---------- mobile: one finger must turn the cushion ----------
{
  const page = await browser.newPage({ ...devices["Pixel 7"] });
  await page.goto("http://localhost:3100/", { waitUntil: "networkidle" });
  await settle(page);
  const before = await readCam(page);

  const box = await page.locator("[data-cam]").boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  // Real touch input via CDP. Synthetic TouchEvents are NOT enough: camera-controls v3
  // listens on pointer events, and only genuine touch input gets translated into
  // pointerType "touch" by the browser.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y, radiusX: 8, radiusY: 8, force: 1 }],
    });

  await touch("touchStart", cx, cy);
  for (let i = 1; i <= 12; i++) await touch("touchMove", cx + i * 11, cy);
  await touch("touchEnd", cx, cy);

  await settle(page);
  const after = await readCam(page);
  check(
    "one finger turns the cushion on a phone",
    Math.abs(after.az - before.az) > 3,
    `az ${before.az} -> ${after.az}`,
  );
  await page.close();
}

await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
