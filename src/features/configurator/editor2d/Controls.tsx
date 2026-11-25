"use client";

import { useRef, type ChangeEvent } from "react";

import { DPI_BLOCK, DPI_WARN, SKUS } from "../catalog/skus";
import { useDesignStore } from "../store/useDesignStore";
import { T } from "../strings";
import { loadImageFile } from "../upload/loadImage";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
        {label}
      </div>
      {children}
    </div>
  );
}

const btn =
  "min-h-[44px] rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700 transition hover:bg-stone-100 active:bg-stone-200 disabled:opacity-40";

export function ShapePicker() {
  const skuId = useDesignStore((s) => s.skuId);
  const setSku = useDesignStore((s) => s.setSku);
  return (
    <Field label={T.shape}>
      <select
        value={skuId}
        onChange={(e) => setSku(e.target.value)}
        className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-800"
      >
        {SKUS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      <p className="text-xs text-stone-500">{T.shapeHint}</p>
    </Field>
  );
}

export function Uploader() {
  const input = useRef<HTMLInputElement | null>(null);
  const image = useDesignStore((s) => s.image);
  const setImage = useDesignStore((s) => s.setImage);

  async function handle(e: ChangeEvent<HTMLInputElement>) {
    const el = e.target;
    const file = el.files?.[0];
    if (!file) return;
    try {
      setImage({ status: "loading", wi: 1, hi: 1 });
      setImage(await loadImageFile(file));
    } finally {
      // Clearing the value is what makes "replace image" actually work. A file input fires
      // `change` only when the selection CHANGES, so re-picking the same file -- or picking
      // again after a rejected one -- is silently a no-op, which reads as a broken button.
      el.value = "";
    }
  }

  return (
    <Field label={T.upload}>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handle(e)}
        className="hidden"
      />
      <button type="button" onClick={() => input.current?.click()} className={`${btn} w-full`}>
        {image.status === "ready" ? T.uploadReplace : T.uploadCta}
      </button>
      {image.status === "loading" && <p className="text-xs text-stone-500">{T.loading}</p>}
      {image.status === "error" && (
        <p className="text-xs text-red-700">
          {T.errors[image.message ?? "decode"] ?? T.errors.decode}
        </p>
      )}
      {image.status === "ready" ? (
        <p className="truncate text-xs text-stone-500">
          {image.fileName} · {image.wi}×{image.hi} px
        </p>
      ) : (
        <p className="text-xs text-stone-500">{T.uploadHint}</p>
      )}
    </Field>
  );
}

