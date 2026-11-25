"use client";

import { useCallback, useEffect, useRef } from "react";
import { useGesture } from "@use-gesture/react";

import { aspect, imageAspect } from "@/lib/print-transform";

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
export function PrintAreaEditor({ showGuides }: { showGuides: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const printArea = useDesignStore((s) => s.printArea);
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

    if (showGuides) {
      // A 2 px white stroke with a 1 px dark halo: colour alone cannot meet contrast
      // requirements against arbitrary customer artwork.
      const inset = Math.min(Wcss, Hcss) * 0.06;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(inset, inset, Wcss - inset * 2, Hcss - inset * 2);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.strokeRect(inset, inset, Wcss - inset * 2, Hcss - inset * 2);
      ctx.setLineDash([]);

      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Wcss / 2, 0);
      ctx.lineTo(Wcss / 2, Hcss);
      ctx.moveTo(0, Hcss / 2);
      ctx.lineTo(Wcss, Hcss / 2);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(60,55,48,0.55)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, Wcss - 1, Hcss - 1);
  }, [Ap, showGuides]);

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
