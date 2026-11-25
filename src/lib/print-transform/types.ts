/**
 * BOUNDARY 1 (docs/architecture.md): nothing in this directory imports three, react or the
 * DOM. These are pure values over numbers, shared by the WebGL texture, the 2D editor and
 * (Phase 4) the server-side sharp print renderer.
 */

export type FitMode = "cover" | "contain";

/**
 * The persisted design. Deliberately DIMENSIONLESS: switching a 40x40 cushion to a 50x50
 * keeps the design visually identical with no recomputation, which is what customers
 * expect and what a millimetre-based record silently breaks.
 */
export interface PrintRecord {
  readonly v: 1;
  /** Original upload width in px, post-EXIF. Never the downscaled preview texture. */
  wi: number;
  /** Original upload height in px, post-EXIF. Drives every DPI calculation. */
  hi: number;
  /** MVP forces "cover"; the math supports "contain" so Phase 1.1 is a UI change. */
  fit: FitMode;
  /** 1.0 = the base fit. >1 zooms in. */
  zoom: number;
  /** + moves the image RIGHT, measured in print-WIDTHS. */
  panU: number;
  /** + moves the image UP, measured in print-HEIGHTS. */
  panV: number;
  /** + is counter-clockwise as the customer sees it on the cushion. */
  thetaDeg: number;
  flipH: boolean;
  flipV: boolean;
  /** Fill behind an under-covering image. Unused while fit is forced to "cover". */
  bgHex: string;
}

/**
 * The printable panel's physical size.
 *
 * These are ARC LENGTHS across the stuffed panel, not the cushion's finished face
 * dimensions. Fabric is inextensible: you print flat, sew, then stuff, so arc length on
 * the inflated surface equals distance on the flat cut panel. A "40 x 40 cm" cushion's
 * front panel measures more like 44-46 cm across the bulge. Feed it the finished 400 mm
 * and every effective-DPI number is overstated by roughly 10-15%.
 *
 * buildCushionGeometry() reports these as a by-product of walking the grid.
 */
export interface PrintArea {
  /** Panel arc length across, in mm. */
  wMm: number;
  /** Panel arc length down, in mm. */
  hMm: number;
}

export interface DerivedTransform {
  /**
   * The UV matrix, in THREE.Matrix3.set() ROW-MAJOR argument order:
   * [m11, m12, m13, m21, m22, m23]. The third row is always [0, 0, 1].
   */
  readonly m: readonly [number, number, number, number, number, number];
  /** Printed image height / print area height. The one scalar everything reduces to. */
  readonly f: number;
  /** 1 / f. */
  readonly g: number;
  /** Effective print resolution in DPI at this f, from the ORIGINAL upload pixels. */
  readonly dpi: number;
}
