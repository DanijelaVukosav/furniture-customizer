"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useGesture } from "@use-gesture/react";

import { aspect } from "@/lib/print-transform";

import { findSku } from "../catalog/skus";
import { loadImageFile } from "../upload/loadImage";
import { drawArtwork, traceSuperellipse } from "./canvasDraw";
import { EXPONENT } from "../geometry/buildCushionGeometry";
import { useDesignStore } from "../store/useDesignStore";
import { T } from "../strings";

/**
 * The flat print-area editor. It owns EVERY artwork transform; the 3D canvas owns only the
 * camera. That split is why one-finger drag is never ambiguous and needs no mode toggle,
 * and the whole industry has converged on it independently (Printful, Zazzle, Spoonflower,
 * Casetify, Printify).
 *
 * It also pays an engineering dividend that is easy to miss: pan reduces to
 * `panU += dxPx / Wcss` -- pixel-exact, 1:1 with the cursor, independent of zoom and
 * rotation, with no projection maths and no camera coupling.
 *
 * This canvas draws from the SAME derived numbers as the WebGL texture, so the two cannot
 * disagree. It doubles as the honest colour reference: it is unlit and untone-mapped, so
 * it shows the exact sRGB pixels that would go to the printer.
 */
/**
 * The cushion outline in print-UV space.
 *
 * The panel is a superellipse cut from a rectangular print, so the corners of the
 * customer's artwork fall outside the fabric. Showing that boundary is the difference
 * between "my image got cropped weirdly" and "I can see exactly what will be printed".
 */
function strokeOutline(
  ctx: CanvasRenderingContext2D,
  n: number,
  w: number,
  h: number,
) {
  ctx.beginPath();
  traceSuperellipse(ctx, n, w, h);
  ctx.stroke();
}

