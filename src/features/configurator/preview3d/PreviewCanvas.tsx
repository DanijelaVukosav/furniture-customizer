"use client";

import { useCallback, useEffect, useRef, type ComponentRef } from "react";
import { CameraControls, Environment, Lightformer } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
type CameraControlsImpl = ComponentRef<typeof CameraControls>;

import { findSku } from "../catalog/skus";
import { useDesignStore } from "../store/useDesignStore";
import { T } from "../strings";
import { CushionMesh } from "./CushionMesh";

/**
 * The ONLY place <Canvas> and the renderer are configured, so a renderer or three.js
 * migration touches one file.
 */

/** Azimuth / polar per preset, in degrees. The BACK view is commercially important here:
 *  both faces are printed, so it is a view that sells the product. */
const HERO = { az: 32, pol: 68 };

const VIEWS = [
  { key: "hero", ...HERO },
  { key: "front", az: 0, pol: 90 },
  { key: "back", az: 180, pol: 90 },
  { key: "left", az: -90, pol: 90 },
  { key: "right", az: 90, pol: 90 },
  { key: "top", az: 0, pol: 12 },
] as const;

function Studio() {
  return (
    <>
      {/* A Lightformer-only environment renders into a 256^2 cube ONCE, gets PMREM'd, then
          costs nothing. Zero network bytes, which is the strongest single lever on
          time-to-first-render. Deliberately NOT <Environment preset="...">: drei resolves
          presets to a third-party dev CDN its own docs mark "not meant for production", and
          a CDN hiccup there means an unlit black cushion on the storefront. */}
      <Environment resolution={256} frames={1}>
        <color attach="background" args={["#15151a"]} />
        {/* key */}
        <Lightformer intensity={3.2} position={[2, 3, 3]} scale={[6, 6, 1]} color="#fffaf2" />
        {/* rim */}
        <Lightformer intensity={1.6} position={[-3, 1.5, -2]} scale={[5, 5, 1]} color="#dce6ff" />
        {/* broad fill */}
        <Lightformer intensity={0.9} position={[0, 2, -4]} scale={[10, 6, 1]} color="#ffffff" />
        {/* warm bounce off the floor */}
        <Lightformer intensity={0.7} position={[0, -2.5, 1]} scale={[8, 4, 1]} color="#ffe9cc" />
      </Environment>
      <ambientLight intensity={0.22} />
    </>
  );
}

const FOV = 32;

export function PreviewCanvas() {
  const controls = useRef<CameraControlsImpl | null>(null);
  const skuId = useDesignStore((s) => s.skuId);
  const sku = findSku(skuId);

  // Distance that frames the cushion with a little air, from its largest dimension. A
  // fixed camera position suits exactly one SKU; a 60 cm lumbar overflows the frame that
  // flattered a 40 cm square.
  const size = Math.max(sku.widthCm, sku.heightCm) / 100;
  const distance = (size * 1.45) / (2 * Math.tan((FOV * Math.PI) / 360));

  // The Canvas camera prop wins on first mount, so the INITIAL position has to be derived
  // from the same distance -- otherwise a 60 cm lumbar opens cropped and only reframes
  // once something triggers the dolly.
  const hero = (() => {
    const az = (HERO.az * Math.PI) / 180;
    const pol = (HERO.pol * Math.PI) / 180;
    return [
      distance * Math.sin(pol) * Math.sin(az),
      distance * Math.cos(pol),
      distance * Math.sin(pol) * Math.cos(az),
    ] as [number, number, number];
  })();

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    void c.dollyTo(distance, true);
    c.minDistance = distance * 0.55;
    c.maxDistance = distance * 2.2;
  }, [distance]);

  const goTo = useCallback((az: number, pol: number) => {
    void controls.current?.rotateTo(
      THREE.MathUtils.degToRad(az),
      THREE.MathUtils.degToRad(pol),
      true,
    );
  }, []);

  const fit = useCallback(() => {
    void controls.current?.reset(true);
  }, []);

  return (
    <div className="relative h-full w-full">
      <Canvas
        // An idle configurator renders nothing. On a phone that is the difference between
        // a warm battery and a cool one, on a page people sit on for minutes.
        frameloop="demand"
        dpr={[1, 2]}
        shadows
        camera={{ position: hero, fov: FOV }}
        gl={{
          antialias: true,
          // Transparent so the CSS stage gradient shows through. A flat scene colour
          // cannot give the soft vertical falloff that makes this read as a lit studio
          // rather than a swatch.
          alpha: true,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          // react-three-fiber silently overrides three's default with ACESFilmic, a film
          // look that desaturates and hue-shifts. In a product whose whole value
          // proposition is "see YOUR image on the cushion", a customer's bright red
          // previewing brick-ish is a product bug, not a taste call. Khronos built PBR
          // Neutral specifically to reproduce a product's colour faithfully.
          gl.toneMapping = THREE.NeutralToneMapping;
          gl.toneMappingExposure = 1;
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
        // A longer lens flatters products and reduces the perspective skew that makes
        // customers think their image is distorted.
        style={{ touchAction: "none" }}
        role="img"
        aria-label={T.canvasAria}
        tabIndex={-1}
      >
        <Studio />
        <CushionMesh />
        {/* NO ContactShadows.
            It was tried and removed after seeing it render: the cushion is modelled
            standing in the XY plane with Z as thickness, so there is no floor for it to
            sit on, and drei's shadow plane rendered as an opaque grey wall filling the
            lower half of the frame regardless of position, scale or `far`. A floating
            product on a neutral ground is the correct presentation for a face-on cushion
            anyway. Revisit only if the catalogue grows objects that genuinely rest on a
            surface (ottomans, armchairs), where the plane has something to ground. */}

        <CameraControls
          ref={controls}
          makeDefault
          minDistance={distance * 0.55}
          maxDistance={distance * 2.2}
          minPolarAngle={0.35}
          maxPolarAngle={Math.PI * 0.52}
          smoothTime={0.35}
          draggingSmoothTime={0.12}
          // Truck is disabled: a product viewer where the customer can shove the cushion
          // off-screen is a support ticket. It also frees two-finger drag so pinch is
          // unambiguous on touch.
          mouseButtons={{ left: 1, middle: 0, right: 0, wheel: 8 }}
          touches={{ one: 32, two: 512, three: 0 }}
        />
      </Canvas>

      {/* The camera is reachable only through real buttons. The canvas itself is
          role="img" and out of the tab order -- role="application" on a canvas with
          hand-rolled key handling is the pattern that fails accessibility review. */}
      {/* One scrollable row, never two: wrapping here eats a third of a 38vh phone stage. */}
      <div
        className="pointer-events-auto absolute inset-x-0 bottom-0 flex items-center justify-start gap-1 overflow-x-auto bg-gradient-to-t from-black/30 to-transparent px-3 pb-2 pt-6 sm:justify-center"
        style={{ scrollbarWidth: "none" }}
      >
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => goTo(v.az, v.pol)}
            className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            {T.views[v.key]}
          </button>
        ))}
        <span className="mx-1 h-3.5 w-px shrink-0 bg-white/25" aria-hidden="true" />
        <button
          type="button"
          onClick={fit}
          className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/65 transition-colors hover:bg-white/15 hover:text-white"
        >
          {T.views.recenter}
        </button>
      </div>
    </div>
  );
}
