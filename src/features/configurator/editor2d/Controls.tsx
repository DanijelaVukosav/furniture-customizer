"use client";

import { useEffect, useId, useRef, useState } from "react";

import {
  DPI_BLOCK,
  DPI_WARN,
  FAMILIES,
  dinars,
  familyOf,
  findSku,
  type Sku,
} from "../catalog/skus";
import { EXPONENT, getCushionGeometry } from "../geometry/buildCushionGeometry";
import { useDesignStore } from "../store/useDesignStore";
import { T } from "../strings";
import { drawArtwork, traceSuperellipse } from "./canvasDraw";

/**
 * Controls, after a deliberate cull.
 *
 * What left, and why: the nudge pad (1 mm is 0.2% of a 466 mm panel, and drag is already
 * pixel-exact at any zoom), the centre button (reset is its superset), both numeric fields
 * for zoom (SliderRow already prints the value, and the field quantised a continuous
 * number), flip-vertical (verified redundant in derive.ts -- flipH at theta+180 produces a
 * bit-identical matrix), the guides checkbox (now drawn automatically during a drag, which
 * is the only moment it helps), the filename and pixel-count readouts (file-manager
 * vocabulary a customer cannot act on), and the separate dropzone rectangle (the editor
 * canvas is already the right shape, in the right place -- it IS the drop target).
 *
 * What survives behind a disclosure: free rotation with its degree field and flip
 * horizontal. Product decision 6 locked free rotation plus a numeric field, so those are
 * not ours to cut -- but they are a graphics need, not a photo need, so they do not sit in
 * the first screen.
 */

/* -------------------------------------------------------------- shape + size */

