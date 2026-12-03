# Adding a real piece of furniture

> Researched 2026-12-03 against live suppliers, competitor configurators and this codebase.
> The DPI arithmetic below was re-computed independently against `src/lib/print-transform/derive.ts`;
> everything else carries its confidence inline. Unverified claims are listed at the end and
> are not laundered into the plan.

## The short answer

**An armchair with the customer's photograph on it is not buildable — and the blocker is
arithmetic, not modelling.** Using this project's own `effectiveDpi(hi, f, hMm)` with
cover-fit at zoom 1:

| panel (arc size) | 8 MP | 12 MP | 24 MP | 48 MP |
|---|---|---|---|---|
| cushion 45 × 45 (466 mm) | 133 | 165 | 218 | 327 |
| **tabure face 40 × 40 (~408 mm)** | **152** | **188** | **249** | **374** |
| armchair seat ~55 × 60 | 104 | 128 | 169 | 254 |
| armchair inside back ~70 × 76 | **82** | **101** | 134 | 201 |
| armchair arm ~25 × 60 | 104 | 128 | 169 | 254 |
| round pouf side band (π·45 × 40) | **59** | **72** | 108 | 144 |
| headboard 120 × 60 | **69** | **85** | 127 | 169 |

This app already enforces `DPI_WARN = 150` and `DPI_BLOCK = 100`. **No armchair panel is
sharp from an ordinary phone photo.** A 12 MP photo on a 70 cm inside back lands at 101 DPI —
one point above our own refusal threshold. Reaching 150 DPI there needs an ~18.6 MP source.

Two further findings point the same way:

- **The inside back and inside arms have non-zero Gaussian curvature**, so no isometric flat
  development exists. That breaks the single principle the whole print pipeline rests on —
  that the UV island *is* the flat sewing pattern.
- **Nobody sells this.** Every configurator surveyed live (Bemz, Joybird, Vitra, Herman
  Miller, and the regional competitor Extraform) offers a curated tiling-fabric library and
  no photo upload. The market leader for photo poufs states on its own product page that
  *"the pattern will not match at the seams."*

So the honest move is a **different product, not a different implementation**.

## What to build instead

**A 40 × 40 × 40 cm upholstered tabure (puf) on four visible wooden legs.** Rigid core, five
printed show faces, one plain base, four legs.

It wins on five independent counts:

1. **Resolution.** A 40 cm face clears `DPI_WARN` from essentially every real upload — 152 DPI
   from an 8 MP photo, 188 from 12 MP. A square-ish 40–50 cm panel is the only panel shape a
   photograph is actually shaped like.
2. **The flat pattern is exact.** A planar panel over a firm core is its own flat pattern:
   zero Gaussian curvature, one small measurable crown correction. The preview cannot lie.
3. **No artist, no GLB, no commission.** It extends `buildCushionGeometry`'s existing
   superellipse-plus-inflation machinery to six faces of a box, so architecture decision 2
   (zero `.glb` files) survives and the UV contract stays unviolatable by construction.
4. **It fits the supplier.** UltraPrint Belgrade caps a single textile print at 100 × 150 cm
   (verified). A 40 cm panel with bleed and seam allowance is 450 mm square; six nest in
   0.90 running metres. A 50 cm *round* pouf band is 1,571 mm and does not fit at all.
5. **It forces the right engineering.** Five print areas buy the multi-panel design record,
   the panel picker, per-panel DPI and the one-texture-many-clones material pattern — exactly
   what an armchair, ottoman or headboard would each need, bought on the cheapest object.

**It is furniture, which was the complaint.** Visible wooden legs and a rigid core are what
separate it from a floor cushion, and it sits in a live Serbian retail category (tabure/puf,
1,999–8,999 RSD at Emmezeta and XXXLesnina, verified).

**The honest objection:** a tabure is not an armchair. The pitch is that it is the piece that
*makes* an armchair reachable, ships in ~6 engineer-weeks with zero art spend, and is the
first catalogue item that is furniture rather than soft goods.

### Why not the round pouf

