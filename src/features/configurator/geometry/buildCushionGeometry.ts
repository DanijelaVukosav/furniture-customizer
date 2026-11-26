import * as THREE from "three";

import type { PrintArea } from "@/lib/print-transform";

/**
 * Procedural cushion geometry.
 *
 * Why procedural rather than authored GLBs: it makes the UV contract UNVIOLATABLE. Print
 * placement, weave tiling and DPI are all UV maths, so generating the UVs in the same loop
 * that generates the positions means the print island fills [0,1]^2 by construction. It
 * also removes the MVP's biggest external dependency (a 3D artist delivering a model that
 * satisfies a non-trivial written spec), serves any size with no new asset, and makes
 * non-uniform-scaling bugs structurally impossible.
 *
 * It additionally satisfies the realism requirement that is easy to miss: we walk a FLAT
 * (u,v) grid, accumulate arc length, and only THEN apply the inflation displacement. So
 * the UVs are the flat sewing pattern by definition. Unwrapping an already-inflated mesh
 * -- what any conformal unwrapper does by default -- would make the preview a lie: it
 * would show a perfectly uniform print while the delivered cushion stretches at the bulge.
 */

export type CushionShape = "square" | "rectangular" | "lumbar" | "round";

export interface CushionParams {
  /** Finished face width, metres. */
  w: number;
  /** Finished face height, metres. */
  h: number;
  shape: CushionShape;
  /** Grid resolution per axis. 40 gives ~6.7k triangles. */
  segments?: number;
  /**
   * Centre thickness in metres. Derived from the face size when omitted, which is right
   * for a cushion but not for furniture: an armrest is small in plan yet deliberately
   * chunky, and the derived clamp would render it as a thin paddle.
   */
  thickness?: number;
  /**
   * Inflation profile, d(rho) = (1 - rho^p)^q, plus the corner pull-in.
   *
   * The defaults describe a stuffed pillow. A large p flattens the top and confines the
   * curvature to the rim, which turns the same generator into a slab -- needed for a
   * plinth, because two pillows stacked on each other only meet at their CENTRES: their
   * rims taper to zero thickness, leaving a visible gap all the way round.
   */
  profile?: { p?: number; q?: number; ear?: number };
  /**
   * Side-band height as a fraction of thickness.
   *
   * 0 = knife edge: the front and back panels are sewn directly to each other, which is
   * what an ordinary decorative cushion is, and what we default to. A non-zero gusset
   * makes a BOXED cushion (seat pads, some floor cushions) -- a different product, and one
   * whose band would need its own artwork or the print visibly stops at the seam.
   */
  gussetRatio?: number;
}

export interface CushionGeometryResult {
  geometry: THREE.BufferGeometry;
  /**
   * Panel ARC LENGTHS, which are the authoritative print-area dimensions -- not the
   * finished face size. Computed as a by-product of the grid walk.
   */
  printArea: PrintArea;
  /** Metres of surface arc length across / down, for physically-sized weave tiling. */
  fabricSpan: { w: number; h: number };
  triangles: number;
}

/** Superellipse exponent per shape. n = 2 makes `round` the same code path, not a special case. */
export const EXPONENT: Record<CushionShape, number> = {
  square: 4.5,
  rectangular: 4.0,
  lumbar: 4.0,
  round: 2.0,
};

/** Inflation profile. p/q tuned for taut cotton over a full filling. */
const P = 2.2;
const Q = 0.62;
/** Corner "dog ear" pull-in: 0 on the axes, 1 at the corners. */
const K_EAR = 0.35;

/**
 * Surface point for normalised grid coords (u, v) in [0,1]^2 and a face sign.
 *
 * NOTE a correction to the original derivation. The footprint map scales (x,y) by
 * cheb/seL, so AFTER the map the normalised superellipse radius equals the Chebyshev
 * radius, which is what lives in [0,1] over the unit square. The inflation profile must
 * therefore be driven by `cheb`, NOT by the raw superellipse radius: at a corner the
 * latter is 2^(1/n) > 1, so (1 - rho^p)^q takes a fractional power of a negative number
 * and yields NaN. That NaN then propagates silently into the whole vertex buffer.
 */
