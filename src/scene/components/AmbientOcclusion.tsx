import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** `localStorage` override: "on" / "off" pins the effect, anything else lets the frame rate decide. */
const PREFERENCE_KEY = 'powertrain-sim-ambient-occlusion';
const MIN_FPS = 34;

function readPreference(): 'on' | 'off' | 'auto' {
  try {
    const value = window.localStorage.getItem(PREFERENCE_KEY);
    return value === 'on' || value === 'off' ? value : 'auto';
  } catch {
    return 'auto';
  }
}

/** Ground-truth AO that ignores ghosts, glows, grid and contact shadows and runs at CSS resolution. */
class SolidGtaoPass extends GTAOPass {
  private readonly masked = new Map<THREE.Object3D, number>();

  constructor(scene: THREE.Scene, camera: THREE.Camera, private readonly pixelRatio: number) {
    super(scene, camera);
  }

  override setSize(width: number, height: number): void {
    super.setSize(Math.round(width / this.pixelRatio), Math.round(height / this.pixelRatio));
  }

  override overrideVisibility(): void {
    this.scene.traverse((obj) => {
      const { material } = obj as THREE.Mesh;
      if (!material) return;
      const see = Array.isArray(material) ? material.every((m) => m.transparent) : material.transparent;
      if (!see && (obj as THREE.Mesh).isMesh) return;
      // Clearing the layers hides one mesh without hiding the parts parented to it
      this.masked.set(obj, obj.layers.mask);
      obj.layers.mask = 0;
    });
  }

  override restoreVisibility(): void {
    this.masked.forEach((mask, obj) => {
      obj.layers.mask = mask;
    });
    this.masked.clear();
  }
}

function OcclusionComposer() {
  const { gl, scene, camera, size } = useThree();
  const pixelRatio = gl.getPixelRatio();

  const composer = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const next = new EffectComposer(gl, target);
    const occlusion = new SolidGtaoPass(scene, camera, pixelRatio);
    // Radius in scene metres: deep enough for cooling ribs, gear gaps and the open crankcase
    occlusion.updateGtaoMaterial({ radius: 0.16, distanceExponent: 1.4, thickness: 0.35, scale: 1.15, samples: 12 });
    occlusion.updatePdMaterial({ radius: 6, samples: 12 });
    occlusion.blendIntensity = 0.92;
    next.addPass(new RenderPass(scene, camera));
    next.addPass(occlusion);
    next.addPass(new OutputPass());
    return next;
  }, [gl, scene, camera, pixelRatio]);

  useEffect(() => {
    composer.setPixelRatio(pixelRatio);
    composer.setSize(size.width, size.height);
  }, [composer, pixelRatio, size.width, size.height]);

  useEffect(
    () => () => {
      composer.passes.forEach((pass) => pass.dispose());
      composer.dispose();
    },
    [composer],
  );

  // A positive priority hands the render loop over to the composer
  useFrame((_, delta) => composer.render(delta), 1);
  return null;
}

/** Contact shading in crevices and opened housings; switches itself off when the GPU cannot keep up. */
export function AmbientOcclusion() {
  const [preference] = useState(readPreference);
  const [fastEnough, setFastEnough] = useState(true);
  if (preference === 'on') return <OcclusionComposer />;
  if (preference === 'off' || !fastEnough) return null;
  return (
    <>
      <PerformanceMonitor bounds={() => [MIN_FPS, 240]} onDecline={() => setFastEnough(false)} />
      <OcclusionComposer />
    </>
  );
}
