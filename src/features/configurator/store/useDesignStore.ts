"use client";

import { create } from "zustand";

import {
  anchoredZoom,
  aspect,
  clampPan,
  defaultRecord,
  derive,
  fBase,
  imageAspect,
  resolveF,
  snapAngle,
  zoomCeiling,
  type DerivedTransform,
  type PrintArea,
  type PrintRecord,
} from "@/lib/print-transform";

import { DEFAULT_SKU_ID, findSku } from "../catalog/skus";
import { getCushionGeometry } from "../geometry/buildCushionGeometry";

/**
 * BOUNDARY 3 (docs/architecture.md): this store lives OUTSIDE the <Canvas>.
 *
 * That is not a style preference. WebGL context loss is recovered by remounting the Canvas
 * with a new key; if the design lived in react-three-fiber's state, that remount would
 * wipe the customer's work.
 */

export interface ImageState {
  status: "empty" | "loading" | "ready" | "error";
  /** Downscaled preview bitmap on a canvas, ready for CanvasTexture. */
  canvas?: HTMLCanvasElement;
  /** ORIGINAL upload dimensions, which is what every DPI number must use. */
  wi: number;
  hi: number;
  fileName?: string;
  message?: string;
}

interface DesignState {
  skuId: string;
  record: PrintRecord;
  image: ImageState;
  /** Panel arc lengths for the current SKU -- the authoritative print-area dimensions. */
  printArea: PrintArea;
  derived: DerivedTransform;
  /** Bumped whenever the artwork bitmap is replaced, so the 3D layer rebuilds its texture. */
  textureEpoch: number;

  setSku: (id: string) => void;
  setImage: (next: ImageState) => void;

  panBy: (du: number, dv: number) => void;
  nudgeMm: (dxMm: number, dyMm: number) => void;
  setZoom: (zoom: number, anchor?: { u: number; v: number }) => void;
  zoomBy: (factor: number, anchor?: { u: number; v: number }) => void;
  setRotation: (deg: number, snap?: boolean) => void;
  rotateBy: (deg: number) => void;
  toggleFlipH: () => void;
  toggleFlipV: () => void;
  center: () => void;
  reset: () => void;

  zoomMax: () => number;
  recommendedMaxZoom: (dpiFloor: number) => number;
}

/** Enough travel to be genuinely useful without letting anyone reach absurd crops. */
const ZOOM_MAX = 4;

function areaFor(skuId: string): PrintArea {
  const sku = findSku(skuId);
  return getCushionGeometry({
    w: sku.widthCm / 100,
    h: sku.heightCm / 100,
    shape: sku.shape,
  }).printArea;
}

// Must come from the generator, not a literal: these are panel ARC LENGTHS, which are
// larger than the advertised finished size, and every DPI number depends on them.
const INITIAL_AREA = areaFor(DEFAULT_SKU_ID);
const INITIAL_RECORD = defaultRecord(1, 1);

export const useDesignStore = create<DesignState>((set, get) => {
  /** Re-derives the matrix and re-clamps the pan. Every mutation funnels through here. */
  const commit = (record: PrintRecord, printArea: PrintArea, patch: object = {}) => {
    const Ap = aspect(printArea);
    const Ai = imageAspect(record);
    const f = resolveF(record, printArea);
    const clamped = clampPan(
      record.panU,
      record.panV,
      Ap,
      Ai,
      f,
      record.thetaDeg * (Math.PI / 180),
    );
    const next: PrintRecord = { ...record, ...clamped };
    set({ record: next, printArea, derived: derive(next, printArea), ...patch });
  };

  return {
    skuId: DEFAULT_SKU_ID,
    record: INITIAL_RECORD,
    image: { status: "empty", wi: 1, hi: 1 },
    printArea: INITIAL_AREA,
    derived: derive(INITIAL_RECORD, INITIAL_AREA),
    textureEpoch: 0,

    setSku: (id) => {
      // The record is dimensionless, so the design stays visually identical across a size
      // change. Only the DPI readout and the cover floor move.
      commit(get().record, areaFor(id), { skuId: id });
    },

    setImage: (next) => {
      const current = get();
      if (next.status !== "ready") {
        set({ image: next });
        return;
      }
      const record = defaultRecord(next.wi, next.hi);
      commit(record, current.printArea, {
        image: next,
        textureEpoch: current.textureEpoch + 1,
      });
    },

    panBy: (du, dv) => {
      const { record, printArea } = get();
      commit({ ...record, panU: record.panU + du, panV: record.panV + dv }, printArea);
    },

    nudgeMm: (dxMm, dyMm) => {
      const { record, printArea } = get();
      commit(
        {
          ...record,
          panU: record.panU + dxMm / printArea.wMm,
          panV: record.panV + dyMm / printArea.hMm,
        },
        printArea,
      );
    },

    setZoom: (zoom, anchor) => {
      const { record, printArea } = get();
      const max = get().zoomMax();
      const target = Math.min(max, Math.max(1, zoom));

      if (!anchor) {
        commit({ ...record, zoom: target }, printArea);
        return;
      }
      const fOld = resolveF(record, printArea);
      const fNew = resolveF({ ...record, zoom: target }, printArea);
      const moved = anchoredZoom(
        record.panU,
        record.panV,
        aspect(printArea),
        fOld,
        fNew,
        anchor.u,
        anchor.v,
      );
      commit({ ...record, zoom: target, ...moved }, printArea);
    },

    zoomBy: (factor, anchor) => get().setZoom(get().record.zoom * factor, anchor),

    setRotation: (deg, snap = true) => {
      const { record, printArea } = get();
      let d = ((deg + 180) % 360 + 360) % 360 - 180;
      if (snap) d = snapAngle(d);
      commit({ ...record, thetaDeg: d }, printArea);
    },

    rotateBy: (deg) => get().setRotation(get().record.thetaDeg + deg),

    toggleFlipH: () => {
      const { record, printArea } = get();
      commit({ ...record, flipH: !record.flipH }, printArea);
    },

    toggleFlipV: () => {
      const { record, printArea } = get();
      commit({ ...record, flipV: !record.flipV }, printArea);
    },

    center: () => {
      const { record, printArea } = get();
      commit({ ...record, panU: 0, panV: 0 }, printArea);
    },

    reset: () => {
      const { image, printArea } = get();
      commit(defaultRecord(image.wi, image.hi), printArea);
    },

    /**
     * Zoom range.
     *
     * The plan said to CLAMP the slider at the DPI floor rather than merely warn. That
     * advice does not survive real numbers at real cushion sizes, and clamping is why the
     * control appeared broken. On a 45 cm cushion (466 mm panel arc) the ceiling is:
     *
     *    2.6 MP upload -> 0.87  ->  slider min == max, completely dead
     *   12   MP phone  -> 1.65  ->  barely any travel
     *   36   MP        -> 3.27
     *
     * So for ordinary phone photos the ceiling lands below 2x and the customer cannot
     * meaningfully move the control. A dead slider reads as a bug, and they leave. The
     * honest design is a usable range plus a loud, specific warning -- which the DPI badge
     * already provides, including the zoom at which quality drops.
     */
    zoomMax: () => ZOOM_MAX,

    /** The zoom beyond which effective DPI falls under `dpiFloor`. Drives the badge. */
    recommendedMaxZoom: (dpiFloor: number) => {
      const { record, printArea } = get();
      const base = fBase(record.fit, aspect(printArea), imageAspect(record));
      return zoomCeiling(record.hi, printArea.hMm, dpiFloor, base);
    },
  };
});
