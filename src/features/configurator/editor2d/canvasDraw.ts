import {
  aspect,
  clampPan,
  imageAspect,
  resolveF,
  type PrintArea,
  type PrintRecord,
} from "@/lib/print-transform";

/**
 * Canvas2D drawing shared by every flat view of the design: the print-area editor and the
 * shape chips.
 *
 * They go through one function on purpose. Two places drawing "the artwork in a print
 * rectangle" from the same record would drift apart on the first sign change, and the
 * whole point of the split-surface design is that the flat views and the WebGL texture
 * cannot disagree.
 */

/** Traces the cushion outline. Does NOT begin a path, so callers can clip or fill-rule it. */
export function traceSuperellipse(
  ctx: CanvasRenderingContext2D,
  n: number,
  w: number,
  h: number,
  steps = 240,
): void {
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const nx = Math.sign(c) * Math.abs(c) ** (2 / n);
    const ny = Math.sign(s) * Math.abs(s) ** (2 / n);
    const x = (nx / 2 + 0.5) * w;
    const y = (1 - (ny / 2 + 0.5)) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/**
 * Draws the artwork into a w x h print rectangle using the same f, pan and rotation the
 * texture matrix is built from.
 *
 * theta is counter-clockwise in UV space while canvas y points down, hence the negated
 * rotation. Pan is applied as (0.5 + panU, 0.5 - panV) because +panV moves the image UP.
 */
export function drawArtwork(
  ctx: CanvasRenderingContext2D,
  art: CanvasImageSource,
  record: PrintRecord,
  area: PrintArea,
  w: number,
  h: number,
): void {
  const Ap = aspect(area);
  const Ai = imageAspect(record);
  const f = resolveF(record, area);
  const th = (record.thetaDeg * Math.PI) / 180;
  const { panU, panV } = clampPan(record.panU, record.panV, Ap, Ai, f, th);

  const ih = f * h;
  const iw = ih * Ai;

  ctx.save();
  ctx.translate((0.5 + panU) * w, (0.5 - panV) * h);
  ctx.rotate(-th);
  ctx.scale(record.flipH ? -1 : 1, record.flipV ? -1 : 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(art, -iw / 2, -ih / 2, iw, ih);
  ctx.restore();
}
