// @ts-expect-error the app has no Node typings; tests run in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Mesh } from 'three';
import { MODEL_SLOT_LIST } from '../modelRegistry';

const MAX_TOTAL_BYTES = 11_000_000;
const files = MODEL_SLOT_LIST.map((slot) => ({
  slot,
  bytes: readFileSync(`public/${slot.defaultPath}`) as Uint8Array,
}));

describe('shipped GLB models', () => {
  it('stay within the download budget (run "npm run models:compress" after a CAD export)', () => {
    const total = files.reduce((sum, { bytes }) => sum + bytes.byteLength, 0);
    expect(total).toBeLessThan(MAX_TOTAL_BYTES);
  });

  it.each(files)('$slot.id decodes with every required named part', async ({ slot, bytes }) => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const { scene } = await loader.parseAsync(new Uint8Array(bytes).buffer, '');
    for (const name of slot.requiredNodes) {
      const mesh = scene.getObjectByName(name) as Mesh | undefined;
      expect(mesh?.isMesh, name).toBe(true);
      expect(mesh?.geometry.index?.count, name).toBeGreaterThan(0);
    }
  });
});
