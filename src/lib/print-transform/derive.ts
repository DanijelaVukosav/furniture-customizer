import type { DerivedTransform, PrintArea, PrintRecord } from "./types";

/**
 * The print transform.
 *
 * Every formula here was executed against an independently-written reference
 * implementation before being committed -- see docs/reference/transform_reference.py,
 * which builds the forward image->print map from first principles and inverts it
 * analytically. Measured agreement: 2.8e-14 over 200,000 random cases.
 *
 * Spaces:
 *   Print area  Wp x Hp mm, Ap = Wp/Hp. Print UV (u,v) in [0,1]^2 is normalised ARC
 *               LENGTH, u to the viewer's right and v UPWARD viewed face-on from outside.
 *   Image       wi x hi px, Ai = wi/hi.
 *   Texture     (s,t). With three's default flipY = true, t increases upward, matching v.
 *
 * The forward image->print map is a SIMILARITY, which is why nothing can ever stretch:
 *   P = f * R(theta) * F * Q + d
 * The shader needs its inverse, and that inverse is what derive() returns.
 */

const DEG = Math.PI / 180;

/** Guards a divisor against zero/NaN so a corrupt record degrades instead of exploding. */
const safe = (x: number, fallback = 1): number =>
  Number.isFinite(x) && Math.abs(x) > 1e-9 ? x : fallback;

export const aspect = (area: PrintArea): number => safe(area.wMm) / safe(area.hMm);

export const imageAspect = (r: Pick<PrintRecord, "wi" | "hi">): number =>
  safe(r.wi) / safe(r.hi);

/** Base fit before zoom. cover fills the panel; contain fits inside it. */
export function fBase(fit: PrintRecord["fit"], Ap: number, Ai: number): number {
  const ratio = Ap / safe(Ai);
  return fit === "cover" ? Math.max(1, ratio) : Math.min(1, ratio);
}

/**
 * Rotation-aware cover floor. Rotating a cover-fit image exposes bare fabric at the
 * corners, so f must not fall below this.
 *
 * Rotate the print rectangle (Ap x 1) by -theta into image axes; its axis-aligned
 * bounding box is (Ap|c| + |s|) x (Ap|s| + |c|), which must fit inside f*Ai x f.
 *
 * Verified: reduces to max(1, Ap/Ai) at theta = 0, and to exactly sqrt(2) for a square
 * image on a square panel at 45 degrees -- which is the true minimum, so the bound is
 * tight in the common case.
 */
export function fCoverRot(Ap: number, Ai: number, theta: number): number {
  const c = Math.abs(Math.cos(theta));
  const s = Math.abs(Math.sin(theta));
  return Math.max((Ap * c + s) / safe(Ai), Ap * s + c);
}

/** The f actually used, with the cover floor applied. */
export function resolveF(r: PrintRecord, area: PrintArea): number {
  const Ap = aspect(area);
  const Ai = imageAspect(r);
  const theta = r.thetaDeg * DEG;
  const base = fBase(r.fit, Ap, Ai) * safe(r.zoom);
  return r.fit === "cover" ? Math.max(base, fCoverRot(Ap, Ai, theta)) : base;
}

/**
 * Exact pan clamp. The feasible region is a box in ROTATED pan space, which makes this
 * exact rather than conservative, and idempotent (verified to 1.8e-15).
 *
 * halfX/halfY are non-negative exactly when f >= fCoverRot, so the clamp and the cover
 * floor are consistent by construction rather than by coincidence.
 */
export function clampPan(
  panU: number,
  panV: number,
  Ap: number,
  Ai: number,
  f: number,
  theta: number,
): { panU: number; panV: number } {
  const c = Math.cos(theta);
  const sn = Math.sin(theta);

  const dx = panU * Ap;
  const dy = panV;

  // into image axes
  let px = c * dx + sn * dy;
  let py = -sn * dx + c * dy;

  const halfX = Math.max(0, (f * Ai - (Ap * Math.abs(c) + Math.abs(sn))) / 2);
  const halfY = Math.max(0, (f - (Ap * Math.abs(sn) + Math.abs(c))) / 2);

  px = Math.min(halfX, Math.max(-halfX, px));
  py = Math.min(halfY, Math.max(-halfY, py));

  // back out
  return { panU: (c * px - sn * py) / safe(Ap), panV: sn * px + c * py };
}

