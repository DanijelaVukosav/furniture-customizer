/**
 * The print transform: the single source of truth for where the customer's artwork sits
 * on the product. Shared by the WebGL texture, the 2D editor, and (Phase 4) the
 * server-side sharp print renderer.
 *
 * BOUNDARY 1 (docs/architecture.md): this directory imports nothing -- no three, no react,
 * no DOM. Pure functions over numbers, enforced by eslint rather than convention, because
 * the server print renderer cannot import a browser module.
 */
export const PRINT_RECORD_VERSION = 1 as const;

export type {
  DerivedTransform,
  FitMode,
  PrintArea,
  PrintRecord,
} from "./types";

export {
  anchoredZoom,
  aspect,
  clampPan,
  defaultRecord,
  derive,
  effectiveDpi,
  fBase,
  fCoverRot,
  imageAspect,
  resolveF,
  snapAngle,
  zoomCeiling,
} from "./derive";