export function PrintAreaEditor() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const printArea = useDesignStore((s) => s.printArea);
  const skuId = useDesignStore((s) => s.skuId);
  const status = useDesignStore((s) => s.image.status);
  const message = useDesignStore((s) => s.image.message);
  const setImage = useDesignStore((s) => s.setImage);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const [over, setOver] = useState(false);
  // The centre axes are drawn while a drag is in flight and for a beat afterwards. They
  // matter at exactly one moment -- while you are aligning something -- so asking the
  // customer to predict that moment with a checkbox was a control doing no work.
  const [dragging, setDragging] = useState(false);
  const exponent = EXPONENT[findSku(skuId).shape];
  const Ap = aspect(printArea);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const { record, image } = useDesignStore.getState();

    // Fit the print rectangle inside the available box, preserving its aspect.
    const boxW = wrap.clientWidth;
    const boxH = wrap.clientHeight;
    if (boxW < 2 || boxH < 2) return;

    const scale = Math.min(boxW / Ap, boxH);
    const Wcss = scale * Ap;
    const Hcss = scale;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(Wcss * dpr) || canvas.height !== Math.round(Hcss * dpr)) {
      canvas.width = Math.round(Wcss * dpr);
      canvas.height = Math.round(Hcss * dpr);
    }
    canvas.style.width = `${Wcss}px`;
    canvas.style.height = `${Hcss}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, Wcss, Hcss);

    ctx.fillStyle = record.bgHex;
    ctx.fillRect(0, 0, Wcss, Hcss);

    if (image.status === "ready" && image.canvas) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, Wcss, Hcss);
      ctx.clip();
      drawArtwork(ctx, image.canvas, record, printArea, Wcss, Hcss);
      ctx.restore();
    }

    // Dim everything the cushion will not cover, so the croppable corners are obvious.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, Wcss, Hcss);
    // traceOutline must NOT start a new path here -- the even-odd fill needs the full
    // rectangle and the outline in ONE path, so the fill lands on the region BETWEEN them.
    traceSuperellipse(ctx, exponent, Wcss, Hcss);
    ctx.fillStyle = "rgba(242,242,241,0.86)";
    ctx.fill("evenodd");
    ctx.restore();

    // The outline itself: dark halo under a white stroke, because colour alone cannot
    // carry contrast against arbitrary customer artwork.
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(20,23,26,0.5)";
    strokeOutline(ctx, exponent, Wcss, Hcss);
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    strokeOutline(ctx, exponent, Wcss, Hcss);

    if (dragging) {
      ctx.strokeStyle = "rgba(46,58,110,0.4)";
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(Wcss / 2, 0);
      ctx.lineTo(Wcss / 2, Hcss);
      ctx.moveTo(0, Hcss / 2);
      ctx.lineTo(Wcss, Hcss / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = "rgba(198,200,198,1)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, Wcss - 1, Hcss - 1);
  }, [Ap, dragging, exponent, printArea]);

  /**
   * Publishes the committed design onto the editor element.
   *
   * Assertions about "the image moved" or "the warning fired" should read the design, not
   * scrape display copy -- copy is meant to change, and tests coupled to it break on every
   * wording pass while telling you nothing about behaviour.
   */
  const publish = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const { record, derived, image } = useDesignStore.getState();
    el.dataset.design = JSON.stringify({
      ready: image.status === "ready",
      zoom: +record.zoom.toFixed(4),
      panU: +record.panU.toFixed(4),
      panV: +record.panV.toFixed(4),
      deg: Math.round(record.thetaDeg),
      flipH: record.flipH,
      dpi: Math.round(derived.dpi),
    });
  }, []);

  // Redraw on any committed change, imperatively, without re-rendering React.
  useEffect(
    () =>
      useDesignStore.subscribe(() => {
        draw();
        publish();
      }),
    [draw, publish],
  );
  useEffect(() => {
    publish();
  }, [publish]);
  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [draw]);

  useGesture(
    {
      onDrag: ({ delta: [dx, dy], first, last, event }) => {
        event.preventDefault();
        if (first) setDragging(true);
        if (last) window.setTimeout(() => setDragging(false), 450);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const Wcss = canvas.clientWidth;
        const Hcss = canvas.clientHeight;
        useDesignStore.getState().panBy(dx / Wcss, -dy / Hcss);
      },
      onWheel: ({ delta: [, dy], event }) => {
        event.preventDefault();
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const u = ((event as WheelEvent).clientX - rect.left) / rect.width;
        const v = 1 - ((event as WheelEvent).clientY - rect.top) / rect.height;
        useDesignStore.getState().zoomBy(Math.exp(-dy * 0.0015), { u, v });
      },
      onPinch: ({ offset: [d], origin: [ox, oy], memo }) => {
        const canvas = canvasRef.current;
        if (!canvas) return memo;
        const start = (memo as number | undefined) ?? useDesignStore.getState().record.zoom;
        const rect = canvas.getBoundingClientRect();
        const u = (ox - rect.left) / rect.width;
        const v = 1 - (oy - rect.top) / rect.height;
        useDesignStore.getState().setZoom(start * d, { u, v });
        return start;
      },
    },
    {
      target: canvasRef,
      eventOptions: { passive: false },
      drag: { filterTaps: true },
      pinch: { scaleBounds: { min: 0.2, max: 8 } },
    },
  );

  async function take(file: File | undefined) {
    if (!file) return;
    setImage({ status: "loading", wi: 1, hi: 1 });
    setImage(await loadImageFile(file));
  }

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const el = e.target;
    try {
      await take(el.files?.[0]);
    } finally {
      // A file input fires `change` only when the SELECTION changes, so without this,
      // re-picking the same file does nothing.
      el.value = "";
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setOver(false);
    void take(e.dataTransfer.files?.[0]);
  }

  const ready = status === "ready";

  return (
    <div
      ref={wrapRef}
      className={`relative flex h-full w-full items-center justify-center rounded-[3px] transition-colors ${
        over ? "bg-indigo-soft" : ""
      }`}
      role="group"
      aria-roledescription={T.editorAria}
      tabIndex={0}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      // Arrow keys are scoped to THIS element rather than bound on window. The previous
      // version preventDefault-ed ArrowUp/ArrowDown globally whenever focus was outside an
      // input, which silently killed keyboard page scrolling the moment the page grew
      // taller than one screen.
      onKeyDown={(e) => {
        if (!ready) return;
        const step = e.shiftKey ? 10 : 1;
        const map: Record<string, [number, number]> = {
          ArrowUp: [0, step],
          ArrowDown: [0, -step],
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
        };
        const d = map[e.key];
        if (!d) return;
        e.preventDefault();
        useDesignStore.getState().nudgeMm(d[0], d[1]);
      }}
    >
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void onPick(e)}
        className="sr-only"
      />

      <canvas
        ref={canvasRef}
        className="cursor-move touch-none rounded-lg"
        style={{ touchAction: "none", visibility: ready ? "visible" : "hidden" }}
      />

      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="ctl"
          >
            {T.uploadCta}
          </button>
          {status === "loading" ? (
            <p className="hint">{T.loading}</p>
          ) : status === "error" ? (
            <p className="max-w-[26ch] text-xs leading-relaxed text-madder">
              {T.errors[message ?? "decode"] ?? T.errors.decode}
            </p>
          ) : (
            <p className="hint">{T.uploadHint}</p>
          )}
        </div>
      )}

    </div>
  );
}
