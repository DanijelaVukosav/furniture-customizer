# MVP #1 Specification — The 3D Print Configurator

> Generated from the approved implementation plan on 2026-11-25.
> Every package version in this document was verified against the npm registry on that date;
> every formula below was executed, not merely derived. See `architecture.md` for the
> system-level picture and the phased roadmap.


## Purpose

MVP #1 is the core of the product: pick a cushion shape and size, upload artwork, position it
(pan / zoom / rotate / flip / centre / reset), and see a realistic interactive 3D preview of the
printed cushion. No backend, no checkout, no admin — those are Phases 2 and 3, planned in
`architecture.md`.

The transform mathematics in [The core mechanism](#the-core-mechanism) is the highest-risk and most
reusable part of the system: the same numbers drive the 3D preview, the 2D editor, and the Phase-4
300-DPI print file. It is specified here in full, with the tolerances it was measured against.

## Scope decisions (locked by the product owner)

| # | Decision | Chosen |
|---|---|---|
| 1 | MVP backend | **None.** Image stays in the browser; the design's parameters round-trip through the URL. Data model designed now so Phase 2 adds persistence without a rewrite. |
| 2 | Cushion 3D models | **Procedural geometry generated at runtime.** Zero `.glb` files. A `ProductModel` contract keeps authored GLBs a config change for Phase 5 armchairs. |
| 3 | Image placement surface | **A flat 2D print-area editor owns every artwork transform; the 3D canvas owns only the camera.** No mode toggle, no modifier key, both visible at once. |
| 4 | Print sides | **Both faces, same image.** One design record drives two panels. |
| 5 | Fit mode | **Cover only.** The artwork always fills the panel; no zoom-out past fit, therefore no shader work in the MVP. |
| 6 | Rotation | **Free and continuous**, with magnetic snap to 0 / ±90 / 180° within 3°, plus a numeric degree field. |
| 7 | Repository | **A single Next.js app.** No workspace, no Turborepo; the configurator is isolated behind one mechanically-enforced import boundary. |
| 8 | MVP extras | **In:** shape + size selector, Serbian UI from day one, low-resolution (DPI) warning. **Out:** snapshot/download button (returns in Phase 2 as the order thumbnail). |

### What decision 4 costs, and why it is called out here

"Both faces, same image" is cheap in the transform layer — one `PrintRecord`, one texture, one matrix — but
it imposes a **geometry** requirement that is easy to miss and ugly to discover late: the back panel's UV
island must be **mirrored in `u`** relative to a naive continuation of the front sheet. Unwrap the two
panels as one continuous sheet and the artwork reads **backwards** the moment the customer orbits round the
back — which, with both faces printed, is now a view that sells the product. This gets an explicit sign
convention in the geometry spec and a dedicated test.

### What decision 5 buys

Forcing cover-fit means sampled UVs **provably** never leave `[0,1]²` (verified over 300,000 random
states × 4 print corners, zero escapes). That removes an entire class of edge-smear bugs *and* removes the
need to patch three.js's `map_fragment` shader chunk via `onBeforeCompile` — string surgery against
engine internals, coupled to an exact `three` version. The math still supports `contain` as a single
branch, so Phase 1.1 can enable it with a UI change plus a ~15-line shader patch.

---

## The core mechanism

> This is the heart of the product. It is specified here in full because it is both the highest-risk and
> the most reusable part of the system — the same numbers drive the 3D preview, the 2D editor, and the
> Phase-4 300-DPI print file.

### Spaces and conventions

**Print area** `Wp × Hp` mm, `Ap = Wp / Hp`.

> **`Wp`/`Hp` are the arc lengths across the stuffed panel, not the finished face dimensions.** Fabric is
> inextensible: you print on a flat panel, sew it, then stuff it, so arc length on the inflated surface
> equals distance on the flat cut panel. A "40 × 40 cm" cushion's front panel measures more like 44–46 cm
> across the bulge. Use the finished 400 mm and every effective-DPI number is overstated by roughly
> 10–15%, the resolution warning passes images that print soft, and the generated print file comes back
> physically too small. The procedural generator computes these arc lengths as a by-product — they are the
> authoritative print-area dimensions, stored on the product variant.
>
> The 10–15% figure is an **estimate from first principles, not a measurement.** It must be validated by
> printing a regular grid, sewing and stuffing one physical cushion, and measuring it. Until then all DPI
> thresholds are provisional, and no correction factor gets hard-coded.

**Print UV** `(u,v) ∈ [0,1]²` = normalised **arc length**, `u` to the viewer's right and `v` upward when
the panel is viewed face-on **from outside**. Arc length rather than footprint projection is what makes the
preview honest: the print visibly compresses toward the bulge, exactly as the physical product does.

**Image** `wi × hi` px of the original upload (post-EXIF), `Ai = wi / hi`.
**Texture** `(s,t)`; with three's default `flipY = true`, `t` increases upward, matching `v`.

### The design record

```ts
interface PrintRecord {
  v: 1
  assetId: string
  wi: number; hi: number        // ORIGINAL upload px, post-EXIF
  fit: 'cover' | 'contain'      // MVP forces 'cover'
  zoom: number                  // 1.0 = base fit; >1 zooms in
  panU: number                  // + moves the image RIGHT, in PRINT-WIDTHS
  panV: number                  // + moves the image UP,    in PRINT-HEIGHTS
  thetaDeg: number              // + = counter-clockwise as the customer sees it
  flipH: boolean; flipV: boolean
  bgHex: string
  resolved?: { f: number; dpi: number }   // frozen at order time (Phase 2)
}
```

Everything is **dimensionless on purpose**: switching a 40×40 SKU to a 50×50 keeps the design visually
identical with no recomputation, which is what customers expect and what a millimetre-based record
silently breaks.

### Formulas

```
fCover   = max(1, Ap/Ai)          fContain = min(1, Ap/Ai)          f = fBase · zoom

rotation-aware cover floor:
  fCoverRot(Ap, Ai, θ) = max( (Ap·|cos θ| + |sin θ|)/Ai ,  Ap·|sin θ| + |cos θ| )
  cover mode: f = max(fBase·zoom, fCoverRot(Ap, Ai, θ))
```

**The texture matrix** — row-major, in `Matrix3.set()` argument order. With `g = 1/f`, `c = cos θ`,
`sn = sin θ`, `σh = flipH ? −1 : 1`, `σv = flipV ? −1 : 1`, `ex = −Ap/2 − panU·Ap`, `ey = −0.5 − panV`:

```
m11 =  g·σh·c·Ap/Ai          m12 =  g·σh·sn/Ai       m13 =  g·σh·( c·ex + sn·ey)/Ai + 0.5
m21 = −g·σv·sn·Ap            m22 =  g·σv·c           m23 =  g·σv·(−sn·ex +  c·ey)     + 0.5
m31 =  0                     m32 =  0                m33 =  1
```

**Exact pan clamp** — a box in *rotated* pan space, which makes it exact rather than conservative, and
idempotent:

```ts
const c = Math.cos(th), sn = Math.sin(th)
let dx = panU * Ap, dy = panV
let px =  c*dx + sn*dy
let py = -sn*dx + c*dy
const halfX = Math.max(0, (f*Ai - (Ap*Math.abs(c) + Math.abs(sn))) / 2)
const halfY = Math.max(0, (f    - (Ap*Math.abs(sn) + Math.abs(c))) / 2)
px = Math.min(halfX, Math.max(-halfX, px))
py = Math.min(halfY, Math.max(-halfY, py))
return { panU: (c*px - sn*py) / Ap, panV: sn*px + c*py }
```

**Cursor/pinch-anchored zoom** — keeps the grabbed image point under the cursor. `Pc` = cursor in
isotropic print space `((uc−0.5)·Ap, vc−0.5)`, `k = fNew/fOld`:

```
dNew = Pc − k·(Pc − dOld)      // then re-clamp
```

**Effective DPI and the zoom ceiling** — always from the *original* upload px, never the capped preview:

```ts
effectiveDpi = (hi, f, Hp_mm) => 25.4 * hi / (f * Hp_mm)
zoomCeiling  = (hi, Hp_mm, dpiMin, fBase) => 25.4 * hi / (dpiMin * Hp_mm * fBase)
```

**Gesture → parameter** in the 2D editor, with the print rect drawn at `Wcss × Hcss` CSS px:

```ts
onDrag:   panU += dxPx / Wcss;  panV -= dyPx / Hcss          // screen y down, v up
onWheel:  zoom  = clamp(zoom * Math.exp(-deltaY * 0.0015), zoomMin, zoomCeiling)
arrowKey: panU += 1 /* mm */ / Wp
```

Pan is pixel-exact, 1:1 with the cursor, and independent of zoom and rotation — no trigonometry, no
projection. That is the direct engineering dividend of decision 3 (not dragging on the mesh).

### Applying it to three.js

```ts
const _m = new THREE.Matrix3()   // module scope — do NOT allocate per pointermove

export function applyPrintTransform(tex: THREE.Texture, d: DerivedTransform) {
  _m.set(d.m[0], d.m[1], d.m[2],
         d.m[3], d.m[4], d.m[5],
         0,      0,      1)
  tex.matrix.copy(_m)            // tex.matrixAutoUpdate was set false at creation
}
```

Cost per interaction frame: one `Matrix3.copy` and one `uniformMatrix3fv`. No texture re-upload, no
geometry rebuild.

`matrixAutoUpdate = false` is **required, not an optimisation.** Verified in r187
`WebGLMaterials.refreshTransformUniform`:

```js
if ( map.matrixAutoUpdate === true ) { map.updateMatrix(); }
uniform.value.copy( map.matrix );
```

Leave the default `true` and three recomputes `matrix` from `offset/repeat/rotation/center` every render,
silently discarding whatever you wrote.

### Why the artwork moves while the fabric weave stays locked

three.js keeps a **separate 3×3 transform uniform per map slot** — `mapTransform`,
`normalMapTransform`, `roughnessMapTransform`, `aoMapTransform`, and ~21 more. So on **one**
`MeshPhysicalMaterial`, `map` (the customer's artwork) carries the pan/zoom/rotate matrix while
`normalMap` and `roughnessMap` (the fabric weave) carry their own, pinned to the cloth.

This single fact is what makes the whole single-material approach work. It is why we need neither
`<Decal>`, nor `<RenderTexture>`, nor a custom shader — and it is what delivers PRD §5.2's "realistic
representation of the printed fabric, rather than simply displaying a flat image on top of the product".

### Verification already performed

Run directly on 2026-11-25 against an independent reference implementation. These are measurements, not
claims:

| Check | Result |
|---|---|
| Closed form vs. independent reference inverse, 200,000 random `(Ap, Ai, f, θ, flips, pan)` | max error **2.8 × 10⁻¹⁴** |
| Conformality invariant `BᵗB = g²I`, where `B = J·L·K⁻¹` | max deviation **1.4 × 10⁻¹⁴** over 200,000 cases |
| Identity / zoom=2 / pan-sign / rotation-fixed-point | all exact |
| Cover guarantee — 300,000 random states × 4 print corners | **0** samples escaped `[0,1]²` |
| Pan clamp idempotence | **1.8 × 10⁻¹⁵** |
| `halfX, halfY ≥ 0  ⟺  f ≥ fCoverRot` | **0** violations / 200,000 |
| Cursor-anchored zoom fixed point | drift **8.9 × 10⁻¹⁶** |
| DPI axis agreement `|dpiX − dpiY|` | **4.5 × 10⁻¹³** |

Worked example — a 12 MP photo (4032×3024) on a square cushion with a 455 mm panel arc length:
**169 DPI at zoom 1**, 113 at 1.5×, 84 at 2×; zoom ceiling **1.688** against a 100 DPI floor.

### The mechanism that does *not* work, and why it matters

`texture.offset` / `repeat` / `rotation` / `center` — the API every tutorial reaches for — routes through
`Matrix3.setUvTransform`, whose linear block is `diag(sx, sy)·R`. That matrix's two rows are **always
orthogonal**: 5 degrees of freedom. The transform actually required is
`g · diag(1/Ai, 1) · F · R(−θ) · diag(Ap, 1)` — a rotation sandwiched between two *different* anisotropic
scales, which introduces **shear**: 6 degrees of freedom.

Measured normalised row dot product of the required matrix (0 = expressible by `setUvTransform`):

| Print aspect | 0° | 15° | 30° | **45°** | 60° | 90° |
|---|---|---|---|---|---|---|
| `Ap = 1.00` (40×40 square) | 0.0000 | 0.0000 | 0.0000 | **0.0000** | 0.0000 | 0.0000 |
| `Ap = 1.25` (50×40) | 0.0000 | −0.1118 | −0.1913 | **−0.2195** | −0.1913 | 0.0000 |
| `Ap = 1.50` (60×40 lumbar) | 0.0000 | −0.2040 | −0.3394 | **−0.3846** | −0.3394 | 0.0000 |

Forcing the 5-DOF form turns a circle into a **1.5 : 1 ellipse at 45° on the lumbar** — a direct violation
of PRD §5.2 ("must not appear stretched or distorted"), and the customer receives a physically distorted
cushion.

**The error is exactly zero at 0°, 90° and 180°, for every shape.** That is the whole danger: this bug
passes a square-cushion QA pass and every numeric test, and ships broken on the first rectangular SKU.
Hence two non-negotiables:

1. Build the hand-written `Matrix3` path from day one — even though rotation could ship later, retrofitting
   means redoing both the client math and the server print renderer.
2. Put a **rectangular cushion with a 45°-rotated perfect circle in the test fixtures in week 1.**

The 5-DOF form survives only as a devtools-readable debug path and as the basis of one partial
cross-check test.

---

## MVP #1 build order

One engineer, ~**25–30 working days (5–6 weeks)**. Confidence: medium on stages 0–2 and 5–9, **low on
stage 3**, which is the single riskiest item and the reason for the week-1 sign-off gate.

Stages 0→1→2→3→4→5 are the critical path. Stage 7 (i18n) can run in parallel from stage 1 if there is a
second developer.

### Stage 0 — Gates (1 day). Nothing else starts until these pass.

| # | Work | Acceptance criterion |
|---|---|---|
| 0a | Scaffold Next.js 16.4.6 + TS 6.0.3 + Tailwind 4; pin react/three exactly; `pnpm.overrides`; the two boundary lint rules; CI skeleton | `pnpm typecheck && pnpm lint` green; `pnpm ls react` shows exactly 19.3.1; a deliberate cross-boundary import **fails** lint |
| 0b | **drei smoke page** — mount every drei component we intend to ship (`Environment`, `Lightformer`, `CameraControls`, `ContactShadows`, `Html`, `useProgress`) against three 0.187.0 | every component mounts with a **clean console**. If not → pin `three@0.185.1` and re-run. This gate exists because drei 10.7.9 predates three 0.187.0 by a month and `three-stdlib` is a year stale |
| 0c | **Two-channel UV smoke test** — a placeholder mesh with `uv` + `uv1`, artwork on channel 0, weave on channel 1 | the two maps demonstrably sample **different** attributes and respond to **independent** transforms. This is the one unverified assumption the entire single-material design rests on — if it fails, the material design changes before any code depends on it |

### Stage 1 — `print-transform`, test-first (2–3 days)

Write the invariants from the [verification table](#verification-already-performed) as failing tests, then
implement. Pure math; no three, no React, no DOM.

**Acceptance:** every check in the verification table passes at the stated tolerance · the property test
`BᵗB = g²I` passes over `fc.double({min:0.1, max:10, noNaN:true, noDefaultInfinity:true})` · the test
literally named *"panning the image right decreases m13"* passes · the rectangular-SKU-45°-circle
regression test passes · `derive()` has no import of `three`, `react` or a DOM global.

### Stage 2 — texture pipeline on a placeholder mesh (2 days)

`RoundedBoxGeometry` placeholder so the pipeline exists before the generator does. Upload → header probe →
worker decode → **canvas hop** → `CanvasTexture` → matrix applied.

**Acceptance:** the calibration fixture reads right-side-up and correctly oriented at θ ∈ {0°, 90°, 180°}
and with `flipH`, on both a square and a rectangular placeholder · `renderer.info.memory.textures` returns
to baseline exactly after 20 image replacements · a 10000×10000 PNG is **rejected by the header probe
without ever being decoded**.

### Stage 3 — procedural cushion geometry (4–5 days) ⚠ riskiest

Superellipse footprint → inflation profile → corner ears → gusset ring, one indexed `BufferGeometry` with
three groups and unwelded seam vertices. Arc length accumulated while walking the flat grid, so the UVs
**are** the flat sewing pattern and `Wp`/`Hp` fall out as a by-product.

**Acceptance:** ~7k triangles, generated in under ~5 ms · **the back panel's artwork reads correctly, not
mirrored, when the camera orbits behind** (decision 4's dedicated test) · the print island fills `[0,1]²`
exactly, with no padding · weave stays physically sized across a 40×40 and a 60×40 · a dev assertion fires
if any cushion mesh has non-uniform scale · geometry disposed on swap, verified by `renderer.info`.

> **Gate: get the owner's explicit sign-off on how one shape *looks* before building anything on top of
> it.** Procedural geometry is smooth and regular; real cushions have irregular wrinkles near the seam. If
> the look is rejected there is no model pipeline standing by — that is a schedule cliff, not a slip.
> Mitigations, in order: commission the one authored asset worth having (a Blender cloth-sim wrinkle
> normal+AO baked to a flat 1024² tile, masked near the seam via the `ρ` the generator already computes —
> half a day of artist time, reusable at every size and shape); hold a 2-week contingency for an authored
> square-cushion GLB; the `ProductModel` discriminator makes taking that path a config change.

### Stage 4 — 3D preview quality (3–4 days)

One `MeshPhysicalMaterial` (sheen 1.0, sheenRoughness 0.75, roughness 0.85, weave `normalMap` at
`normalScale` 0.55, packed ARM map into `aoMap` + `roughnessMap`) · **never load the fabric's Diffuse map —
the customer's artwork *is* the albedo** · 4 `<Lightformer>`s inside `<Environment resolution={256}
frames={1}>` · `<ContactShadows frames={1}>` keyed to remount on geometry change ·
`THREE.NeutralToneMapping` set explicitly · `CameraControls` with truck disabled and the preset view table.

**Acceptance:** ≤10 draw calls, ≤25k triangles, ≤24 MB of GPU textures · ≥50 fps during orbit at dpr 2 on
the named reference handset · preset views **animate** rather than snap · the back view is a first-class
selling view · a pure-sRGB primary patch survives tone mapping without a visible hue shift.

### Stage 5 — 2D editor, controls and store (4–5 days)

**Acceptance:** pan is pixel-exact and 1:1 with the cursor at every zoom and rotation · the 2D editor and
the 3D preview agree on the calibration fixture at every tested angle · undo/redo is **one entry per
gesture**, with arrow-key nudges coalesced in a ~400 ms window · every value in the transform record has a
labelled `<input type="number">` · the zoom slider is **clamped** at `zoomCeiling`, not merely warned
about.

### Stage 6 — SKU selector, DPI badge, share URL (2 days)

**Acceptance:** switching SKU leaves the design visually identical (the record is dimensionless) but
**re-evaluates the DPI badge and may raise the cover floor** · a share URL round-trips all seven numbers
plus shape and size · an unknown record version `v` degrades gracefully instead of throwing.

### Stage 7 — i18n and the Serbian copy deck (2–3 days)

Author in **Cyrillic**, generate Latin at build (Cyrillic→Latin is total and 1:1; the reverse is genuinely
ambiguous — `injekcija` → `инјекција` is n+j not њ, `nadživeti` → `надживети` is d+ž not џ). Handle `Њ` →
`Nj` normally but `NJ` inside an all-caps run.

**Acceptance:** no hardcoded user-visible string anywhere · a missing key is a **type error** · the
transliteration script round-trips · `đ ć č ž š` render in the chosen face rather than falling back (test
with *"Džordž Đurđević šeta žutu ćurku"*) · no toolbar button has a fixed width, since Serbian runs 15–25%
longer than English.

### Stage 8 — degradation ladder, accessibility, polish (3 days)

Tiers 0–4, with the WebGL2 probe **cached and `loseContext()`-ed** (the probe creates a real context;
repeated calls exhaust the browser's pool and can kill the live renderer).

**Acceptance:** context loss shows a retry affordance and the design survives the Canvas remount · the
canvas is `role="img"`, out of the tab order, with the camera reachable only via real `<button>`s · the
whole tool is operable from the keyboard · one debounced `aria-live` region announces on gesture **end**
only · guides use a 2 px white stroke with a 1 px dark halo, since colour alone cannot meet WCAG 1.4.11
against arbitrary artwork.

### Stage 9 — test hardening and CI budgets (2–3 days)

**Acceptance:** Playwright asserts "the image moved" via a rounded `data-uv` attribute (no sleeps) · the
SwiftShader sanity spec asserting `gl.getParameter(gl.VERSION)` is non-null passes, and **fails loudly if
the flags regress** · `--update-snapshots=none` in CI, and a test that fails if the baseline directory is
empty · the two-entry size budget fails the build if `three` leaks out of the dynamic chunk into the shell.

---

## Verification

Tiered so the fast checks run on every save and the slow ones only where they earn it.

| Tier | What | How | When |
|---|---|---|---|
| Math | the transform invariants | `vitest` `math` project (node env, sub-second) + `fast-check` properties | every save; blocks merge |
| Unit | geometry budgets, header probe, transliteration, URL codec | `vitest` `dom` project (happy-dom) | every save; blocks merge |
| Component | store→`mesh.material.map.matrix`; texture/geometry counts returning to baseline after shape swaps; `advanceFrames(10, 1/60)` allocating **zero** new Textures/Materials | `@react-three/test-renderer@9.1.1` — no WebGLRenderer, runs in ms | blocks merge |
| E2E | upload → drag in the 2D editor → assert the rounded `data-uv` attribute changed → orbit the 3D canvas → assert its pixels actually changed | Playwright, Chromium with all three SwiftShader flags | blocks merge |
| Visual | 6–10 lossless-WebP screenshots of the canvas **locator only**: the calibration fixture at 0°/90°/180°, `flipH`, **a rectangular SKU at 45°**, the back view, an sRGB primary patch | Playwright, baselines generated **only** inside the pinned container, `dpr=1` *and* `deviceScaleFactor=1`, `frameloop` demand, fixed camera | advisory on PRs, blocking on main |
| Budgets | two-entry bundle size (`shell (no 3D)` and `3D chunk`), draw calls, triangles, GPU texture MB | `size-limit` + `renderer.info` assertions | blocks merge |
| Manual | **a real iPhone** (EXIF orientation, HEIC transcoding on photo pick, `createImageBitmap` resize options) and the named reference Android (sustained fps, thermals, GPU-OOM context loss) | hands on device | end of stages 2 and 4 |

Pixel diffs are the only thing that catches a mirrored texture, a quarter-turn error, a flipped V axis or
a tone-mapping regression — all of which pass every numeric test. Eight images is ~30 minutes of
regeneration per `three`/Playwright bump, which is affordable; eighty is not. Keep the set small and
deliberate.

---
