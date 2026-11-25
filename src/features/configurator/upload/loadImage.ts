import type { ImageState } from "../store/useDesignStore";

/**
 * Upload -> preview bitmap.
 *
 * Two details here are correctness, not polish:
 *
 * 1. THE CANVAS HOP IS MANDATORY. For an ImageBitmap source, three.js skips setting
 *    UNPACK_FLIP_Y / UNPACK_PREMULTIPLY_ALPHA / UNPACK_COLORSPACE_CONVERSION entirely, so
 *    texture.flipY has NO effect and the real orientation depends on whatever GL state the
 *    previous non-ImageBitmap upload left behind. That produces an upside-down print that
 *    reproduces on one machine and not another. Draw into a <canvas> and use CanvasTexture.
 *
 * 2. WE KEEP THE ORIGINAL DIMENSIONS, not the downscaled ones. Every DPI number must be
 *    computed from the pixels the customer actually uploaded, or the resolution warning
 *    lies in the permissive direction.
 */

export const ACCEPTED = ["image/jpeg", "image/png", "image/webp"] as const;

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_PIXELS = 80e6;

/**
 * GPU cost is w*h*4*(4/3) with mipmaps: 1536^2 is ~9 MB, 2048^2 ~22 MB, 4096^2 ~90 MB.
 * MAX_TEXTURE_SIZE is >= 4096 on effectively every device but >= 8191 on only ~80% of
 * Android, so 2048 is unconditionally safe.
 */
function previewCap(): number {
  const mobile =
    typeof navigator !== "undefined" &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return mobile ? 1536 : 2048;
}

export async function loadImageFile(file: File): Promise<ImageState> {
  if (!ACCEPTED.includes(file.type as (typeof ACCEPTED)[number])) {
    return { status: "error", wi: 1, hi: 1, message: "format" };
  }
  if (file.size > MAX_BYTES) {
    return { status: "error", wi: 1, hi: 1, message: "tooLarge" };
  }

  let bitmap: ImageBitmap;
  try {
    // imageOrientation honours the EXIF Orientation tag, so a phone photo taken in
    // portrait does not arrive rotated.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { status: "error", wi: 1, hi: 1, message: "decode" };
  }

  const wi = bitmap.width;
  const hi = bitmap.height;

  if (wi * hi > MAX_PIXELS) {
    bitmap.close();
    return { status: "error", wi, hi, message: "tooManyPixels" };
  }

  const cap = previewCap();
  const scale = Math.min(1, cap / Math.max(wi, hi));
  const pw = Math.max(1, Math.round(wi * scale));
  const ph = Math.max(1, Math.round(hi * scale));

  const canvas = document.createElement("canvas");
  canvas.width = pw;
  canvas.height = ph;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return { status: "error", wi, hi, message: "decode" };
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, pw, ph);
  bitmap.close();

  return { status: "ready", canvas, wi, hi, fileName: file.name };
}