function surfacePoint(
  u: number,
  v: number,
  sign: 1 | -1,
  w: number,
  h: number,
  thickness: number,
  gusset: number,
  n: number,
  prof: { p: number; q: number; ear: number },
  out: THREE.Vector3,
): THREE.Vector3 {
  const xh = 2 * u - 1;
  const yh = 2 * v - 1;

  const cheb = Math.max(Math.abs(xh), Math.abs(yh));
  const seL = Math.pow(Math.pow(Math.abs(xh), n) + Math.pow(Math.abs(yh), n), 1 / n);
  const s = seL > 1e-6 ? cheb / seL : 1;

  const x = xh * s * (w / 2);
  const y = yh * s * (h / 2);

  // cheb is the normalised distance to the seam: 0 at the centre, 1 at the seam.
  const d = Math.pow(Math.max(0, 1 - Math.pow(cheb, prof.p)), prof.q);
  const ear = 1 - prof.ear * Math.abs(xh * yh);
  const z = sign * (gusset / 2 + (thickness / 2 - gusset / 2) * d) * ear;

  return out.set(x, y, z);
}

/**
 * Cumulative normalised arc length along a cross-section, plus its total length.
 * This is what turns the grid parameter into an honest print UV: the print visibly
 * compresses toward the bulge, exactly as the physical product does.
 */
function arcTable(
  sample: (t: number) => THREE.Vector3,
  steps = 256,
): { lookup: (t: number) => number; total: number } {
  const cum = new Float64Array(steps + 1);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  a.copy(sample(0));
  for (let i = 1; i <= steps; i++) {
    b.copy(sample(i / steps));
    cum[i] = cum[i - 1] + a.distanceTo(b);
    a.copy(b);
  }
  const total = cum[steps];
  const norm = total > 1e-9 ? total : 1;

  return {
    total,
    lookup: (t: number) => {
      const x = Math.min(1, Math.max(0, t)) * steps;
      const i = Math.min(steps - 1, Math.floor(x));
      const frac = x - i;
      return (cum[i] + (cum[i + 1] - cum[i]) * frac) / norm;
    },
  };
}

/** Perimeter of the grid in counter-clockwise order viewed from +Z. Length 4N. */
function perimeter(N: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) out.push([i, 0]);
  for (let j = 1; j <= N; j++) out.push([N, j]);
  for (let i = N - 1; i >= 0; i--) out.push([i, N]);
  for (let j = N - 1; j >= 1; j--) out.push([0, j]);
  return out;
}

