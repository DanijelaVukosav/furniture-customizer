/**
 * The cushion configurator.
 *
 * BOUNDARY 2 (docs/architecture.md): this file is the ONLY legal import path into this
 * feature. Deep imports are what make it impossible to extract into a package later, so
 * they are rejected by eslint rather than discouraged by convention.
 */
export const CONFIGURATOR_FEATURE = "configurator" as const;
