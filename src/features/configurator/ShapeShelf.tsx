"use client";

import { FAMILIES, dinars, findSku } from "./catalog/skus";
import { ShapeStill } from "./editor2d/Controls";
import { getCushionGeometry } from "./geometry/buildCushionGeometry";
import { useDesignStore } from "./store/useDesignStore";
import { T } from "./strings";

/**
 * The shelf: one shape per still, each wearing the customer's own photograph.
 *
 * This is where the boldness is spent, and it is the only element on the page that answers
 * the question which actually sells a cushion -- "which shape suits MY picture" -- rather
 * than describing the product. Because each shape has different panel arc lengths,
 * cover-fit crops the same photograph differently in each one: the square keeps the whole
 * subject, the lumbar takes a horizontal slice, the round softens the corners away.
 *
 * Two things make it worth the space. It needs no photography at all -- the art is the
 * customer's upload -- and it draws through the same drawArtwork and the same
 * getCushionGeometry().printArea as the big editor, so a still can never disagree with the
 * preview it is a thumbnail of.
 *
 * It sits BELOW the studio deliberately. These stills were previously seven 56px chips
 * ABOVE the upload, which meant they were empty grey outlines at the one moment a
 * first-time visitor looked at them.
 */
export function ShapeShelf() {
  const skuId = useDesignStore((s) => s.skuId);
  const setSku = useDesignStore((s) => s.setSku);
  const hasImage = useDesignStore((s) => s.image.status === "ready");
  const current = findSku(skuId);

  return (
    <section id="oblici" className="border-t border-line bg-paper">
      <div className="mx-auto max-w-[1180px] px-5 py-14 lg:px-6 lg:py-20">
        <h2 className="t-display max-w-[18ch] text-[clamp(1.5rem,3vw,2.1rem)] leading-[1.15]">
          {T.shelfTitle}
        </h2>
        <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-muted">
          {hasImage ? T.shelfLead : T.shelfEmpty}
        </p>

        <div className="mt-9 grid gap-x-6 gap-y-10 sm:grid-cols-3">
          {FAMILIES.map((f) => {
            const sku = f.skus[0];
            const on = f.shape === current.shape;
            const area = getCushionGeometry({
              w: sku.widthCm / 100,
              h: sku.heightCm / 100,
              shape: sku.shape,
            }).printArea;

            return (
              <div key={f.shape} className="flex flex-col items-start gap-3">
                <div className="flex aspect-[4/3] w-full items-center justify-center">
                  <ShapeStill sku={sku} size={230} active={on} className="max-h-full" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold">{T.shapes[f.shape]}</h3>
                  <p className="hint tabular-nums">
                    {T.printArea} {(area.wMm / 10).toFixed(0)} × {(area.hMm / 10).toFixed(0)} cm
                  </p>
                  <p className="hint tabular-nums">
                    {T.priceFrom(dinars.format(Math.min(...f.skus.map((s) => s.priceRsd))))}
                  </p>
                </div>
                {on ? (
                  <p className="flex min-h-[44px] items-center gap-1.5 text-[13px] text-indigo">
                    <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden="true">
                      <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {T.picked}
                  </p>
                ) : (
                  <a href="#dizajn" onClick={() => setSku(sku.id)} className="ctl">
                    {T.pickThis}
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
