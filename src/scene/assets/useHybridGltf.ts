import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  MODEL_SLOTS,
  type HybridModelValidation,
  type ModelSlotId,
} from './modelRegistry';

export interface LoadedHybridGltf {
  scene: THREE.Group;
  nodes: Record<string, THREE.Object3D>;
  validation: HybridModelValidation;
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

function inspectScene(
  scene: THREE.Group,
  slot: ModelSlotId,
): { nodes: Record<string, THREE.Object3D>; validation: HybridModelValidation } {
  const required = MODEL_SLOTS[slot].requiredNodes;
  const nodes: Record<string, THREE.Object3D> = {};
  let triangleCount = 0;

  scene.traverse((obj) => {
    if (obj.name && !nodes[obj.name]) {
      nodes[obj.name] = obj;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const geo = mesh.geometry;
      if (geo.index) {
        triangleCount += Math.floor(geo.index.count / 3);
      } else if (geo.attributes.position) {
        triangleCount += Math.floor(geo.attributes.position.count / 3);
      }
    }
  });

  const foundNodes = required.filter((n) => Boolean(nodes[n]));
  const missingNodes = required.filter((n) => !nodes[n]);

  return {
    nodes,
    validation: {
      foundNodes,
      missingNodes,
      triangleCount,
      valid: missingNodes.length === 0,
      error: null,
    },
  };
}

/**
 * Safely loads an optional .glb/.gltf (Blob URL or explicit path) with Meshopt support (used by
 * public/models, decoder bundled so it works offline) and optional Draco support, validates
 * required Blender Outliner node names, and disposes GPU resources on unload.
 * Never triggers network 404s when url is null.
 */
export function useHybridGltf(
  slot: ModelSlotId,
  url: string | null,
  onReport?: (slot: ModelSlotId, report: HybridModelValidation | null) => void,
  allowDraco = false,
): LoadedHybridGltf | null {
  const [loaded, setLoaded] = useState<LoadedHybridGltf | null>(null);

  useEffect(() => {
    if (!url) {
      setLoaded(null);
      onReport?.(slot, null);
      return;
    }

    let cancelled = false;
    let mountedScene: THREE.Group | null = null;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    let draco: DRACOLoader | null = null;
    if (allowDraco) {
      draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      loader.setDRACOLoader(draco);
    }

    loader.load(
      url,
      (gltf) => {
        if (cancelled) {
          disposeObject3D(gltf.scene);
          draco?.dispose();
          return;
        }
        const cloned = gltf.scene.clone(true);
        disposeObject3D(gltf.scene);
        draco?.dispose();

        const { nodes, validation } = inspectScene(cloned, slot);
        mountedScene = cloned;
        setLoaded({ scene: cloned, nodes, validation });
        onReport?.(slot, validation);
      },
      undefined,
      (err) => {
        draco?.dispose();
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Failed to parse GLB/GLTF asset.';
        setLoaded(null);
        onReport?.(slot, {
          foundNodes: [],
          missingNodes: [...MODEL_SLOTS[slot].requiredNodes],
          triangleCount: 0,
          valid: false,
          error: message,
        });
      },
    );

    return () => {
      cancelled = true;
      if (mountedScene) {
        disposeObject3D(mountedScene);
        mountedScene = null;
      }
    };
  }, [slot, url, onReport, allowDraco]);

  return loaded;
}
