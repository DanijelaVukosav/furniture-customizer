import { describe, expect, it } from "vitest";

import { PRINT_RECORD_VERSION } from "./index";

/**
 * Stage 0 smoke test: proves the `math` project is wired up and genuinely DOM-free.
 *
 * The real suite arrives in Stage 1 as ports of the 17 proofs in
 * docs/reference/transform_reference.py. That file is an independently-written reference
 * implementation -- it builds the forward image->print map from first principles and
 * inverts it analytically -- rather than a restatement of the closed form it validates.
 * That independence is what makes the ported assertions worth anything.
 */
describe("print-transform module", () => {
  it("exposes a record version so a stored design can be migrated", () => {
    expect(PRINT_RECORD_VERSION).toBe(1);
  });

  it("runs with no DOM present, as Boundary 1 requires", () => {
    expect(typeof globalThis.document).toBe("undefined");
  });
});
