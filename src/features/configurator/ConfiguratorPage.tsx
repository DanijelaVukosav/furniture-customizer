"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";

import {
  OrderSummary,
  PlacementControls,
  QualityBadge,
  Section,
  ShapePicker,
  Uploader,
} from "./editor2d/Controls";
import { PrintAreaEditor } from "./editor2d/PrintAreaEditor";
import { useDesignStore } from "./store/useDesignStore";
import { T } from "./strings";

/**
 * The 3D subtree is dynamically imported with ssr: false. three.js touches `window`, and
 * beyond skipping prerender this keeps the three/r3f/drei chunk off every other route.
 * Next 16 requires the file holding the dynamic() call to be a client component.
 */
const PreviewCanvas = dynamic(
  () => import("./preview3d/PreviewCanvas").then((m) => ({ default: m.PreviewCanvas })),
  {
    ssr: false,
    loading: () => <StageMessage>{T.preparing}</StageMessage>,
  },
);

function StageMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center px-8 text-center text-sm text-white/85">
      {children}
    </div>
  );
}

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
  const [showGuides, setShowGuides] = useState(false);
  const hasImage = useDesignStore((s) => s.image.status === "ready");

  // The probe touches the DOM, so it cannot run on the server; and it is one-shot external
  // state, not React state. getServerSnapshot returns null so the first paint shows the
  // loading copy rather than flashing the unsupported message.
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

  const stage = (
    <div className="stage relative h-full w-full">
      {webgl === false ? (
        <StageMessage>{T.noWebgl}</StageMessage>
      ) : webgl === true ? (
        <PreviewCanvas />
      ) : (
        <StageMessage>{T.preparing}</StageMessage>
      )}
    </div>
  );

  return (
    // Two zones, not three columns: the product holds the left, the bench holds the right.
    // You look left and work right, which is the order the task actually happens in.
    <main className="min-h-dvh lg:grid lg:h-dvh lg:grid-cols-[1fr_minmax(380px,34vw)] lg:overflow-hidden">
      {/* On mobile the stage is sticky at the top -- it is the thing being bought, so it
          stays in view while the controls scroll beneath it. */}
      <div className="sticky top-0 z-10 h-[44svh] shadow-[0_1px_0_rgba(0,0,0,0.08)] lg:static lg:h-full lg:shadow-none">
        {stage}
      </div>

      <div className="flex min-h-0 flex-col border-line bg-paper lg:border-l">
        <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line px-5 py-3.5 lg:px-6 lg:py-4">
          <h1 className="text-[17px] font-semibold tracking-[-0.015em]">{T.appTitle}</h1>
          <p className="text-xs text-muted">{T.tagline}</p>
        </header>

        <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-5 pb-40 pt-6 lg:px-6 lg:pb-4">
          <ShapePicker />

          <Uploader />

          <Section title={T.placement} hint={hasImage ? T.placementHint : T.emptyEditor}>
            <div className="relative">
              <div className="h-[300px] w-full lg:h-[340px]">
                <PrintAreaEditor showGuides={showGuides} />
              </div>
              {hasImage && (
                <p className="hint mt-2 flex items-center justify-between gap-3">
                  <span>{T.outsideCut}</span>
                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={showGuides}
                      onChange={(e) => setShowGuides(e.target.checked)}
                      className="size-3.5 accent-indigo"
                    />
                    {T.guides}
                  </label>
                </p>
              )}
            </div>
          </Section>

          <QualityBadge />

          <div className="border-t border-line pt-6">
            <PlacementControls />
          </div>

          <OrderSummary />
        </div>
      </div>
    </main>
  );
}
