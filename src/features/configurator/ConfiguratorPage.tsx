"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";

import {
  PlacementControls,
  QualityBadge,
  ShapePicker,
  Uploader,
} from "./editor2d/Controls";
import { PrintAreaEditor } from "./editor2d/PrintAreaEditor";
import { useDesignStore } from "./store/useDesignStore";
import { T } from "./strings";

/**
 * The 3D subtree is dynamically imported with ssr: false. three.js touches `window`, and
 * beyond skipping prerender this keeps the ~200 KB three/r3f/drei chunk off every other
 * route. Next 16 requires the file holding the dynamic() call to be a client component.
 */
const PreviewCanvas = dynamic(
  () => import("./preview3d/PreviewCanvas").then((m) => ({ default: m.PreviewCanvas })),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-sm text-stone-500">
        {T.preparing}
      </div>
    ),
  },
);

/** Probed ONCE and cached: the probe creates a real GL context, and repeated calls
 *  exhaust the browser's context pool and can kill the live renderer. */
let webgl2Supported: boolean | null = null;
function hasWebGL2(): boolean {
  if (webgl2Supported !== null) return webgl2Supported;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    webgl2Supported = gl !== null;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl2Supported = false;
  }
  return webgl2Supported;
}

export function ConfiguratorPage() {
  const [showGuides, setShowGuides] = useState(true);
  const hasImage = useDesignStore((s) => s.image.status === "ready");

  // The probe touches the DOM, so it cannot run on the server; and it is one-shot
  // external state, not React state. getServerSnapshot returns null so the first paint
  // shows the loading copy rather than flashing the unsupported message.
  const webgl = useSyncExternalStore(
    () => () => {},
    () => hasWebGL2(),
    () => null,
  );

  // Arrow-key nudging, scoped to the page. 1 mm, Shift = 10 mm.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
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
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="min-h-dvh bg-stone-100 text-stone-900">
      <header className="border-b border-stone-200 bg-white/70 px-5 py-3 backdrop-blur">
        <h1 className="text-lg font-semibold tracking-tight">{T.appTitle}</h1>
        <p className="text-sm text-stone-500">{T.tagline}</p>
      </header>

      <div className="mx-auto grid max-w-[1500px] gap-4 p-4 lg:grid-cols-[320px_1fr_1fr]">
        {/* controls */}
        <aside className="order-2 space-y-5 rounded-xl border border-stone-200 bg-white p-4 shadow-sm lg:order-1">
          <ShapePicker />
          <Uploader />
          <QualityBadge />
          <hr className="border-stone-200" />
          <PlacementControls />
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={showGuides}
              onChange={(e) => setShowGuides(e.target.checked)}
              className="size-4 accent-stone-700"
            />
            {T.guides}
          </label>
        </aside>

        {/* 3D preview: sticky on top on mobile, because it is the thing being sold */}
        <section className="order-1 h-[45vh] overflow-hidden rounded-xl border border-stone-200 bg-stone-50 shadow-sm lg:sticky lg:top-4 lg:order-2 lg:h-[calc(100dvh-7rem)]">
          {webgl === false ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-stone-600">
              {T.noWebgl}
            </div>
          ) : webgl === true ? (
            <PreviewCanvas />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-stone-500">
              {T.preparing}
            </div>
          )}
        </section>

        {/* 2D print-area editor */}
        <section className="order-3 flex h-[45vh] flex-col overflow-hidden rounded-xl border border-stone-200 bg-white p-4 shadow-sm lg:h-[calc(100dvh-7rem)]">
          <div className="mb-2">
            <h2 className="text-sm font-semibold text-stone-800">{T.placement}</h2>
            <p className="text-xs text-stone-500">
              {hasImage ? T.placementHint : T.emptyState}
            </p>
          </div>
          <div className="min-h-0 flex-1">
            <PrintAreaEditor showGuides={showGuides} />
          </div>
        </section>
      </div>
    </main>
  );
}
