"use client";

import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { CameraControls, Environment, Lightformer } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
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
/**
 * camera-controls action codes, read from camera-controls@3.1.2's source rather than
 * guessed. Writing these as bare numbers at the call site is what previously left the
 * wheel bound to OFFSET (8) instead of DOLLY (16) and one-finger touch bound to ZOOM (32)
 * instead of TOUCH_ROTATE (64) -- so the preview could not be zoomed and could not be
 * turned at all on a phone. Named constants make that class of mistake visible.
 */
const ACTION = {
  NONE: 0,
  ROTATE: 1,
  DOLLY: 16,
  TOUCH_ROTATE: 64,
  TOUCH_DOLLY_ROTATE: 32768,
} as const;

const HERO = { az: 32, pol: 68 };

/**
 * Publishes the settled camera state onto the stage element.
 *
 * This lives INSIDE the Canvas on purpose. react-three-fiber mounts Canvas children in its
 * own reconciler, so a ref created in the parent is still null when the parent's effects
 * run -- attaching listeners there silently does nothing. Reading `controls` from the r3f
 * store (populated by makeDefault) is the only timing-correct way to reach them.
 *
 * Written on `rest` only, so it costs nothing during a gesture.
 */
function CameraReporter({ target }: { target: React.RefObject<HTMLDivElement | null> }) {
  const controls = useThree((s) => s.controls) as CameraControlsImpl | null;

  useEffect(() => {
    const el = target.current;
    if (!controls || !el) return;

    const write = () => {
      el.dataset.cam = [
        controls.distance.toFixed(3),
        ((controls.azimuthAngle * 180) / Math.PI).toFixed(1),
        ((controls.polarAngle * 180) / Math.PI).toFixed(1),
      ].join(",");
    };

    write();
    controls.addEventListener("rest", write);
    controls.addEventListener("sleep", write);
    return () => {
      controls.removeEventListener("rest", write);
      controls.removeEventListener("sleep", write);
    };
  }, [controls, target]);

  return null;
}

/**
 * Two views, not six.
 *
 * The commercial view is the pair of printed faces -- both sides carry the artwork -- and
 * the geometry defaults to a knife edge (gussetRatio 0), so left, right and top showed an
 * edge-on sliver with almost no print on it. With minPolarAngle clamped at 0.35 the "top"
 * view was barely a top view at all. Letting the customer watch their photograph swing
 * round onto the back is worth more than four dead angles.
 */
/**
 * Dead-on, not three-quarter.
 *
 * These were derived from HERO when six presets were collapsed into two, which quietly
 * made "Lice" mean "the flattering angle" instead of "the front". Looking at a face means
 * looking straight at it: azimuth 0 puts the camera on the +Z axis, where the front shell
 * points, and polar 90 is level with it. The opening camera stays on the hero angle --
 * that is the better first impression -- but the buttons now do what they say.
 */
const FACES = [
  { key: "front" as const, az: 0, pol: 90 },
  { key: "back" as const, az: 180, pol: 90 },
];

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
  const wrap = useRef<HTMLDivElement | null>(null);
  const [face, setFace] = useState(-1);
  const skuId = useDesignStore((s) => s.skuId);
  const sku = findSku(skuId);

  // Distance that frames the cushion with a little air, from its largest dimension. A
  // fixed camera position suits exactly one SKU; a 60 cm lumbar overflows the frame that
  // flattered a 40 cm square.
  const size = Math.max(sku.widthCm, sku.heightCm) / 100;
  const distance = (size * 1.32) / (2 * Math.tan((FOV * Math.PI) / 360));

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

  const dolly = useCallback((factor: number) => {
    const c = controls.current;
    if (!c) return;
    void c.dollyTo(c.distance * factor, true);
  }, []);


  return (
    <div ref={wrap} className="relative h-full w-full">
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
        <CameraReporter target={wrap} />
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
          // Truck stays off: a product viewer where the customer can shove the cushion
          // off-screen is a support ticket, and removing it frees two-finger drag so pinch
          // is unambiguous.
          mouseButtons={{
            left: ACTION.ROTATE,
            middle: ACTION.DOLLY,
            right: ACTION.NONE,
            wheel: ACTION.DOLLY,
          }}
          touches={{
            one: ACTION.TOUCH_ROTATE,
            two: ACTION.TOUCH_DOLLY_ROTATE,
            three: ACTION.NONE,
          }}
        />
      </Canvas>

      {/* The camera is reachable only through real buttons. The canvas itself is
          role="img" and out of the tab order -- role="application" on a canvas with
          hand-rolled key handling is the pattern that fails accessibility review. */}
      {/* Zoom as visible buttons, not only a wheel gesture. On a phone there is no wheel at
          all, and a pinch is undiscoverable until someone tries it. */}
      <div className="pointer-events-auto absolute right-3 top-3 flex flex-col overflow-hidden rounded-xl border border-white/25 bg-black/20 backdrop-blur-sm">
        <button
          type="button"
          onClick={() => dolly(0.75)}
          aria-label={T.zoomIn}
          className="flex size-10 items-center justify-center text-white/85 transition-colors hover:bg-white/15 hover:text-white"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden="true">
            <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>
        <span className="h-px bg-white/20" aria-hidden="true" />
        <button
          type="button"
          onClick={() => dolly(1 / 0.75)}
          aria-label={T.zoomOut}
          className="flex size-10 items-center justify-center text-white/85 transition-colors hover:bg-white/15 hover:text-white"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden="true">
            <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>
        <span className="h-px bg-white/20" aria-hidden="true" />
        <button
          type="button"
          onClick={() => {
            setFace(-1);
            fit();
          }}
          aria-label={T.recenter}
          className="flex size-10 items-center justify-center text-white/70 transition-colors hover:bg-white/15 hover:text-white"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M8 1.5v2.2M8 12.3v2.2M1.5 8h2.2M12.3 8h2.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* Two faces as a segmented pair. Both sides are printed, so this is the control that
          demonstrates it -- which is why the caption beside it can be a fact instead of a
          claim. */}
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/25 to-transparent px-3 pb-3 pt-8">
        <div className="flex overflow-hidden rounded-lg border border-white/25 bg-black/20 backdrop-blur-sm">
          {FACES.map((f, i) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setFace(i);
                goTo(f.az, f.pol);
              }}
              aria-pressed={face === i}
              className={`min-w-[84px] px-3 py-2 text-xs font-medium transition-colors ${
                face === i
                  ? "bg-[#f4f0e8] text-[#232a42]"
                  : "text-white/85 hover:bg-white/15"
              }`}
            >
              {T.faces[f.key]}
            </button>
          ))}
        </div>
      </div>

    </div>
  );
}