It is the shape most prior art points at, because its side band is a true cylinder with an
exact unwrap. Rejected on four counts: its only large print surface is a 3.5:1 panoramic band
at **72 DPI** from a phone photo; its other surface is the lid, which is the face you sit on
and cannot see; a crowned disc is the worst distortion case in this codebase's own shape
family; and the 50 cm band exceeds the supplier's print width. The vendor who actually sells
this product gives the round form **2** print areas and the square form **5**.

## The pipeline

The thing that makes this different from the rejected five-pillows trial: **it starts in the
workshop with a paper pattern and a tape measure.** The 3D is built to agree with the
measurement, never the other way round.

| stage | who | output | acceptance test |
|---|---|---|---|
| **A — Workshop template** | engineer + tapetar, ½ day on site | six normalised 2D panel outlines, finished dimensions, seam allowance, core spec | re-measure six named points per panel against the physical template, max error ≤ 1 mm |
| **B — Calibration sample** | bureau + tapetar | measured arc length per panel | predicted arc length within **2%** of measured, residual after one per-panel scale factor within ±1.5 mm at all nine points |
| **C — Catalogue entry** | engineer | measured numbers typed into `PanelSpec.printAreaMm` | catalogue matches the generator to 0.5 mm, asserted in CI |
| **D — Geometry** | engineer | six crowned planar panels | inextensibility `max\|r−1\| ≤ 0.02`, UV island fills `[0,1]²` |
| **E — Preview + editor** | engineer | five independent crops of one upload | GPU texture count proves clones share one Source |
| **F — Sample loop** | all | one physical unit matching the preview | side-by-side photo vs render |

Stage B is the gate. It retires open question #4 in `architecture.md` and is the only reason
any DPI number or print file downstream is real.

## Phases

| phase | goal | size | external |
|---|---|---|---|
| **0 — Workshop truth** | replace every estimated number with a measured one, before any product code | 0.5 wk | €150–400 |
| **1 — Multi-panel architecture** | generalise the design record from one panel to N, with the cushion as the regression test | 2–2.5 wk | €0 |
| **2 — The tabure, end to end** | one new SKU: geometry, preview, editor, price, physical sample | 1.5–2 wk | €80–200 |
| **3 — Asset contract + validator** | accept or reject a stranger's GLB in 30 s with a named reason | 1.5 wk | €0 |
| **4 — Armchair, gated and re-scoped** | curated-fabric configurator, at most one photo-printed hero panel | 3–4 wk | €500–3,200 art |

**Total to a shippable furniture SKU: 5.5–6.5 engineer-weeks, €230–600 external.**

Phase 1's acceptance test is the one worth quoting: `git diff --stat src/lib/print-transform/`
must come back **empty**, and every existing cushion visual baseline must be byte-identical.
The cushion becomes a one-group, two-panel instance of the new types and must behave exactly
as before.

Phase 3 exists so the armchair can be *bought* safely later rather than discovered
expensively. Its acceptance test is six deliberately-broken mutant assets, each rejected with
the correct named reason — including a UV0 replaced by a conformal unwrap, which is the
failure a static render cannot show you.

## What changes in the code

`src/lib/print-transform/` changes by **zero lines**. That is the architecture paying out —
`derive(record, area)` is already parameterised per panel, so you call it N times and store
the results in a map.

The one new concept is **`designGroup`**: records, derived transforms and print areas become
maps keyed by group. The cushion is one group; the tabure is five. One record per *product*
cannot work (panels of different aspect would each crop identically and distort to their own
shape — the exact failure of the rejected trial), and one record per *panel* duplicates work
for genuinely paired panels.

**New:** `geometry/productModel.ts`, `geometry/buildBoxCushionGeometry.ts`,
`geometry/geometryCache.ts`, `preview3d/usePrintTextures.ts`, `preview3d/ProductMesh.tsx`,
`editor2d/PanelPicker.tsx`, `scripts/verify-asset.mjs`.

**Heavy:** `store/useDesignStore.ts` (maps + `activeGroup`), `catalog/skus.ts` → `products.ts`.

**Medium:** `PrintAreaEditor.tsx` (outline from `PanelSpec`, not `EXPONENT[shape]`),
`Controls.tsx` (`Sharpness` becomes worst-of-N and names the panel), `PreviewCanvas.tsx`
(camera and faces move into the SKU).

