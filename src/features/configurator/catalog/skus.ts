import type { CushionShape } from "../geometry/buildCushionGeometry";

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
export interface Sku {
  id: string;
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

export const SKUS: readonly Sku[] = [
  { id: "sq-40", priceRsd: 2490, shape: "square", widthCm: 40, heightCm: 40, label: "Kvadratni 40 × 40" },
  { id: "sq-45", priceRsd: 2790, shape: "square", widthCm: 45, heightCm: 45, label: "Kvadratni 45 × 45" },
  { id: "sq-50", priceRsd: 3190, shape: "square", widthCm: 50, heightCm: 50, label: "Kvadratni 50 × 50" },
  { id: "lu-30x50", priceRsd: 2890, shape: "lumbar", widthCm: 50, heightCm: 30, label: "Lumbalni 50 × 30" },
  { id: "lu-40x60", priceRsd: 3690, shape: "lumbar", widthCm: 60, heightCm: 40, label: "Lumbalni 60 × 40" },
  { id: "rd-40", priceRsd: 2690, shape: "round", widthCm: 40, heightCm: 40, label: "Okrugli ⌀ 40" },
  { id: "rd-45", priceRsd: 2990, shape: "round", widthCm: 45, heightCm: 45, label: "Okrugli ⌀ 45" },
] as const;

export const DEFAULT_SKU_ID = "sq-45";

/**
 * Shapes, each with its sizes.
 *
 * The flat seven-chip grid asked two questions at once and showed four canvases carrying no
 * new information: every square SKU renders at aspect 1.0, so cover-fit crops the artwork
 * identically in all three, and the same is true of both round sizes. Splitting shape from
 * size reduces the first decision to three genuinely different pictures, and lets price sit
 * beside size, which is the axis price actually varies on.
 */
export interface ShapeFamily {
  shape: CushionShape;
  skus: Sku[];
}

export const FAMILIES: readonly ShapeFamily[] = (() => {
  const order: CushionShape[] = ["square", "lumbar", "round", "rectangular"];
  return order
    .map((shape) => ({ shape, skus: SKUS.filter((s) => s.shape === shape) }))
    .filter((f) => f.skus.length > 0);
})();

export const familyOf = (sku: Sku): ShapeFamily =>
  FAMILIES.find((f) => f.shape === sku.shape) ?? FAMILIES[0];

/** The cheapest SKU, for the "from X" line. */
export const priceFloor = (): number => Math.min(...SKUS.map((s) => s.priceRsd));

export const dinars = new Intl.NumberFormat("sr-Latn-RS", {
  style: "currency",
  currency: "RSD",
  maximumFractionDigits: 0,
});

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
