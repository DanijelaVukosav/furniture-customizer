"use client";

import { useSyncExternalStore } from "react";
import dynamic from "next/dynamic";

import {
  OrderBar,
  PlacementActions,
  ShapeAndSize,
  Sharpness,
  ZoomRow,
} from "./editor2d/Controls";
import { PrintAreaEditor } from "./editor2d/PrintAreaEditor";
import { ReplaceImage } from "./editor2d/Controls";
import { dinars, priceFloor } from "./catalog/skus";
import { useDesignStore } from "./store/useDesignStore";
import { T } from "./strings";

/**
 * The studio band.
 *
 * It is a BAND in a normally scrolling document, not the whole viewport. The previous
 * version locked `lg:h-dvh lg:overflow-hidden` on <main>, which meant the page physically
 * could not say anything beyond the tool -- no room for the shelf below it, and a nested
 * scroll container where the page's own scroll belonged.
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
  const hasImage = useDesignStore((s) => s.image.status === "ready");

  // The probe touches the DOM, so it cannot run on the server; and it is one-shot external
  // state, not React state.
  const webgl = useSyncExternalStore(
    () => () => {},
    () => hasWebGL2(),
    () => null,
  );

  return (
    <section id="dizajn" className="room flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <div className="mx-auto grid max-w-[1180px] gap-6 px-5 pb-28 pt-7 lg:pb-8 lg:grid-cols-[1.15fr_1fr] lg:gap-10 lg:px-6 lg:pt-10">
        {/* ---- left: the claim, then the product ---- */}
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="t-display text-[clamp(1.75rem,3.6vw,2.5rem)] leading-[1.1]">
              {T.heroLine}
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              {T.priceFrom(dinars.format(priceFloor()))}
            </p>
            <p className="hint mt-0.5">{T.delivery}</p>
          </div>

          <div className="stage aperture relative h-[42svh] overflow-hidden lg:h-[clamp(360px,52vh,560px)]">
            {webgl === false ? (
              <StageMessage>{T.noWebgl}</StageMessage>
            ) : webgl === true ? (
              <PreviewCanvas />
            ) : (
              <StageMessage>{T.preparing}</StageMessage>
            )}
          </div>

          {/* A fact the control beside it demonstrates, rather than a claim in its own band. */}
          <p className="hint">{T.bothFaces}</p>
        </div>

        {/* ---- right: the bench ---- */}
        <div className="flex flex-col gap-6 lg:pt-[4.5rem]">
          <ShapeAndSize />

          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="ctl-label">{hasImage ? T.dragHint : T.uploadCta}</span>
              <div className="flex items-baseline gap-3">
                <Sharpness />
                <ReplaceImage />
              </div>
            </div>
            {/* The editor IS the drop target: a dashed box stacked above a canvas that is
                already the right shape, aspect and position was a second rectangle doing
                the first one's job. */}
            <div className="h-[clamp(240px,34vh,340px)] w-full">
              <PrintAreaEditor />
            </div>
          </div>

          <ZoomRow />
          <PlacementActions />
        </div>
      </div>

      <div className="mt-auto" />
      <OrderBar />
    </section>
  );
}
