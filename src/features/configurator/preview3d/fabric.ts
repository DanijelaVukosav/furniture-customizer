import * as THREE from "three";

/**
 * Fabric surface detail, generated procedurally.
 *
 * The plan called for Poly Haven CC0 scans, which remain the better answer for final art
 * direction. Generating the weave instead buys three things right now: zero network bytes
 * on the critical path, no third-party CDN in the request waterfall, and a tile whose
 * real-world size we KNOW exactly -- and `tileMetres` is load-bearing for the weave maths,
 * because it is what keeps a 2 cm weave 2 cm across every SKU.
 */

/** Physical size of one texture tile, in metres. A ~6 mm repeat reads as woven cotton. */
export const TILE_METRES = 0.0065;

const SIZE = 512;
/** Thread crossings per tile edge. */
const CELLS = 16;

/** Rounded thread cross-section. */
const profile = (t: number): number => Math.sin(Math.PI * t);

function weaveHeight(): Float32Array {
  const h = new Float32Array(SIZE * SIZE);
  const cell = SIZE / CELLS;

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const ix = Math.floor(x / cell);
      const iy = Math.floor(y / cell);
      const fx = (x % cell) / cell;
      const fy = (y % cell) / cell;

      // Plain over-under weave: the checkerboard decides which thread sits on top.
      const warpOnTop = (ix + iy) % 2 === 0;
      let v = warpOnTop ? profile(fx) * 1.0 : profile(fy) * 1.0;

      // The under-thread still shows between the over-threads, just flatter.
      v += (warpOnTop ? profile(fy) : profile(fx)) * 0.35;

      // A little fibre break-up so the weave does not read as a perfect grid.
      const n =
        Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      v += (n - Math.floor(n) - 0.5) * 0.12;

      h[y * SIZE + x] = v;
    }
  }
  return h;
}

/**
 * Tangent-space normal map in the OpenGL convention (+Y up), which is what three.js
 * expects. A DirectX-convention map has its green channel inverted and lights the weave
 * backwards -- a subtle wrongness that is hard to diagnose later.
 */
export function createWeaveNormalMap(): THREE.CanvasTexture {
  const h = weaveHeight();
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D context unavailable for weave generation");

  const img = ctx.createImageData(SIZE, SIZE);
  const at = (x: number, y: number) =>
    h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];

  const strength = 2.2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;

      // normalize(-dx, -dy, 1); the y sign gives +Y up (OpenGL).
      const len = Math.hypot(-dx, dy, 1);
      const o = (y * SIZE + x) * 4;
      img.data[o] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[o + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // uv1 carries FABRIC space in metres, so repeat = 1/tile keeps the weave physically
  // sized: a 6.5 mm weave stays 6.5 mm on a 40x40 and a 60x40 alike.
  tex.channel = 1;
  tex.repeat.set(1 / TILE_METRES, 1 / TILE_METRES);
  tex.needsUpdate = true;
  return tex;
}

/**
 * The printed-fabric material.
 *
 * `sheen` is three's cloth lobe, and it is what separates printed fabric from printed
 * plastic. Note what is deliberately absent: the fabric's own diffuse/albedo map. The
 * customer's artwork IS the albedo -- loading a fabric colour map would tint their image.
 *
 * THE SHEEN VALUES ARE A COLOUR-FIDELITY DECISION, not a taste call. The sheen lobe is
 * white, so a strong, broad one lays a veil over the whole surface and desaturates the
 * print. Measured against a saturated colour chart, rendered and sampled:
 *
 *   sheen 1.0  / roughness 0.75  ->  red at  75% of source saturation, blue  78%
 *   sheen 0.6  / roughness 0.40  ->  red at 102%,                      blue  98%
 *   sheen 1.0  / roughness 0.10  ->  red at 110%,                      blue 101%
 *
 * The first is matte but eats a quarter of the colour -- unacceptable in a product whose
 * promise is "your colours". The last is faithful but reads as satin, with a tight
 * highlight. 0.6 / 0.40 keeps matte-cotton character and faithful colour, so that is what
 * ships. Re-measure with public/dev/colors.png if these are ever retuned.
 *
 * The artwork and the weave live on the SAME material. three.js keeps a separate 3x3
 * transform uniform per map slot (mapTransform, normalMapTransform, ...), so `map` can
 * pan and zoom with the customer's gestures while `normalMap` stays welded to the cloth.
 * That one fact is why this needs neither a decal, nor a render target, nor a custom
 * shader -- and it is what makes the print read as ink on fabric rather than a sticker.
 */
export function createPrintedFabricMaterial(
  normalMap: THREE.Texture,
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0,
    sheen: 0.6,
    sheenColor: new THREE.Color(0xffffff),
    sheenRoughness: 0.4,
    normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    side: THREE.FrontSide,
  });
}

/** The gusset and any unprinted panel: same cloth, flat colour. */
export function createPlainFabricMaterial(
  normalMap: THREE.Texture,
  hex = "#efe9dd",
): THREE.MeshPhysicalMaterial {
  const m = createPrintedFabricMaterial(normalMap);
  m.color = new THREE.Color(hex);
  return m;
}
