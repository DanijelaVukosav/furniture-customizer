# Architecture — Custom-Printed Cushion Platform

> Generated from the approved implementation plan on 2026-11-25.
> Every package version in this document was verified against the npm registry on that date;
> every formula in the core mechanism was executed, not merely derived. See `mvp-spec.md`
> for the measured tolerances.


## Context

[`prd.md`](./prd.md) specifies a Serbian-market web platform where customers upload their own
artwork, pick a cushion shape and size, position the artwork, preview the printed product in interactive
3D, and order it — plus a secure admin dashboard for orders and products, and a deliberately modular
design so armchairs and ottomans can be added later.

This document and `mvp-spec.md` were the first artefacts committed to the repository; at the time
they were written no application code existed.

The product owner's instruction is to plan the **whole** system now (architecture + technology choices),
but to **build only the 3D preview with image placement first** — that is the core of the product, and
everything else is worthless if it isn't convincing. So this plan has two halves:

1. **Architecture and stack for the finished platform**, chosen now so the MVP can't paint us into a corner.
2. **An implementation-grade spec for MVP #1** — the 3D configurator: shape/size selection, image upload,
   pan / zoom / rotate / flip / centre / reset, a realistic interactive 3D preview, a resolution warning,
   and a Serbian UI.

### How this plan was produced

Research ran against live documentation and the npm registry on 2026-11-25 (six parallel sweeps covering
the 3D runtime, the texture-transform mechanism, cushion geometry and fabric realism, the full-stack
platform, configurator UX prior art, and testing/performance), then an architect pass adjudicated the
disagreements against three.js r187 source.

Two verification passes were then run directly rather than trusted:

- **Every package version was checked against the npm registry.** All confirmed. One real finding the
  research missed: `@react-three/drei@10.7.9` was published **2026-09-25, a month before `three@0.187.0`
  (2026-10-30)**, and `three-stdlib`'s latest (2.36.1) has not shipped since 2025-11-10. drei + three 0.187
  is community-common but genuinely not upstream-tested — which is why a drei smoke page is day-one work
  below, with `three@0.185.1` as the documented fallback pin.
