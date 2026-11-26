import type { CushionShape } from "../geometry/buildCushionGeometry";
import { armchairModel, cushionModel, type ProductModel } from "../geometry/productModel";

/**
 * The product catalogue.
 *
 * MVP #1 has no database, so this typed table IS the catalogue. Its shape deliberately
 * matches the Phase-2 `product_variants` table (docs/architecture.md), so moving it into
 * Postgres is a data migration with no re-modelling.
 *
 * OPEN (product owner): the real SKU list. These are placeholders. The list MUST keep at
 * least one non-square shape -- that is the only configuration that exercises the shear
 * path in the texture matrix, where the error is exactly zero at 0/90/180 degrees and
 * peaks at 45.
 */
export type ProductKind = "cushion" | "armchair";

export interface Sku {
  id: string;
  kind: ProductKind;
  shape: CushionShape;
  /** Finished face size in cm, as the customer sees it advertised. */
  widthCm: number;
  heightCm: number;
  label: string;
  /**
   * Whole dinars. RSD has ZERO fraction digits in CLDR, so prices are integers -- never
   * store these as a float.
   *
   * OPEN (product owner): these are placeholders. Real prices, and whether price is shown
   * during customisation at all, are a business decision.
   */
  priceRsd: number;
}

/**
 * Resolves a SKU to its product model. This is the only place the catalogue knows the
 * difference between a cushion and an armchair -- everything downstream consumes parts.
 */
export const modelFor = (sku: Sku): ProductModel =>
  sku.kind === "armchair"
    ? armchairModel()
    : cushionModel(sku.widthCm, sku.heightCm, sku.shape);

export const SKUS: readonly Sku[] = [
  { id: "sq-40", kind: "cushion", priceRsd: 2490, shape: "square", widthCm: 40, heightCm: 40, label: "Kvadratni 40 × 40" },
  { id: "sq-45", kind: "cushion", priceRsd: 2790, shape: "square", widthCm: 45, heightCm: 45, label: "Kvadratni 45 × 45" },
  { id: "sq-50", kind: "cushion", priceRsd: 3190, shape: "square", widthCm: 50, heightCm: 50, label: "Kvadratni 50 × 50" },
  { id: "lu-30x50", kind: "cushion", priceRsd: 2890, shape: "lumbar", widthCm: 50, heightCm: 30, label: "Lumbalni 50 × 30" },
  { id: "lu-40x60", kind: "cushion", priceRsd: 3690, shape: "lumbar", widthCm: 60, heightCm: 40, label: "Lumbalni 60 × 40" },
  { id: "rd-40", kind: "cushion", priceRsd: 2690, shape: "round", widthCm: 40, heightCm: 40, label: "Okrugli ⌀ 40" },
  { id: "rd-45", kind: "cushion", priceRsd: 2990, shape: "round", widthCm: 45, heightCm: 45, label: "Okrugli ⌀ 45" },
  // First product outside the cushion category -- the test of whether the panels contract
  // actually holds. widthCm/heightCm describe the overall piece, not a print panel.
  { id: "ac-01", kind: "armchair", priceRsd: 36900, shape: "rectangular", widthCm: 84, heightCm: 78, label: "Fotelja" },
] as const;

export const DEFAULT_SKU_ID = "sq-45";

export const findSku = (id: string): Sku =>
  SKUS.find((s) => s.id === id) ?? SKUS.find((s) => s.id === DEFAULT_SKU_ID) ?? SKUS[0];

/**
 * Resolution thresholds.
 *
 * OPEN (print bureau): these are an industry rule of thumb for dye-sublimation on textile
 * and are UNVERIFIED for this process. They are config rather than constants precisely so
 * that dropping in the bureau's real numbers is a one-line change. Ask for two values:
 * warn-below and refuse-below.
 */
export const DPI_WARN = 150;
export const DPI_BLOCK = 100;
