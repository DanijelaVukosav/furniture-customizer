"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";

import { DPI_BLOCK, DPI_WARN, SKUS, findSku, type Sku } from "../catalog/skus";
import { EXPONENT, getCushionGeometry } from "../geometry/buildCushionGeometry";
import { drawArtwork, traceSuperellipse } from "./canvasDraw";
import { useDesignStore } from "../store/useDesignStore";
import { T } from "../strings";
import { loadImageFile } from "../upload/loadImage";

export function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="field-label">{title}</h2>
        {hint && <p className="hint mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * The cushion's real outline, drawn from the same superellipse exponent the geometry uses.
 *
 * Picking a shape by looking at its silhouette beats reading it out of a dropdown: the
 * difference between a square, a lumbar and a round cushion is entirely visual, so the
 * control should be too.
 */
/**
 * The cushion's real outline, with the customer's own design inside it.
 *
 * This is the one control that earns a canvas instead of an icon. Picking between a square,
 * a lumbar and a round cushion is a visual judgement, and the honest question is not "what
 * shape is that" but "how does MY picture sit on it" -- each shape has a different aspect,
 * so cover-fit crops each one differently. Showing that is both the useful answer and the
 * reason someone tries the other shapes at all.
 *
 * It draws through the same helpers as the big editor, so a chip can never disagree with
 * the preview it is a thumbnail of.
 */
function Silhouette({ sku, active }: { sku: Sku; active: boolean }) {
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
    const S = 56;
    const w = ratio >= 1 ? S : S * ratio;
    const h = ratio >= 1 ? S / ratio : S;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.beginPath();
    traceSuperellipse(ctx, n, w, h, 96);

    if (art) {
      // Each shape has its own panel arc lengths, so each crops the design differently --
      // which is exactly what makes this worth drawing.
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
      traceSuperellipse(ctx, n, w, h, 96);
      ctx.strokeStyle = active ? "rgba(46,58,110,0.9)" : "rgba(29,26,23,0.35)";
      ctx.lineWidth = 1.25;
      ctx.stroke();
    } else {
      ctx.fillStyle = active ? "rgba(46,58,110,0.14)" : "rgba(29,26,23,0.07)";
      ctx.fill();
      ctx.strokeStyle = active ? "rgba(46,58,110,0.85)" : "rgba(29,26,23,0.4)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }, [art, record, n, ratio, active, sku.shape, sku.widthCm, sku.heightCm]);

  return (
    <div className="flex h-14 items-center justify-center">
      <canvas ref={ref} aria-hidden="true" className="rounded-[3px]" />
    </div>
  );
}

export function ShapePicker() {
  const skuId = useDesignStore((s) => s.skuId);
  const setSku = useDesignStore((s) => s.setSku);

  return (
    <Section title={T.shape} hint={T.shapeHint}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
        {SKUS.map((s) => {
          const active = s.id === skuId;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSku(s.id)}
              aria-pressed={active}
              className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 transition-colors ${
                active
                  ? "border-indigo bg-indigo-soft text-indigo"
                  : "border-line bg-panel text-muted hover:border-line-strong hover:text-ink"
              }`}
            >
              <Silhouette sku={s} active={active} />
              <span className={`text-xs tabular-nums leading-tight ${active ? "font-semibold text-ink" : ""}`}>
                {s.widthCm} × {s.heightCm}
              </span>
            </button>
          );
        })}
      </div>
    </Section>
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
      // A file input fires `change` only when the SELECTION changes, so without this,
      // re-picking the same file -- or picking again after a rejected one -- does nothing.
      el.value = "";
    }
  }

  const ready = image.status === "ready";
  const [over, setOver] = useState(false);

  async function take(file: File | undefined) {
    if (!file) return;
    setImage({ status: "loading", wi: 1, hi: 1 });
    setImage(await loadImageFile(file));
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setOver(false);
    void take(e.dataTransfer.files?.[0]);
  }

  return (
    <Section title={T.upload}>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handle(e)}
        className="sr-only"
      />

      {ready ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-panel p-2.5">
          {/* The thumbnail is the reassurance: the customer sees we have THEIR picture. */}
          <ImageThumb />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{image.fileName}</p>
            <p className="hint tabular-nums">
              {image.wi} × {image.hi} piksela
            </p>
          </div>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="ctl shrink-0 !min-h-[36px] !text-xs"
          >
            {T.uploadReplace}
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={`rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
            over ? "border-indigo bg-indigo-soft" : "border-line-strong bg-panel"
          }`}
        >
          <svg viewBox="0 0 24 24" className="mx-auto mb-2 size-7 text-faint" fill="none" aria-hidden="true">
            <path d="M3 16.5V19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M12 3v12m0-12L7.5 7.5M12 3l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="text-[13px] font-medium">
            {over ? T.uploadDropActive : T.uploadDrop}
          </p>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="ctl mt-3"
          >
            {T.uploadCta}
          </button>
          <p className="hint mt-2">{T.uploadHint}</p>
        </div>
      )}

      {image.status === "loading" && <p className="hint">{T.loading}</p>}
      {image.status === "error" && (
        <p className="text-xs leading-relaxed text-low">
          {T.errors[image.message ?? "decode"] ?? T.errors.decode}
        </p>
      )}
    </Section>
  );
}

/** Shows the customer's own picture back to them, straight from the decoded canvas. */
function ImageThumb() {
  const canvas = useDesignStore((s) => s.image.canvas);
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !canvas) return;
    // Centre-crop to a square so portrait and landscape uploads both read cleanly.
    const side = Math.min(canvas.width, canvas.height);
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.drawImage(
      canvas,
      (canvas.width - side) / 2,
      (canvas.height - side) / 2,
      side,
      side,
      0,
      0,
      el.width,
      el.height,
    );
  }, [canvas]);

  return (
    <canvas
      ref={ref}
      width={80}
      height={80}
      className="size-10 shrink-0 rounded-lg border border-line"
      aria-hidden="true"
    />
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  suffix,
  disabled,
  onChange,
  onNumber,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  disabled: boolean;
  onChange: (v: number) => void;
  onNumber: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="ctl-label">
          {label}
        </label>
        <span className="text-xs tabular-nums text-muted">
          {Math.round(value)}
          {suffix}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="range"
          className="slider"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <input
          type="number"
          className="numeric"
          value={Math.round(value)}
          disabled={disabled}
          onChange={(e) => onNumber(Number(e.target.value))}
          aria-label={label}
        />
      </div>
    </div>
  );
}

const Arrow = ({ dir }: { dir: "up" | "down" | "left" | "right" }) => {
  const rot = { up: 0, right: 90, down: 180, left: 270 }[dir];
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="none" style={{ transform: `rotate(${rot}deg)` }}>
      <path d="M8 13V3M8 3 4.2 6.8M8 3l3.8 3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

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
    <div className="space-y-5">
      <SliderRow
        label={T.zoom}
        value={record.zoom * 100}
        min={100}
        max={zoomMax * 100}
        step={1}
        suffix="%"
        disabled={!has}
        onChange={(v) => setZoom(v / 100)}
        onNumber={(v) => setZoom(v / 100)}
      />

      <div className="space-y-2">
        <SliderRow
          label={T.rotation}
          value={record.thetaDeg}
          min={-180}
          max={180}
          step={1}
          suffix="°"
          disabled={!has}
          onChange={(v) => setRotation(v)}
          onNumber={(v) => setRotation(v, false)}
        />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={!has} onClick={() => rotateBy(-90)} className="ctl" aria-label={T.rotateLeft}>
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="none">
              <path d="M3.4 6.4A5.2 5.2 0 1 1 2.9 9.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M1.2 3v3.8H5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            90°
          </button>
          <button type="button" disabled={!has} onClick={() => rotateBy(90)} className="ctl" aria-label={T.rotateRight}>
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="none">
              <path d="M12.6 6.4A5.2 5.2 0 1 0 13.1 9.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M14.8 3v3.8H11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            90°
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <span className="ctl-label">{T.move}</span>
        <div className="mx-auto grid w-[164px] grid-cols-3 gap-1.5">
          <span />
          <button type="button" disabled={!has} onClick={() => nudgeMm(0, 1)} className="ctl !px-0" aria-label={T.moveUp}>
            <Arrow dir="up" />
          </button>
          <span />
          <button type="button" disabled={!has} onClick={() => nudgeMm(-1, 0)} className="ctl !px-0" aria-label={T.moveLeft}>
            <Arrow dir="left" />
          </button>
          <button type="button" disabled={!has} onClick={center} className="ctl !px-0" aria-label={T.center}>
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="none">
              <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 1.2v2.6M8 12.2v2.6M1.2 8h2.6M12.2 8h2.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
          <button type="button" disabled={!has} onClick={() => nudgeMm(1, 0)} className="ctl !px-0" aria-label={T.moveRight}>
            <Arrow dir="right" />
          </button>
          <span />
          <button type="button" disabled={!has} onClick={() => nudgeMm(0, -1)} className="ctl !px-0" aria-label={T.moveDown}>
            <Arrow dir="down" />
          </button>
          <span />
        </div>
        <p className="hint text-center">{T.nudgeHint}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!has} onClick={toggleFlipH} aria-pressed={record.flipH} className="ctl">
          {T.flipH}
        </button>
        <button type="button" disabled={!has} onClick={toggleFlipV} aria-pressed={record.flipV} className="ctl">
          {T.flipV}
        </button>
        <button type="button" disabled={!has} onClick={reset} className="ctl col-span-2">
          {T.reset}
        </button>
      </div>
    </div>
  );
}

/**
 * Resolution feedback.
 *
 * Reports rather than blocks: the zoom range stays usable and this says where sharpness
 * ends. It also names the physical panel size, because that is the number that decides
 * whether an image is big enough -- and it changes when the customer picks another size.
 */
export function QualityBadge() {
  const dpi = useDesignStore((s) => s.derived.dpi);
  const area = useDesignStore((s) => s.printArea);
  const skuId = useDesignStore((s) => s.skuId);
  const has = useDesignStore((s) => s.image.status === "ready");
  const recommended = useDesignStore((s) => s.recommendedMaxZoom(DPI_WARN));

  const sku = findSku(skuId);
  const panel = `${(area.wMm / 10).toFixed(1)} × ${(area.hMm / 10).toFixed(1)} cm`;

  if (!has) {
    return (
      <p className="hint">
        {T.printArea} {panel}
        <span className="block text-faint">
          za jastuk {sku.widthCm} × {sku.heightCm} cm, {T.bothFaces.toLowerCase()}
        </span>
      </p>
    );
  }

  const level = dpi >= DPI_WARN ? "ok" : dpi >= DPI_BLOCK ? "warn" : "low";
  const tone = {
    ok: "border-ok/25 bg-ok-soft text-ok",
    warn: "border-warn/25 bg-warn-soft text-warn",
    low: "border-low/25 bg-low-soft text-low",
  }[level];
  const word = { ok: T.dpiGood, warn: T.dpiWarn, low: T.dpiLow }[level];

  return (
    <div className={`space-y-1.5 rounded-xl border px-3 py-2.5 ${tone}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold">{word}</span>
        <span className="text-xs tabular-nums opacity-75">{Math.round(dpi)} DPI</span>
      </div>
      <p className="text-xs leading-relaxed opacity-85">
        {recommended > 1.02 ? T.dpiRecommend(Math.round(recommended * 100)) : T.dpiAlreadyLow}
      </p>
      <p className="text-xs leading-relaxed text-muted">
        {T.printArea} {panel}, {T.bothFaces.toLowerCase()}
      </p>
    </div>
  );
}


const dinars = new Intl.NumberFormat("sr-Latn-RS", {
  style: "currency",
  currency: "RSD",
  maximumFractionDigits: 0,
});

/**
 * The closing step: what you are getting, what it costs, and the way forward.
 *
 * Sticky at the foot of the panel so the price and the action stay reachable however far
 * the customer has scrolled -- on a phone that is the difference between a tool and a shop.
 * The button is honest about where the flow currently ends rather than pretending to take
 * an order it cannot yet place.
 */
export function OrderSummary() {
  const skuId = useDesignStore((s) => s.skuId);
  const has = useDesignStore((s) => s.image.status === "ready");
  const [noted, setNoted] = useState(false);

  const sku = findSku(skuId);

  return (
    // Fixed to the viewport on phones, where the panel has no bounded height for sticky to
    // latch onto; sticky inside the scrollport on desktop, where it does.
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 px-5 py-3.5 backdrop-blur lg:sticky lg:-mx-6 lg:mt-2 lg:px-6">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold">{sku.label}</p>
          <p className="hint">{T.orderHint}</p>
        </div>
        <p className="t-display shrink-0 text-[1.4rem] leading-none tabular-nums">
          {dinars.format(sku.priceRsd)}
        </p>
      </div>

      <button
        type="button"
        disabled={!has}
        onClick={() => setNoted(true)}
        className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-indigo text-sm font-semibold text-white transition-colors hover:bg-indigo/90 disabled:bg-line-strong disabled:text-muted"
      >
        {has ? T.order : T.needImage}
      </button>

      {noted && (
        <p className="hint mt-2" role="status">
          {T.orderSoon}
        </p>
      )}
    </div>
  );
}