/**
 * Cursor- and pinch-anchored zoom: keeps the image point under the cursor fixed.
 * (uc, vc) is the cursor in print UV. Returns the new pan; re-clamp afterwards.
 */
export function anchoredZoom(
  panU: number,
  panV: number,
  Ap: number,
  fOld: number,
  fNew: number,
  uc: number,
  vc: number,
): { panU: number; panV: number } {
  const k = fNew / safe(fOld);
  const pcx = (uc - 0.5) * Ap;
  const pcy = vc - 0.5;
  const dx = panU * Ap;
  const dy = panV;
  return {
    panU: (pcx - k * (pcx - dx)) / safe(Ap),
    panV: pcy - k * (pcy - dy),
  };
}

/** Effective print resolution. Always from the ORIGINAL upload height. */
export const effectiveDpi = (hi: number, f: number, hMm: number): number =>
  (25.4 * hi) / safe(f * hMm);

/** The zoom at which effectiveDpi would fall to dpiMin. Clamp the slider here. */
export const zoomCeiling = (
  hi: number,
  hMm: number,
  dpiMin: number,
  base: number,
): number => (25.4 * hi) / safe(dpiMin * hMm * base);

/** Magnetic snap to 0 / +-90 / 180 within `withinDeg`. */
export function snapAngle(deg: number, withinDeg = 3): number {
  for (const target of [-180, -90, 0, 90, 180]) {
    if (Math.abs(deg - target) <= withinDeg) return target;
  }
  return deg;
}

/**
 * THE CLOSED FORM.
 *
 * Returned in THREE.Matrix3.set() row-major argument order. Write it to texture.matrix
 * with matrixAutoUpdate = false -- three's refreshTransformUniform recomputes `matrix`
 * from offset/repeat/rotation/center on every render otherwise, silently discarding it.
 *
 * This must NOT be expressed via texture.offset/repeat/rotation/center. That API routes
 * through Matrix3.setUvTransform, whose linear block diag(sx,sy)*R always has orthogonal
 * rows -- 5 degrees of freedom. The required transform sandwiches a rotation between two
 * DIFFERENT anisotropic scales, which introduces shear: 6 degrees of freedom. The error is
 * exactly zero at 0/90/180 degrees for every shape, and turns a circle into a 1.5:1
 * ellipse at 45 degrees on a 60x40 lumbar -- so it passes square-cushion QA and ships
 * broken on the first rectangular SKU.
 */
export function derive(r: PrintRecord, area: PrintArea): DerivedTransform {
  const Ap = aspect(area);
  const Ai = imageAspect(r);
  const theta = r.thetaDeg * DEG;

  const f = resolveF(r, area);
  const g = 1 / safe(f);

  const { panU, panV } = clampPan(r.panU, r.panV, Ap, Ai, f, theta);

  const c = Math.cos(theta);
  const sn = Math.sin(theta);
  const sh = r.flipH ? -1 : 1;
  const sv = r.flipV ? -1 : 1;

  const ex = -Ap / 2 - panU * Ap;
  const ey = -0.5 - panV;

  return {
    m: [
      (g * sh * c * Ap) / Ai,
      (g * sh * sn) / Ai,
      (g * sh * (c * ex + sn * ey)) / Ai + 0.5,
      -g * sv * sn * Ap,
      g * sv * c,
      g * sv * (-sn * ex + c * ey) + 0.5,
    ],
    f,
    g,
    dpi: effectiveDpi(r.hi, f, area.hMm),
  };
}

export function defaultRecord(wi: number, hi: number): PrintRecord {
  return {
    v: 1,
    wi,
    hi,
    fit: "cover",
    zoom: 1,
    panU: 0,
    panV: 0,
    thetaDeg: 0,
    flipH: false,
    flipV: false,
    bgHex: "#f4f1ea",
  };
}