- **Every formula in the core mechanism was executed**, not just derived. Results in
  [Verification already performed](#verification-already-performed). This matters: the research itself
  flagged the math as "derived, not executed", and one of the two candidate mechanisms turns out to be
  provably incapable of doing the job.

---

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

## Technology stack

Every version below was verified against the npm registry on **2026-11-25**.

### MVP #1

| Layer | Choice | Notes |
|---|---|---|
| Host framework | `next@16.4.6` (App Router, TypeScript) | The MVP is client-side, but Phases 2–4 need SSR'd Serbian catalogue pages, Route Handlers, Server Actions and an admin area. The configurator isolates into one lazily-loaded route, so the MVP pays almost no Next.js tax and we avoid a re-platform. |
| UI runtime | `react@19.3.1` + `react-dom@19.3.1`, **pinned exactly** | `@react-three/fiber@9.8.2` peers `react ">=19 <19.4"` — an **upper** bound (verified). A routine bump breaks the install, or installs under `--legacy-peer-deps` and fails inside the reconciler. Add `pnpm.overrides` and a `pnpm ls react` guard in CI. |
| 3D engine | `three@0.187.0`, **pinned exactly** + `@types/three@0.187.0` | Material appearance shifts across three releases; treat a bump as a visual-regression task with a re-tuning budget. |
| React binding | `@react-three/fiber@9.8.2` | Stable v9. **Not** v10 — it is alpha and makes `WebGPURenderer` the default, renames `state.gl`, and deletes the `Canvas` colour/tone-mapping props. |
| 3D helpers | `@react-three/drei@10.7.9` | Named imports only. Brings `camera-controls`, `@use-gesture/react`, `zustand`, `detect-gpu`, `stats-gl` as its own deps, so those cost zero extra bytes. **Compatibility risk — see day-one gate.** |
| Graphics API | WebGL2 via classic `THREE.WebGLRenderer` | **No WebGPU**: not Baseline — Firefox has none on Linux, Intel macOS, or Android at all. No TSL node materials (WebGPU-only). No post-processing. |
| Client state | `zustand@5.1.0` | Already a dependency of both r3f and drei. r3f's own store *is* a zustand store. |
| 2D editor | Canvas2D + `@use-gesture/react@10.3.1` | One transformable layer that must stay bit-for-bit consistent with the texture matrix. Konva/Fabric bring scene graphs we'd fight. |
| Camera | drei `<CameraControls>` (`camera-controls@3.1.2`) | The only option with animated, promise-returning `setLookAt` / `rotateTo` / `fitToBox` / `saveState` / `reset`. `OrbitControls` has no tweening, so preset views snap and read as broken. |
| Styling | `tailwindcss@4.3.5` | Scaffolded by `create-next-app`; no reason to deviate. |
| i18n | `next-intl@4.16.2` | `sr-Latn` default + `sr-Cyrl`. Script subtags must be in place from the first page — retrofitting locale routing is expensive. |
| TypeScript | `typescript@6.0.3` — **not 7.0.2** | Verified: `typescript-eslint@8.74.0` peers `typescript ">=4.8.4 <6.1.0"`. TS 7 (the Go-native compiler) silently drops us to non-type-aware linting, losing `no-floating-promises` / `no-misused-promises` — exactly the rules that catch bugs in async React/three code. |
| Lint | `eslint@10.15.0` + `typescript-eslint@8.74.0` | Flat config, type-aware, plus the two boundary rules below. |
| Unit tests | `vitest@5.1.2` + `fast-check@4.11.0` | `test.projects` splitting a `math` project (node env, sub-second) from `dom` (happy-dom). |
| E2E | `@playwright/test@1.65.1` | Chromium needs all three flags: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`. |
| Hosting | Vercel, functions pinned `fra1` (Frankfurt) | Closest compute region to Belgrade; functions **default** to `iad1` (Washington DC), which would cross the Atlantic twice per request. |

### Chosen now, built later

| Layer | Choice | Phase |
|---|---|---|
| Database | Neon Postgres (AWS `eu-central-1`), a DB branch per Vercel preview | 2 |
| ORM | `drizzle-orm@0.45.4` | 2 |
| Object storage | Cloudflare R2 via the S3 API, private bucket, presigned PUT/GET | 2 |
| Forms / validation | `zod@4.6.7` + `react-hook-form` + `@hookform/resolvers` | 2 |
| Email | Resend + react-email, dedicated sending subdomain with SPF/DKIM/DMARC | 2 |
| Admin auth | `better-auth@1.7.28`, `emailAndPassword` with `disableSignUp: true` | 3 |
| Print files | `sharp@0.35.5`, one `affine()`, background job | 4 |
| Error monitoring | Sentry + hand-written WebGL instrumentation | 3 |

**Rejected, with reasons:** Vite SPA (would mean building a second app in Phase 2) · WebGPU/TSL (not
Baseline; would force the r3f v10 alpha) · `postprocessing` (disables the main target's MSAA, peers
`three < 0.188.0`, and has nothing to find on a matte convex blob) · Prisma (CLI `latest` is an RC against
a stable client) · Supabase (we take neither its storage nor its auth, collapsing its value to "Postgres
with a nice table editor", and Neon gives a DB branch per preview) · Auth.js (`next-auth` latest is still
4.24.15; v5 remains on `beta`) · Cloudflare Workers as app host (libvips/sharp cannot run there, and
print-file generation is a core requirement) · drei `<Decal>` for the panel print (generates a separate
clipped mesh with its own material — the print would read as a sticker, with no shared fabric shading).

---

## Architecture and module boundaries

Three boundaries carry the whole design. Each is enforced **mechanically in CI**, because unenforced
folder conventions rot in about six weeks and then extraction costs a week instead of an hour.

### Boundary 1 — `src/lib/print-transform/` imports nothing

Zero dependencies on `three`, on `react`, or on DOM globals. It is pure functions over numbers. This is
what lets four consumers share one source of truth:

```
                    ┌─────────────────────────────┐
   PrintRecord ───▶ │  print-transform/derive()   │ ──▶ { m[9], f, g, B }
   PrintArea        └─────────────────────────────┘
                              │   │   │   │
        ┌─────────────────────┘   │   │   └──────────────────────┐
        ▼                         ▼   ▼                          ▼
  three.js texture         2D editor canvas          2D fallback      sharp print
  tex.matrix.copy(m)       ctx.setTransform(...)      composite       render (Phase 4)
```

Enforced with `no-restricted-imports` scoped to that directory. The payoff is formal: because the
image→print map is a pure **similarity**, the server print render collapses to a uniform scale times a
rotation and flips — no shear, no aspect distortion — which is *why* the preview and the print file cannot
diverge. Phase 4 imports this module literally rather than reimplementing it.

### Boundary 2 — the configurator has one legal import path

Nothing outside `src/features/configurator/` may reach inside it except through its `index.ts`. Enforced
with `eslint-plugin-boundaries` (or `dependency-cruiser`) in CI. This is what makes the single-app decision
safe: extracting the configurator to a package later becomes `git mv` plus a `package.json`, roughly an
hour.

### Boundary 3 — design state lives outside the `<Canvas>`

The zustand store sits in the React tree **above** the dynamically-imported Canvas subtree. This is not a
style preference — it is the precondition for WebGL context-loss recovery. Tier 2 of the degradation ladder
remounts `<Canvas>` with a new `key` on `webglcontextrestored`; if the design lived in r3f state, that
would wipe the customer's work.

The in-Canvas code reads the store **imperatively**:

```ts
// usePrintTextureSync.ts — inside the Canvas
useEffect(() => useDesignStore.subscribe(
  s => s.derived,
  d => { applyPrintTransform(texture, d); invalidate() }
), [texture, invalidate])
```

Zero React re-renders per `pointermove`. A `setState` per pointer event is a full reconcile per event.

> `invalidate()` is **mandatory**, not optional: with `frameloop="demand"`, mutating `texture.matrix`
> imperatively changes nothing React can observe, so the canvas freezes mid-drag and the app looks
> broken. This is a guaranteed bug, not a possibility, because the architecture *requires* imperative
> mutation to hit 60 fps. drei's camera controls invalidate themselves; our texture code does not.

### File tree (MVP #1)

```
furniture-customizer/
├─ docs/
│  ├─ prd.md                                 moved from the repo root
│  ├─ architecture.md                         this plan, persisted into the repo
│  └─ mvp-spec.md                             the MVP spec, persisted into the repo
├─ public/textures/fabric/
│  ├─ linen_nor_gl_1k.webp                    Poly Haven CC0, OpenGL normal convention
│  └─ linen_arm_1k.webp                       packed AO / Roughness / Metal
├─ scripts/transliterate.ts                   sr-Cyrl → sr-Latn, runs on prebuild
├─ src/
│  ├─ app/[locale]/
│  │  ├─ layout.tsx                           <html lang>, fonts, next-intl provider
│  │  ├─ page.tsx                             RSC hero — the LCP element, never the canvas
│  │  └─ dizajner/page.tsx                    the configurator route
│  ├─ i18n/
│  │  ├─ routing.ts                           defineRouting — shared with proxy.ts
│  │  ├─ request.ts                           getRequestConfig
│  │  └─ messages/{sr-Cyrl.json, sr-Latn.json}   authored / generated
│  ├─ lib/print-transform/                    ← BOUNDARY 1: no three, no react, no DOM
│  │  ├─ index.ts  types.ts  derive.ts  fit.ts  dpi.ts  url.ts
│  │  └─ __tests__/{derive,fit,clamp,dpi,url,properties}.test.ts
│  └─ features/configurator/
│     ├─ index.ts                             ← BOUNDARY 2: the only legal import path
│     ├─ ConfiguratorPage.tsx                 the 50/50 (mobile: stacked) shell
│     ├─ store/useDesignStore.ts              ← BOUNDARY 3: outside the Canvas
│     ├─ catalog/skus.ts                      typed SKU table — the MVP's "database"
│     ├─ geometry/
│     │  ├─ buildCushionGeometry.ts            superellipse + inflation + gusset, 2 UV channels
│     │  ├─ productModel.ts                    the ProductModel / panels[] contract
│     │  └─ geometryCache.ts                   LRU keyed by shape+dims, disposes on evict
│     ├─ preview3d/
│     │  ├─ PreviewPane.tsx                    'use client' + next/dynamic({ssr:false})
│     │  ├─ PreviewCanvas.tsx                  the ONLY place <Canvas> and gl are configured
│     │  ├─ CushionMesh.tsx  fabricMaterial.ts
│     │  ├─ StudioEnvironment.tsx              4 Lightformers, zero HDRI bytes
│     │  ├─ CameraRig.tsx  PresetViews.tsx
│     │  ├─ usePrintTextureSync.ts             imperative store→matrix bridge
│     │  ├─ webglGate.ts                       cached one-shot WebGL2 probe
│     │  └─ ContextLossOverlay.tsx
│     ├─ editor2d/
│     │  ├─ PrintAreaEditor.tsx  drawEditor.ts  useEditorGestures.ts
│     │  └─ controls/{ZoomControl,RotateControl,NudgePad,FlipButtons,DpiBadge,...}.tsx
│     ├─ upload/
│     │  ├─ probeHeader.ts                     header-byte dimension probe, no decode
│     │  ├─ decode.worker.ts                   createImageBitmap + resize off-main-thread
│     │  ├─ createPrintTexture.ts              the mandatory canvas hop → CanvasTexture
│     │  └─ useImageUpload.ts                  the upload state machine
│     └─ dev/CalibrationFixture.tsx            dev-only "F" + arrow + corner labels
├─ tests/{e2e,visual}/
└─ next.config.ts  tsconfig.json  eslint.config.ts  vitest.config.ts  playwright.config.ts
   proxy.ts  .npmrc  .nvmrc  package.json
```

### The forward-compatibility contract

`ProductModel` is the type definition that costs nothing today and saves a rewrite in Phase 5:

```ts
type ProductModel =
  | { kind: 'procedural'; build: (p: CushionParams) => CushionGeometryResult; panels: Panel[] }
  | { kind: 'gltf';       url: string;                                        panels: Panel[] }

interface Panel {
  id: string
  printable: boolean
  printAreaM: { w: number; h: number }   // ARC LENGTHS, from the generator or GLB metadata
  materialGroup: number
}
```

A cushion passes **two** printable panels (front and back — decision 4). An armchair passes four, with
separate records per panel. `<ProductPreview model={...} designs={...} />` is the only consumer, so
nothing else changes.

---

## Phased roadmap

| Phase | Goal | Key content | Size |
|---|---|---|---|
| **1** | MVP #1 — the configurator | everything above | 5–6 wk |
| **1.1** | Cheap unlocks | contain-fit + background colour behind the artwork (needs the `onBeforeCompile` bounds mask, ~15 lines, plus a visual baseline); snapshot/download; richer guides and rulers | 1–1.5 wk |
| **2** | Persistence + checkout | Neon Postgres + drizzle; **R2 presigned direct upload** (a hard constraint, not an optimisation — Vercel caps request bodies at 4.5 MB, so a 50 MB upload physically cannot pass through a function); design save/load; the checkout flow (PRD §7); confirmation page; Resend email | 4–5 wk |
| **3** | Admin dashboard | `better-auth` with `disableSignUp: true`; a **Data Access Layer** — `requireAdmin()` at the top of every admin page, Server Action and route, with `proxy.ts` doing only a cheap cookie redirect for UX; order list / detail / status history; product and dimension management (PRD §8) | 3–4 wk |
| **4** | Production artwork | `sharp` print-file generation; die-lines, bleed, ICC config; the mandatory golden-file test | 2–3 wk |
| **5** | New furniture categories | authored GLBs through the existing `ProductModel` contract; multi-panel designs; fabric/material options | 4–6 wk + art |

### Why the admin authorization pattern is decided now

Two constraints converge. `CVE-2025-29927` (CVSS 9.1) let an `x-middleware-subrequest` header skip Next.js
middleware while still serving the route. It is patched — Next 16.4.6 is unaffected — but the
architectural lesson is permanent, and the Next docs now state middleware must not be the only line of
defence. Separately, the docs explicitly warn that a **layout** check is insufficient: layouts do not
re-render on navigation and do not control whether nested segments render or appear in the RSC payload.
Hence the Data Access Layer, enforced by a CI grep over `app/**/admin/**/page.tsx`.

### Database schema (Phase 2 — sketched now so the MVP's in-memory shapes are already right)

```
products            id, slug, category, name_key, active, created_at
product_variants    id, product_id→, shape, finished_w_cm, finished_h_cm,
                    panel_arc_w_mm, panel_arc_h_mm,   ← the AUTHORITATIVE print area
                    superellipse_n, thickness_mm, price_rsd (integer dinars), active
assets              id (unguessable), storage_key, mime, bytes, width_px, height_px,
                    sha256, status ('pending'|'ready'|'rejected'), created_at
designs             id, variant_id→, print_record JSONB (typed), resolved_f, resolved_dpi,
                    preview_key, created_at
orders              id, order_no, status, customer_*, delivery_*, notes, created_at
order_items         id, order_id→, design_id→, quantity, unit_price_rsd
order_status_history id, order_id→, from_status, to_status, actor, at
```

MVP #1 ships **none** of this. It exists so that `PrintRecord` and the SKU table are already the shapes
the database will want — no migration, no re-modelling.

### Invariants MVP #1 must hold (and what each one buys)

| Invariant | Unlocks | Cost of getting it wrong later |
|---|---|---|
| The design record is **dimensionless** | SKU size changes don't re-crop the design | A data migration plus a bug class customers notice |
| `print-transform` has **zero** three/react/DOM deps | Phase 4's print renderer imports it literally | Reimplementing the math server-side — i.e. two sources of truth for the thing that must agree |
| Print areas are **arc lengths**, not face dimensions | DPI warnings that are true; print files that fit | Reprinting physical cushions |
| `ProductModel.panels[]` exists from day one | Phase 5 armchairs are a config change | A configurator rewrite |
| Design state lives **outside** the `<Canvas>` | Context-loss recovery without data loss | Customers losing their work on a GPU hiccup |
| The **6-DOF matrix** path, even before rotation ships | Undistorted rotation on every shape | Redoing both the client math *and* the print renderer |
| One **enforced** configurator import boundary | ~1 hour to extract into a package | ~1 week, after the conventions have rotted |

---

## Open questions

### Needed now — these block or shape MVP #1

| # | Question | Proposed default | Needed by |
|---|---|---|---|
| 1 | **The exact SKU list** — every shape with finished cm. Must include **at least one non-square** SKU. | square 40/45/50, lumbar 30×50 and 40×60, round Ø40/Ø45 | Week 1 — the rectangular SKU is the only thing that exercises the shear path, and it must be in the fixtures |
| 2 | **DPI thresholds**: warn-below and refuse-below, from the print bureau | 150 warn / 100 refuse — an industry rule of thumb for dye-sublimation on textile, **unverified for your process**. Modelled as config, never a constant | Stage 6 |
| 3 | **Minimum supported device**, plus one named mid-range Android handset as the reference | last two majors of Chrome/Safari/Edge/Firefox; iPhone 11+; a Galaxy A35/A55 or Redmi Note 13 class reference | Stage 4 — it sets the texture cap (1536 vs 2048 is ~2.5× the GPU memory) and the dpr ceiling |
| 4 | **The physical arc-length measurement** — print a regular grid, sew and stuff one cushion, measure | the ~10–15% estimate, explicitly provisional | Stage 3, and before any DPI number is treated as real |
| 5 | **Gusset treatment** now that both faces print | edge-clamp bleed from the nearer panel, split at the gusset midline | Stage 3 |

### Needed later

| Question | Latest phase |
|---|---|
| The print bureau's **written** spec: process, colour space, ICC profile by name, format, DPI, bleed mm, whether alpha is acceptable, whether a vector die-line and crop marks are wanted | 4 (gate) |
| Pricing model, and whether price is shown during customization | 2 |
| Admin roles — flat `is_admin`, or a production-floor role that sees print files but not customer phone numbers? (cheap now, tedious later) | 3 |
| Whether a physical swatch card or printed-sample option is offered — the only real answer to the colour-fidelity expectation gap | business |
| Serbian copy review by a native speaker, including the colour disclaimer | 1 |

### A note on colour fidelity

There is no ICC pipeline in WebGL, and dye-sublimation on polyester is not an sRGB gamut. Customers
judging saturated colour on a phone against a physical cushion will perceive the print as wrong, and *"the
preview lied"* is not a defensible position. Three mitigations are built in: `NeutralToneMapping` rather
than ACESFilmic (which desaturates and hue-shifts); the flat 2D editor doubling as an explicit unlit
colour reference, which the split-surface UX gives us free; and a plain-Serbian disclaimer. A server-side
ICC soft proof via libvips/lcms2 is the Phase-2 answer if complaints appear.

---

## Related documents

- `prd.md` — the original product requirements specification.
- `adding-furniture.md` — what adding a real piece of furniture involves, and why the
  armchair fails on resolution arithmetic rather than on modelling.
- `mvp-spec.md` — the implementation-grade spec for MVP #1 (the 3D configurator), including the
  verified transform mathematics, the build order and the acceptance criteria.
