"use client";

import { useCallback, useEffect, useRef } from "react";
import { useGesture } from "@use-gesture/react";

import { aspect, imageAspect } from "@/lib/print-transform";

import { findSku } from "../catalog/skus";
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
function traceOutline(
  ctx: CanvasRenderingContext2D,
  n: number,
  w: number,
  h: number,
) {
  const STEPS = 240;
  for (let i = 0; i <= STEPS; i++) {
    const a = (i / STEPS) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const nx = Math.sign(c) * Math.abs(c) ** (2 / n);
    const ny = Math.sign(s) * Math.abs(s) ** (2 / n);
    const x = (nx / 2 + 0.5) * w;
    const y = (1 - (ny / 2 + 0.5)) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function strokeOutline(
  ctx: CanvasRenderingContext2D,
  n: number,
  w: number,
  h: number,
) {
  ctx.beginPath();
  traceOutline(ctx, n, w, h);
  ctx.stroke();
}

export function PrintAreaEditor({ showGuides }: { showGuides: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const printArea = useDesignStore((s) => s.printArea);
  const skuId = useDesignStore((s) => s.skuId);
  const exponent = EXPONENT[findSku(skuId).shape];
  const Ap = aspect(printArea);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const { record, derived, image } = useDesignStore.getState();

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
      const Ai = imageAspect(record);
      const h = derived.f * Hcss;
      const w = h * Ai;

      // The image centre in print space. +panV is UP, screen y is DOWN.
      const cx = (0.5 + record.panU) * Wcss;
      const cy = (0.5 - record.panV) * Hcss;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, Wcss, Hcss);
      ctx.clip();

      ctx.translate(cx, cy);
      // theta is CCW in UV space; canvas y points down, so render -theta.
      ctx.rotate((-record.thetaDeg * Math.PI) / 180);
      ctx.scale(record.flipH ? -1 : 1, record.flipV ? -1 : 1);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image.canvas, -w / 2, -h / 2, w, h);
      ctx.restore();
    }

    // Dim everything the cushion will not cover, so the croppable corners are obvious.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, Wcss, Hcss);
    // traceOutline must NOT start a new path here -- the even-odd fill needs the full
    // rectangle and the outline in ONE path, so the fill lands on the region BETWEEN them.
    traceOutline(ctx, exponent, Wcss, Hcss);
    ctx.fillStyle = "rgba(248,247,244,0.82)";
    ctx.fill("evenodd");
    ctx.restore();

    // The outline itself: dark halo under a white stroke, because colour alone cannot
    // carry contrast against arbitrary customer artwork.
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(40,36,30,0.55)";
    strokeOutline(ctx, exponent, Wcss, Hcss);
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    strokeOutline(ctx, exponent, Wcss, Hcss);

    if (showGuides) {
      ctx.strokeStyle = "rgba(90,84,74,0.45)";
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

    ctx.strokeStyle = "rgba(60,55,48,0.55)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, Wcss - 1, Hcss - 1);
  }, [Ap, showGuides, exponent]);

  // Redraw on any committed change, imperatively, without re-rendering React.
  useEffect(() => useDesignStore.subscribe(draw), [draw]);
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
      onDrag: ({ delta: [dx, dy], event }) => {
        event.preventDefault();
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

  return (
    <div
      ref={wrapRef}
      className="flex h-full w-full items-center justify-center"
      role="group"
      aria-roledescription={T.editorAria}
    >
      <canvas
        ref={canvasRef}
        className="cursor-move touch-none rounded-sm shadow-inner"
        style={{ touchAction: "none" }}
      />
    </div>
  );
}