/** One shape, drawn as the customer's own artwork clipped to that outline. */
export function ShapeStill({
  sku,
  size,
  active,
  className,
}: {
  sku: Sku;
  size: number;
  active?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const record = useDesignStore((s) => s.record);
  const art = useDesignStore((s) =>
    s.image.status === "ready" ? s.image.canvas : undefined,
  );

  const n = EXPONENT[sku.shape];
  const ratio = sku.widthCm / sku.heightCm;

  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = ratio >= 1 ? size : size * ratio;
    const h = ratio >= 1 ? size / ratio : size;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    traceSuperellipse(ctx, n, w, h, 120);

    if (art) {
      // Each shape has its own panel arc lengths, so each crops the design differently --
      // which is the whole reason this is drawn rather than iconified.
      const area = getCushionGeometry({
        w: sku.widthCm / 100,
        h: sku.heightCm / 100,
        shape: sku.shape,
      }).printArea;
      ctx.save();
      ctx.clip();
      ctx.fillStyle = record.bgHex;
      ctx.fillRect(0, 0, w, h);
      drawArtwork(ctx, art, record, area, w, h);
      ctx.restore();
      ctx.beginPath();
      traceSuperellipse(ctx, n, w, h, 120);
      ctx.strokeStyle = active ? "rgba(46,58,110,0.9)" : "rgba(29,26,23,0.28)";
      ctx.lineWidth = 1.25;
      ctx.stroke();
    } else {
      ctx.fillStyle = active ? "rgba(46,58,110,0.12)" : "rgba(29,26,23,0.06)";
      ctx.fill();
      ctx.strokeStyle = active ? "rgba(46,58,110,0.8)" : "rgba(29,26,23,0.34)";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }, [art, record, n, ratio, size, active, sku.shape, sku.widthCm, sku.heightCm]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}

export function ShapeAndSize() {
  const skuId = useDesignStore((s) => s.skuId);
  const setSku = useDesignStore((s) => s.setSku);
  const sku = findSku(skuId);
  const family = familyOf(sku);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <span className="ctl-label">{T.shape}</span>
        <div className="flex flex-wrap gap-2">
          {FAMILIES.map((f) => {
            const on = f.shape === family.shape;
            return (
              <button
                key={f.shape}
                type="button"
                aria-pressed={on}
                onClick={() => setSku(f.skus[0].id)}
                className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 transition-colors ${
                  on
                    ? "border-indigo bg-indigo-soft text-ink"
                    : "border-line-strong bg-panel text-muted hover:text-ink"
                }`}
              >
                <ShapeStill sku={f.skus[0]} size={22} active={on} />
                <span className="text-[13px]">{T.shapes[f.shape] ?? f.shape}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <span className="ctl-label">{T.size}</span>
        <div className="flex flex-wrap gap-2">
          {family.skus.map((s) => {
            const on = s.id === skuId;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => setSku(s.id)}
                className={`min-h-[44px] rounded-lg border px-3 text-left transition-colors ${
                  on
                    ? "border-indigo bg-indigo-soft"
                    : "border-line-strong bg-panel hover:border-faint"
                }`}
              >
                <span className="block text-[13px] tabular-nums">
                  {s.widthCm} × {s.heightCm} cm
                </span>
                <span className="block text-xs tabular-nums text-muted">
                  {dinars.format(s.priceRsd)}
                </span>
              </button>
            );
          })}
        </div>
        <p className="hint">{T.shapeHint}</p>
      </div>
    </div>
  );
}

/**
 * Replacing the picture, with the warning it owes the customer.
 *
 * setImage rebuilds the record from defaultRecord, so a new file silently discards zoom,
 * rotation, pan and flips. That is the one place the interface used to lie by omission.
 */
export function ReplaceImage() {
  const ready = useDesignStore((s) => s.image.status === "ready");
  if (!ready) return null;
  return (
    <button
      type="button"
      title={T.uploadReplaceWarn}
      onClick={() => {
        const el = document.querySelector<HTMLInputElement>('input[type="file"]');
        el?.click();
      }}
      className="text-[13px] text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
    >
      {T.uploadReplace}
    </button>
  );
}

/* -------------------------------------------------------------- placement */

/**
 * Zoom, with the sharpness limit marked on its own track.
 *
 * The resolution warning used to be a permanent tinted box four sections from the control
 * that causes it. `recommendedMaxZoom` returns a concrete zoom and the range is a fixed
 * 100-400%, so the limit is a computable POSITION -- which puts the warning on the thing
 * the customer is dragging.
 */
export function ZoomRow() {
  const id = useId();
  const zoom = useDesignStore((s) => s.record.zoom);
  const setZoom = useDesignStore((s) => s.setZoom);
  const max = useDesignStore((s) => s.zoomMax());
  const has = useDesignStore((s) => s.image.status === "ready");
  const limit = useDesignStore((s) => s.recommendedMaxZoom(DPI_WARN));

  const pct = (v: number) => ((v - 1) / (max - 1)) * 100;
  const markAt = limit > 1.02 && limit < max ? pct(limit) : null;

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="ctl-label">
          {T.zoom}
        </label>
        <span className="text-xs tabular-nums text-muted">{Math.round(zoom * 100)}%</span>
      </div>
      <div className="relative">
        <input
          id={id}
          type="range"
          className="slider"
          min={1}
          max={max}
          step={0.01}
          value={Math.min(zoom, max)}
          disabled={!has}
          // Anchored at the centre so the slider, the wheel and a pinch all zoom about the
          // same point. Without an anchor the slider drifted against the other two.
          onChange={(e) => setZoom(Number(e.target.value), { u: 0.5, v: 0.5 })}
        />
        {markAt !== null && (
          <span
            aria-hidden="true"
            title={T.sharpLimit}
            className="pointer-events-none absolute top-1/2 h-3 w-px -translate-y-1/2 bg-madder/70"
            style={{ left: `calc(${markAt}% )` }}
          />
        )}
      </div>
    </div>
  );
}

/** The sharpness verdict, in words. The DPI number itself moved into the disclosure. */
export function Sharpness() {
  const dpi = useDesignStore((s) => s.derived.dpi);
  const has = useDesignStore((s) => s.image.status === "ready");
  if (!has) return null;

  const level = dpi >= DPI_WARN ? "ok" : dpi >= DPI_BLOCK ? "warn" : "low";
  const word = { ok: T.sharpGood, warn: T.sharpWarn, low: T.sharpLow }[level];
  const tone = { ok: "text-ok", warn: "text-warn", low: "text-madder" }[level];

  return <p className={`text-[13px] font-medium ${tone}`}>{word}</p>;
}

export function PlacementActions() {
  const has = useDesignStore((s) => s.image.status === "ready");
  const record = useDesignStore((s) => s.record);
  const rotateBy = useDesignStore((s) => s.rotateBy);
  const setRotation = useDesignStore((s) => s.setRotation);
  const toggleFlipH = useDesignStore((s) => s.toggleFlipH);
  const reset = useDesignStore((s) => s.reset);
  const dpi = useDesignStore((s) => s.derived.dpi);

  const [open, setOpen] = useState(false);

  // Reset is only offered once there is something to undo, rather than sitting permanently
  // greyed out: the default record starts centred at zoom 1, so anything else is a change.
  const touched =
    record.zoom !== 1 ||
    record.panU !== 0 ||
    record.panV !== 0 ||
    record.thetaDeg !== 0 ||
    record.flipH;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!has} onClick={() => rotateBy(90)} className="ctl">
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="none">
            <path d="M12.6 6.4A5.2 5.2 0 1 0 13.1 9.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M14.8 3v3.8H11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {T.rotate90}
        </button>
        {has && touched && (
          <button type="button" onClick={reset} className="ctl">
            {T.reset}
          </button>
        )}
      </div>

      <div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          disabled={!has}
          className="flex min-h-[36px] items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-ink disabled:opacity-40"
        >
          <svg
            viewBox="0 0 16 16"
            className="size-3.5"
            aria-hidden="true"
            fill="none"
            style={{ transform: open ? "rotate(90deg)" : "none" }}
          >
            <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {T.advanced}
        </button>

        {open && (
          <div className="mt-3 space-y-3 border-l border-line pl-4">
            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="ctl-label">{T.rotation}</span>
                <span className="text-xs tabular-nums text-muted">
                  {Math.round(record.thetaDeg)}°
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  className="slider"
                  min={-180}
                  max={180}
                  step={1}
                  value={record.thetaDeg}
                  onChange={(e) => setRotation(Number(e.target.value))}
                  aria-label={T.rotation}
                />
                <input
                  type="number"
                  className="numeric"
                  min={-180}
                  max={180}
                  value={Math.round(record.thetaDeg)}
                  // Snapping stays ON here. The field used to pass snap=false, so typing a
                  // value deliberately bypassed the magnetic snap the slider applies -- two
                  // controls for one number disagreeing with each other.
                  onChange={(e) => setRotation(Number(e.target.value))}
                  aria-label={T.rotation}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={toggleFlipH}
              aria-pressed={record.flipH}
              className="ctl"
            >
              {T.flipH}
            </button>

            <p className="hint">{T.nudgeHint}</p>
            <p className="hint tabular-nums">{Math.round(dpi)} DPI</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- order */

export function OrderBar() {
  const skuId = useDesignStore((s) => s.skuId);
  const has = useDesignStore((s) => s.image.status === "ready");
  const [noted, setNoted] = useState(false);
  const sku = findSku(skuId);

  return (
    // Sticky SCOPED to the studio band, not fixed to the viewport. Fixed positioning was
    // correct only while the page was exactly one screen tall; on a scrolling page it would
    // float the price bar over every band below.
    <div className="sticky bottom-0 border-t border-studio-line bg-studio/95 px-5 py-3 backdrop-blur lg:px-6">
      <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-4 max-sm:justify-end">
        {/* Hidden on phones: at 390px the name and the delivery line squeezed the price and
            the action, and both facts are already on screen -- the size in the picker just
            above, the delivery promise in the opening lines. */}
        <div className="hidden min-w-0 sm:block">
          <p className="truncate text-[13px] font-medium">
            {T.shapes[sku.shape]} {sku.widthCm} × {sku.heightCm} cm
          </p>
          <p className="hint">{T.delivery}</p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <p className="t-display text-[1.6rem] leading-none tabular-nums">
            {dinars.format(sku.priceRsd)}
          </p>
          <button
            type="button"
            disabled={!has}
            onClick={() => setNoted(true)}
            className="flex min-h-[48px] items-center justify-center rounded-lg bg-indigo px-6 text-sm font-semibold text-white transition-colors hover:bg-indigo/90 disabled:bg-line-strong disabled:text-muted"
          >
            {has ? T.order : T.needImage}
          </button>
        </div>
      </div>
      {noted && (
        <p className="hint mx-auto mt-2 max-w-[1180px]" role="status">
          {T.orderSoon}
        </p>
      )}
    </div>
  );
}
