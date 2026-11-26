/**
 * The cushion configurator.
 *
 * BOUNDARY 2 (docs/architecture.md): this file is the ONLY legal import path into this
 * feature. Deep imports are rejected by eslint rather than discouraged by convention,
 * because they are what would make extracting this into a package expensive later.
 */
export const CONFIGURATOR_FEATURE = "configurator" as const;

export { ConfiguratorPage } from "./ConfiguratorPage";
export { ShapeShelf } from "./ShapeShelf";
export { SiteHeader } from "./SiteHeader";
export { SKUS, findSku, type Sku } from "./catalog/skus";
export {
  EXPONENT,
  buildCushionGeometry,
  getCushionGeometry,
  type CushionParams,
  type CushionShape,
} from "./geometry/buildCushionGeometry";
