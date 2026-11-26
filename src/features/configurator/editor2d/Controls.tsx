"use client";

import { useId, useRef, type ChangeEvent, type ReactNode } from "react";

import { DPI_BLOCK, DPI_WARN, SKUS, findSku } from "../catalog/skus";
import { EXPONENT } from "../geometry/buildCushionGeometry";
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
function Silhouette({ n, aspect }: { n: number; aspect: number }) {
  const S = 44;
  const w = aspect >= 1 ? S : S * aspect;
  const h = aspect >= 1 ? S / aspect : S;
  const pts: string[] = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const nx = Math.sign(c) * Math.abs(c) ** (2 / n);
    const ny = Math.sign(s) * Math.abs(s) ** (2 / n);
    pts.push(`${(S / 2 + (nx * w) / 2).toFixed(2)},${(S / 2 - (ny * h) / 2).toFixed(2)}`);
  }
  const d = pts.join(" ");
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="h-10 w-10" aria-hidden="true">
      <polygon points={d} fill="currentColor" opacity={0.13} />
      <polygon points={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

export function ShapePicker() {
  const skuId = useDesignStore((s) => s.skuId);
  const setSku = useDesignStore((s) => s.setSku);

  return (
    <Section title={T.shape} hint={T.shapeHint}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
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
              <Silhouette n={EXPONENT[s.shape]} aspect={s.widthCm / s.heightCm} />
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

  return (
    <Section title={T.upload}>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handle(e)}
        className="sr-only"
      />
      <button type="button" onClick={() => input.current?.click()} className="ctl w-full">
        {ready ? T.uploadReplace : T.uploadCta}
      </button>

      {image.status === "loading" && <p className="hint">{T.loading}</p>}
      {image.status === "error" && (
        <p className="text-xs leading-relaxed text-low">
          {T.errors[image.message ?? "decode"] ?? T.errors.decode}
        </p>
      )}
      {ready ? (
        <p className="hint truncate">
          {image.fileName}
          <span className="block tabular-nums text-faint">
            {image.wi} × {image.hi} piksela
          </span>
        </p>
      ) : (
        <p className="hint">{T.uploadHint}</p>
      )}
    </Section>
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
        <label htmlFor={id} className="field-label">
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
        <span className="field-label">{T.move}</span>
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
