import type { PrintArea } from "@/lib/print-transform";

import {
  getCushionGeometry,
  type CushionParams,
  type CushionGeometryResult,
} from "./buildCushionGeometry";

/**
 * The product contract.
 *
 * This is the piece the plan called for so that a second furniture category would be a
 * configuration change rather than a configurator rewrite. A cushion is one printable
 * panel; an armchair is several. Nothing downstream needs to know which it is looking at.
 *
 * An armchair is assembled from the SAME pillow generator as a cushion, with each part
 * given its own dimensions and a rigid transform. That is not a shortcut -- it is what
 * makes the print correct on an armchair at all: every part arrives with a print island
 * filling [0,1]^2, arc-length UVs, and its own real panel dimensions for the DPI maths.
 * An authored GLB would have to be hand-unwrapped to the same contract.
 */
export interface ProductPart {
  id: string;
  /** Reuses the pillow generator; each part is its own cushion. */
  params: CushionParams;
  position: [number, number, number];
  /**
   * Euler XYZ, radians. ROTATION ONLY -- never scale. A non-uniform scale would stretch
   * the weave anisotropically and ovalise the corner radius, with no shader-level fix.
   */
  rotation?: [number, number, number];
  /** Whether the customer's artwork is printed on this part. */
  printable: boolean;
  /**
   * The part whose print area drives the editor, the DPI readout and the shape chip.
   * Exactly one printable part must carry this.
   */
  primary?: boolean;
}

export interface ProductModel {
  kind: "procedural";
  /** Overall bounds in metres, used to frame the camera. */
  size: { w: number; h: number; d: number };
  /** Vertical offset applied to the whole product so it sits centred in frame. */
  centreY: number;
  parts: ProductPart[];
}

export interface BuiltPart extends ProductPart {
  built: CushionGeometryResult;
}

/** A single cushion: one part, printed on both faces. */
export function cushionModel(
  widthCm: number,
  heightCm: number,
  shape: CushionParams["shape"],
): ProductModel {
  const w = widthCm / 100;
  const h = heightCm / 100;
  return {
    kind: "procedural",
    size: { w, h, d: 0.15 },
    centreY: 0,
    parts: [
      {
        id: "panel",
        params: { w, h, shape },
        position: [0, 0, 0],
        printable: true,
        primary: true,
      },
    ],
  };
}

/**
 * A soft club armchair, composed of five pillows.
 *
 * Dimensions are a real chair's: roughly 82 cm wide, 76 cm tall, 84 cm deep. The base is
 * plain fabric -- it is the part nobody wants a photograph on, and leaving it unprinted
 * gives the eye somewhere to rest. The seat is primary because it is the largest piece of
 * print and the one the customer looks at.
 */
export function armchairModel(): ProductModel {
  // Parts are sized and placed so they OVERLAP at every joint. Furniture that almost
  // touches reads as a pile of cushions; a few centimetres of intersection reads as one
  // upholstered object.
  const ARM_X = 0.3;
  const ARM_T = 0.2;

  return {
    kind: "procedural",
    size: { w: 0.84, h: 0.8, d: 0.86 },
    centreY: 0.4,
    parts: [
      {
        // A recessed plinth: a flat slab (large p confines curvature to the rim), set
        // NARROWER than the seat so it tucks underneath. Tucking it under hides the joint
        // entirely, which is what modern upholstery does and what stops two stacked
        // pillows from showing daylight between their tapering rims.
        id: "base",
        params: {
          w: 0.5,
          h: 0.54,
          shape: "square",
          thickness: 0.22,
          profile: { p: 14, q: 0.3, ear: 0.06 },
        },
        position: [0, 0.26, 0.01],
        rotation: [-Math.PI / 2, 0, 0],
        printable: false,
      },
      {
        id: "seat",
        params: { w: 0.6, h: 0.62, shape: "rectangular", thickness: 0.17 },
        position: [0, 0.4, 0.02],
        rotation: [-Math.PI / 2, 0, 0],
        printable: true,
        primary: true,
      },
      {
        id: "back",
        params: { w: 0.6, h: 0.5, shape: "rectangular", thickness: 0.17 },
        // Low enough to bury its bottom edge in the seat, and reclined the way a real
        // backrest leans away from the sitter.
        position: [0, 0.6, -0.23],
        rotation: [-0.19, 0, 0],
        printable: true,
      },
      {
        id: "arm-left",
        params: { w: 0.64, h: 0.26, shape: "lumbar", thickness: ARM_T },
        // Rotated so the pillow's length runs front-to-back and its height stays vertical.
        position: [-ARM_X, 0.52, 0],
        rotation: [0, Math.PI / 2, 0],
        printable: true,
      },
      {
        id: "arm-right",
        params: { w: 0.64, h: 0.26, shape: "lumbar", thickness: ARM_T },
        position: [ARM_X, 0.52, 0],
        rotation: [0, Math.PI / 2, 0],
        printable: true,
      },
    ],
  };
}

/** Builds every part's geometry. Each part is cached by its own parameters. */
export function buildProduct(model: ProductModel): BuiltPart[] {
  return model.parts.map((part) => ({ ...part, built: getCushionGeometry(part.params) }));
}

/**
 * The print area the editor works in: the primary printable part's panel arc lengths.
 * Other printable parts cover-fit the same artwork to their own dimensions, which is what
 * an upholsterer does with one bolt of printed fabric.
 */
export function primaryPrintArea(model: ProductModel): PrintArea {
  const part = model.parts.find((p) => p.printable && p.primary) ?? model.parts[0];
  return getCushionGeometry(part.params).printArea;
}
