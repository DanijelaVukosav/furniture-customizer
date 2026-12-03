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

/**
 * Waits for the camera to actually come to rest at a new value.
 *
 * data-cam is written on `rest` only, so a fixed sleep reads the PREVIOUS settled value
 * whenever the transition outlasts it -- which looks exactly like "the control did
 * nothing" and is how a working feature gets reported as broken.
 */
async function settleTo(page, previous) {
  await page.waitForFunction(
    (prev) => document.querySelector("[data-cam]")?.dataset.cam !== prev,
    previous,
    { timeout: 8000 },
  );
  await page.waitForTimeout(150);
}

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

  // The face toggle is the control that DEMONSTRATES "printed on both sides", so it is a
  // claim the page makes and therefore worth asserting.
  // The presets are ABSOLUTE targets, so normalise to the front first -- comparing against
  // wherever a drag happened to leave the camera measures nothing.
  let raw = await page.evaluate(() => document.querySelector("[data-cam]").dataset.cam);
  await page.getByRole("button", { name: "Lice" }).click();
  await settleTo(page, raw);
  const azFront = (await readCam(page)).az;

  raw = await page.evaluate(() => document.querySelector("[data-cam]").dataset.cam);
  await page.getByRole("button", { name: "Poleđina" }).click();
  await settleTo(page, raw);
  const azBack = (await readCam(page)).az;
  const swung = Math.abs(Math.abs(azBack - azFront) - 180) < 15;
  check("the back view swings the cushion round", swung, `az ${azFront} -> ${azBack}`);
  // Both presets must be dead-on, not the three-quarter hero angle they were derived from.
  check(
    "the faces are frontal, not three-quarter",
    Math.abs(azFront) < 5 && Math.abs(Math.abs(azBack) - 180) < 5,
    `front ${azFront}, back ${azBack}`,
  );

  raw = await page.evaluate(() => document.querySelector("[data-cam]").dataset.cam);
  await page.getByRole("button", { name: "Lice" }).click();
  await settleTo(page, raw);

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
