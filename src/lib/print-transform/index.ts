/**
 * The print transform: the single source of truth for where the customer's artwork sits
 * on the product, shared by the WebGL texture, the 2D editor, the 2D fallback renderer
 * and (Phase 4) the server-side sharp print renderer.
 *
 * BOUNDARY 1 (docs/architecture.md): this directory imports nothing — no three, no react,
 * no DOM. It is pure functions over numbers, and that is enforced by eslint, not by
 * convention. The server print renderer cannot import a browser module.
 */
export const PRINT_RECORD_VERSION = 1 as const;