**Untouched:** `canvasDraw.ts`, `fabric.ts`, `buildCushionGeometry.ts`,
`docs/reference/transform_reference.py` and the whole maths suite.

### Runtime notes worth not rediscovering

- **One `CanvasTexture` Source, one `clone()` per panel.** The GPU-texture cache key excludes
  `matrix` and `channel`, so four panels cost 12 MB instead of 48 MB. Four independent uploads
  would be GPU OOM territory on a 4 GB handset.
- **A shared printed material cannot work.** The matrix lives on the Texture, referenced by
  the material's `map` slot — one material means one crop on every panel.
- **Print areas live in the typed catalogue, not read from the GLB at runtime.**
  `useDesignStore` builds `INITIAL_AREA` synchronously at module scope; making that async
  would leave the flat editor unable to draw until the 3D layer loads.
- **meshopt, not Draco.** drei's `useGLTF` hardcodes a `gstatic.com` Draco decoder fetch — a
  third-party request at parse time on an EU-adjacent consumer site. meshopt is ~7.7 kB gzip
  against Draco's ~74.8 kB.
- **`ContactShadows` must be `frames={1}`.** The default is `Infinity`: three extra full
  render passes on every frame of an orbit drag.

## When to stop

Each is checkable before serious money is spent.

1. **The bureau's DPI number kills the armchair.** Ask, in writing, for warn-below and
   refuse-below DPI for a panel over 50 cm. If the answer is 150 or higher, the photo-printed
   armchair is permanently dead and no modelling changes that. The tabure is unaffected.
2. **The physical measurement kills the premise.** If measured arc length deviates > 5% from
   prediction *and* the residual cannot be absorbed by one scale factor per panel, the preview
   cannot be made honest for this construction — stop at cushions.
3. **No pattern, no object, no project.** If the workshop will not supply cutting templates or
   lend a unit to measure, stop. Commissioning geometry blind is exactly how the five-pillows
   trial happened.
4. **The margin kills the tabure.** Landed cost is €40–70, so it must retail around
   9,900–11,900 RSD against generic tabures at 1,999–8,999 RSD. If the client will not price
   there, stay with cushions and spend the engineering on conversion.
5. **The seam answer kills the product design.** Ask the client directly whether they accept
   that the print stops at every seam and does not continue across it.

## Questions only you can answer

| question | who | needed by |
|---|---|---|
| Warn-below / refuse-below DPI for panels over 50 cm, in writing | print bureau | Phase 0 |
| The actual cutting templates, or a unit to measure | workshop | Phase 0 |
| Do you accept that the print stops at each seam? | client | Phase 0 |
| One upload crop-placed per face, or a separate upload per face? | client | Phase 1 |
| Retail price, against €40–70 landed cost | client | Phase 0 |
| Named reference Android handset (still open from `architecture.md`) | client | Phase 2 |
| Leg material options (oak / walnut / black)? | client | Phase 2 |

## Not verified

Do not treat these as facts:

- **All engineering estimates** are derived from the file-by-file change list and are not
  calibrated against this team's velocity.
- **All freelance rate bands** (Serbian ~€30–45/h, EU agency ~€60–90/h, armchair art
  €500–3,200) are market-listing-derived, not quotes.
- **The crown correction for a planar tabure face** (modelled 0–4%) is entirely unmeasured.
  It is the largest technical unknown and the whole point of the Phase 0 sample.
- **Core, fill and wooden-leg cost of €8–15/unit** is a guess with no supplier behind it.
- **Whether 300–350 gsm printed polyester is obtainable in Serbia** and at what price. The
  verified 16–22 €/m² rate is for 160–220 g/m² banner goods, which is not upholstery cloth.
- **Printed-fabric abrasion resistance.** Published Martindale figures are measured on
  *unprinted* base cloth. Quoting a base-cloth rub number on a listing would be misleading.
- **EN 1021 ignitability applicability under Serbian law.** No source addressed Serbia.
- **All armchair panel dimensions** used in the DPI table are plausible trade figures, not
  this client's chair. The conclusion is robust to reasonable variation, but the exact
  numbers are not this client's.