export function buildCushionGeometry(params: CushionParams): CushionGeometryResult {
  const { w, h, shape } = params;
  const N = params.segments ?? 40;
  const n = EXPONENT[shape];

  const thickness =
    params.thickness ?? Math.min(0.15, Math.max(0.09, 0.28 * Math.min(w, h)));
  const gusset = thickness * (params.gussetRatio ?? 0);

  const prof = {
    p: params.profile?.p ?? P,
    q: params.profile?.q ?? Q,
    ear: params.profile?.ear ?? K_EAR,
  };

  const tmp = new THREE.Vector3();
  const pt = (u: number, v: number, sign: 1 | -1) =>
    surfacePoint(u, v, sign, w, h, thickness, gusset, n, prof, tmp);

  // Arc length along the two central cross-sections of the front panel. The inflation is
  // symmetric, so these are the right first-order reparameterisation for the whole island.
  const across = arcTable((t) => pt(t, 0.5, 1).clone());
  const down = arcTable((t) => pt(0.5, t, 1).clone());

  const grid = (N + 1) * (N + 1);
  // With a knife edge the two shells already meet at z = 0 on the seam, so a band of
  // zero-height quads would only add degenerate triangles.
  const hasGusset = gusset > 1e-6;
  const ring = hasGusset ? perimeter(N) : [];
  const ringLen = ring.length;

  // front grid | back grid | gusset front ring | gusset back ring
  const vertexCount = grid * 2 + ringLen * 2;
  const positions = new Float32Array(vertexCount * 3);
  const uv = new Float32Array(vertexCount * 2);
  const uv1 = new Float32Array(vertexCount * 2);

  const BACK = grid;
  const GF = grid * 2;
  const GB = grid * 2 + ringLen;

  // ---- the two printable shells ----
  //
  // UV comes from the vertex's ACTUAL footprint position, not from the grid parameter.
  // This distinction is the whole difference between a clean print and a visibly warped
  // one. The superellipse footprint map scales each point by cheb/seL, which pulls the
  // corners inward by up to ~14% of half-width on a square cushion. Reading the arc-length
  // table at the grid parameter therefore assigns a corner vertex u = 1.0 when its real
  // position is only 0.93 of the way across -- so the artwork gets stretched into the
  // rounded corners, and straight lines in the image come out scalloped.
  for (let j = 0; j <= N; j++) {
    const v = j / N;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const k = j * (N + 1) + i;

      // front: +Z, u to the viewer's right, v up
      const pf = pt(u, v, 1);
      const au = across.lookup(pf.x / (w / 2) / 2 + 0.5);
      const av = down.lookup(pf.y / (h / 2) / 2 + 0.5);
      positions[k * 3] = pf.x;
      positions[k * 3 + 1] = pf.y;
      positions[k * 3 + 2] = pf.z;
      uv[k * 2] = au;
      uv[k * 2 + 1] = av;
      uv1[k * 2] = au * across.total;
      uv1[k * 2 + 1] = av * down.total;

      // back: -Z. BOTH FACES CARRY THE SAME ARTWORK, so the back island must be MIRRORED
      // in u. Unwrap the two panels as one continuous sheet and the artwork reads
      // BACKWARDS the moment the customer orbits behind -- which, with both faces printed,
      // is a view that sells the product.
      const kb = BACK + k;
      const pb = pt(u, v, -1);
      positions[kb * 3] = pb.x;
      positions[kb * 3 + 1] = pb.y;
      positions[kb * 3 + 2] = pb.z;
      uv[kb * 2] = 1 - au;
      uv[kb * 2 + 1] = av;
      uv1[kb * 2] = (1 - au) * across.total;
      uv1[kb * 2 + 1] = av * down.total;
    }
  }

  // ---- gusset ring, with its own vertices so the seam creases hard ----
  let perim = 0;
  const prev = new THREE.Vector3();
  for (let k = 0; k < ringLen; k++) {
    const [i, j] = ring[k];
    const u = i / N;
    const v = j / N;

    const pf = pt(u, v, 1).clone();
    const pb = pt(u, v, -1).clone();

    if (k > 0) perim += prev.distanceTo(pf);
    prev.copy(pf);

    const kf = GF + k;
    const kb = GB + k;
    positions[kf * 3] = pf.x;
    positions[kf * 3 + 1] = pf.y;
    positions[kf * 3 + 2] = pf.z;
    positions[kb * 3] = pb.x;
    positions[kb * 3 + 1] = pb.y;
    positions[kb * 3 + 2] = pb.z;

    // The gusset is not separately printed in the MVP; it takes the plain-fabric material.
    // OPEN (manufacturer): whether the artwork should bleed 1-2 cm over the seam.
    uv[kf * 2] = 0;
    uv[kf * 2 + 1] = 0;
    uv[kb * 2] = 0;
    uv[kb * 2 + 1] = 0;
    uv1[kf * 2] = perim;
    uv1[kf * 2 + 1] = 0;
    uv1[kb * 2] = perim;
    uv1[kb * 2 + 1] = gusset;
  }

  // ---- indices, in three groups ----
  const printedIdx: number[] = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      const b = a + 1;
      const c = a + (N + 1) + 1;
      const d = a + (N + 1);
      // front: CCW from +Z
      printedIdx.push(a, b, c, a, c, d);
      // back: reversed, so its normals face -Z
      printedIdx.push(BACK + a, BACK + c, BACK + b, BACK + a, BACK + d, BACK + c);
    }
  }

  const gussetIdx: number[] = [];
  for (let k = 0; k < ringLen; k++) {
    const k1 = (k + 1) % ringLen;
    const f0 = GF + k;
    const f1 = GF + k1;
    const b0 = GB + k;
    const b1 = GB + k1;
    gussetIdx.push(f0, b0, b1, f0, b1, f1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("uv1", new THREE.BufferAttribute(uv1, 2));
  geometry.setIndex([...printedIdx, ...gussetIdx]);

  // material 0 = printed fabric (both faces), material 1 = plain fabric (gusset)
  geometry.addGroup(0, printedIdx.length, 0);
  if (gussetIdx.length > 0) {
    geometry.addGroup(printedIdx.length, gussetIdx.length, 1);
  }

  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return {
    geometry,
    printArea: { wMm: across.total * 1000, hMm: down.total * 1000 },
    fabricSpan: { w: across.total, h: down.total },
    triangles: (printedIdx.length + gussetIdx.length) / 3,
  };
}

/**
 * Cache keyed by every parameter that changes the mesh. Disposing the evicted geometry is
 * not optional: forgetting it is the single most common memory leak in configurators.
 */
const cache = new Map<string, CushionGeometryResult>();
// Must exceed the largest product's part count with room to spare: eviction DISPOSES, so
// a tight cache could destroy a geometry that the product being built still needs.
const MAX_CACHED = 16;

export function getCushionGeometry(params: CushionParams): CushionGeometryResult {
  const key = [params.shape, params.w, params.h, params.thickness ?? 'auto',
    params.profile?.p ?? '', params.profile?.q ?? '', params.profile?.ear ?? '',
    params.segments ?? 40].join('-');
  const hit = cache.get(key);
  if (hit) return hit;

  const built = buildCushionGeometry(params);
  cache.set(key, built);

  while (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.get(oldest)?.geometry.dispose();
    cache.delete(oldest);
  }
  return built;
}
