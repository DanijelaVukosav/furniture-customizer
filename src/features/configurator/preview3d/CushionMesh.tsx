"use client";

import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

import { findSku, modelFor } from "../catalog/skus";
import { buildProduct } from "../geometry/productModel";
import { useDesignStore } from "../store/useDesignStore";
import {
  createPlainFabricMaterial,
  createPrintedFabricMaterial,
  createWeaveNormalMap,
} from "./fabric";

/** Module-scope scratch: allocating a Matrix3 per pointermove would churn the GC. */
const _m = new THREE.Matrix3();

export function CushionMesh() {
  const skuId = useDesignStore((s) => s.skuId);
  const image = useDesignStore((s) => s.image);
  const textureEpoch = useDesignStore((s) => s.textureEpoch);

  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);

  const sku = findSku(skuId);

  // One cushion is one part; an armchair is five. Nothing below cares which.
  const { parts, centreY } = useMemo(() => {
    const model = modelFor(sku);
    return { parts: buildProduct(model), centreY: model.centreY };
  }, [sku]);

  const weave = useMemo(() => createWeaveNormalMap(), []);
  const materials = useMemo(
    () => [createPrintedFabricMaterial(weave), createPlainFabricMaterial(weave)],
    [weave],
  );

  // ---- the artwork texture ----
  const textureRef = useRef<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    const printed = materials[0];
    const canvas = image.status === "ready" ? image.canvas : undefined;

    // Dispose BEFORE reassigning. "Replace image" is the repeat offender for GPU leaks.
    textureRef.current?.dispose();
    textureRef.current = null;

    if (!canvas) {
      printed.map = null;
      printed.color = new THREE.Color("#e9e2d6");
      printed.needsUpdate = true;
      invalidate();
      return;
    }

    const tex = new THREE.CanvasTexture(canvas);
    // Must be set explicitly: three's Texture default is NoColorSpace, and without this
    // the customer's image renders washed out.
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.channel = 0; // channel 0 = PRINT space
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy() || 1);
    // REQUIRED, not an optimisation: three's refreshTransformUniform recomputes `matrix`
    // from offset/repeat/rotation/center on every render while this is true, silently
    // discarding whatever we write.
    tex.matrixAutoUpdate = false;
    tex.needsUpdate = true;

    const { m } = useDesignStore.getState().derived;
    tex.matrix.set(m[0], m[1], m[2], m[3], m[4], m[5], 0, 0, 1);

    printed.map = tex;
    printed.color = new THREE.Color(0xffffff);
    printed.needsUpdate = true;
    textureRef.current = tex;
    invalidate();

    return () => {
      tex.dispose();
    };
  }, [image, textureEpoch, materials, gl, invalidate]);

  // ---- imperative transform sync ----
  // Subscribing imperatively means a drag updates the GPU uniform with ZERO React
  // re-renders of the 3D subtree. invalidate() is mandatory: with frameloop="demand",
  // mutating texture.matrix is invisible to React, so without it the canvas freezes
  // mid-drag and the app looks broken.
  useEffect(
    () =>
      useDesignStore.subscribe((state, prev) => {
        if (state.derived === prev.derived) return;
        const tex = textureRef.current;
        if (!tex) return;
        const m = state.derived.m;
        _m.set(m[0], m[1], m[2], m[3], m[4], m[5], 0, 0, 1);
        tex.matrix.copy(_m);
        invalidate();
      }),
    [invalidate],
  );

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
      weave.dispose();
    };
  }, [materials, weave]);

  useEffect(() => {
    invalidate();
  }, [parts, invalidate]);

  return (
    // Lifted so the product sits centred in frame rather than hanging from the origin.
    <group position={[0, -centreY, 0]}>
      {parts.map((part) => (
        <mesh
          key={part.id}
          geometry={part.built.geometry}
          // Printable parts take the artwork material; the rest take plain fabric. Every
          // printable part cover-fits the SAME artwork to its OWN panel dimensions, which
          // is what an upholsterer does with one bolt of printed cloth.
          material={part.printable ? materials[0] : materials[1]}
          position={part.position}
          rotation={part.rotation}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}