export function PlacementControls() {
  const record = useDesignStore((s) => s.record);
  const zoomMax = useDesignStore((s) => s.zoomMax());
  const has = useDesignStore((s) => s.image.status === "ready");

  const setZoom = useDesignStore((s) => s.setZoom);
  const setRotation = useDesignStore((s) => s.setRotation);
  const rotateBy = useDesignStore((s) => s.rotateBy);
  const nudgeMm = useDesignStore((s) => s.nudgeMm);
  const toggleFlipH = useDesignStore((s) => s.toggleFlipH);
  const toggleFlipV = useDesignStore((s) => s.toggleFlipV);
  const center = useDesignStore((s) => s.center);
  const reset = useDesignStore((s) => s.reset);

  return (
    <div className="space-y-4" aria-disabled={!has}>
      <Field label={`${T.zoom} — ${Math.round(record.zoom * 100)}%`}>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={1}
            max={Math.max(1.01, zoomMax)}
            step={0.01}
            value={Math.min(record.zoom, zoomMax)}
            disabled={!has}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="h-11 w-full accent-stone-700"
            aria-label={T.zoom}
          />
          <input
            type="number"
            min={100}
            max={Math.round(zoomMax * 100)}
            value={Math.round(record.zoom * 100)}
            disabled={!has}
            onChange={(e) => setZoom(Number(e.target.value) / 100)}
            className="min-h-[44px] w-20 rounded-lg border border-stone-300 px-2 text-sm"
            aria-label={T.zoom}
          />
        </div>
      </Field>

      <Field label={`${T.rotation} — ${record.thetaDeg.toFixed(0)}°`}>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={record.thetaDeg}
            disabled={!has}
            onChange={(e) => setRotation(Number(e.target.value))}
            className="h-11 w-full accent-stone-700"
            aria-label={T.rotation}
          />
          <input
            type="number"
            min={-180}
            max={180}
            value={Math.round(record.thetaDeg)}
            disabled={!has}
            onChange={(e) => setRotation(Number(e.target.value), false)}
            className="min-h-[44px] w-20 rounded-lg border border-stone-300 px-2 text-sm"
            aria-label={T.rotation}
          />
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={!has} onClick={() => rotateBy(-90)} className={`${btn} flex-1`}>
            ↺ 90°
          </button>
          <button type="button" disabled={!has} onClick={() => rotateBy(90)} className={`${btn} flex-1`}>
            ↻ 90°
          </button>
        </div>
      </Field>

      <Field label={T.move}>
        <div className="mx-auto grid w-[148px] grid-cols-3 gap-1.5">
          <span />
          <button type="button" disabled={!has} onClick={() => nudgeMm(0, 1)} className={btn} aria-label={T.moveUp}>
            ↑
          </button>
          <span />
          <button type="button" disabled={!has} onClick={() => nudgeMm(-1, 0)} className={btn} aria-label={T.moveLeft}>
            ←
          </button>
          <button type="button" disabled={!has} onClick={center} className={`${btn} text-xs`} aria-label={T.center}>
            ⌖
          </button>
          <button type="button" disabled={!has} onClick={() => nudgeMm(1, 0)} className={btn} aria-label={T.moveRight}>
            →
          </button>
          <span />
          <button type="button" disabled={!has} onClick={() => nudgeMm(0, -1)} className={btn} aria-label={T.moveDown}>
            ↓
          </button>
          <span />
        </div>
        <p className="text-center text-xs text-stone-500">{T.nudgeHint}</p>
      </Field>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!has}
          onClick={toggleFlipH}
          className={`${btn} ${record.flipH ? "!border-stone-700 !bg-stone-800 !text-white" : ""}`}
        >
          ⇄ {T.flipH}
        </button>
        <button
          type="button"
          disabled={!has}
          onClick={toggleFlipV}
          className={`${btn} ${record.flipV ? "!border-stone-700 !bg-stone-800 !text-white" : ""}`}
        >
          ⇅ {T.flipV}
        </button>
        <button type="button" disabled={!has} onClick={center} className={btn}>
          {T.center}
        </button>
        <button type="button" disabled={!has} onClick={reset} className={btn}>
          {T.reset}
        </button>
      </div>
    </div>
  );
}

/**
 * The resolution badge.
 *
 * Icon + word + number, never colour alone. The zoom slider is already clamped at the
 * point where DPI would fall below DPI_BLOCK, so this reports rather than scolds -- and it
 * re-evaluates when the cushion SIZE changes, which is the moment a previously-fine image
 * becomes too small and the most common complaint in this product category.
 */
export function QualityBadge() {
  const dpi = useDesignStore((s) => s.derived.dpi);
  const area = useDesignStore((s) => s.printArea);
  const record = useDesignStore((s) => s.record);
  const has = useDesignStore((s) => s.image.status === "ready");
  const recommended = useDesignStore((s) => s.recommendedMaxZoom(DPI_WARN));
  if (!has) return null;

  const level = dpi >= DPI_WARN ? "good" : dpi >= DPI_BLOCK ? "warn" : "low";
  const style = {
    good: "border-emerald-300 bg-emerald-50 text-emerald-900",
    warn: "border-amber-300 bg-amber-50 text-amber-900",
    low: "border-red-300 bg-red-50 text-red-900",
  }[level];
  const icon = { good: "✓", warn: "!", low: "×" }[level];
  const word = { good: T.dpiGood, warn: T.dpiWarn, low: T.dpiLow }[level];

  return (
    <div className={`space-y-1 rounded-lg border px-3 py-2 text-xs ${style}`}>
      <div className="font-semibold">
        {icon} {word} — {Math.round(dpi)} DPI
      </div>
      <div className="opacity-80">
        {T.printArea}: {(area.wMm / 10).toFixed(1)} × {(area.hMm / 10).toFixed(1)} cm ·{" "}
        {T.bothFaces}
      </div>
      <div className="opacity-80">
        {recommended > 1.02
          ? `${T.dpiRecommend} ${Math.round(recommended * 100)}%`
          : T.dpiAlreadyLow}
      </div>
      <div className="opacity-70">
        X {(record.panU * area.wMm / 10).toFixed(1)} cm · Y{" "}
        {(record.panV * area.hMm / 10).toFixed(1)} cm
      </div>
    </div>
  );
}
