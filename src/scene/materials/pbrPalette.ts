import * as THREE from 'three';

export type PbrRole =
  | 'castAluminum'
  | 'cncBillet'
  | 'mirrorSteel'
  | 'forgedSteel'
  | 'carburizedGear'
  | 'warmBrass'
  | 'brushedCopper'
  | 'titaniumHeader'
  | 'turbineInconel'
  | 'twillCarbon'
  | 'matteCarbonRubber'
  | 'rossoCrinkle'
  | 'rossoCaliper'
  | 'safetyOrangeHv'
  | 'siliconSteel'
  | 'pcbGreen'
  | 'brightMagnet';

export interface PbrSpec {
  readonly label: string;
  readonly color: string;
  readonly metalness: number;
  readonly roughness: number;
}

export const STUDIO_PBR: Record<PbrRole, PbrSpec> = {
  castAluminum: {
    label: 'Bead-Blasted Cast Aluminum',
    color: '#96a0ac',
    metalness: 0.78,
    roughness: 0.45,
  },
  cncBillet: {
    label: 'CNC Billet 6061-T6 Silver',
    color: '#dde3eb',
    metalness: 0.94,
    roughness: 0.16,
  },
  mirrorSteel: {
    label: 'Mirror-Turned Steel (Cam Lobes / Shafts)',
    color: '#eef2f7',
    metalness: 0.96,
    roughness: 0.1,
  },
  forgedSteel: {
    label: 'Forged 4340 Gunmetal Steel',
    color: '#5a6370',
    metalness: 0.88,
    roughness: 0.25,
  },
  carburizedGear: {
    label: 'Carburized 8620 Gear Steel',
    color: '#3c434f',
    metalness: 0.9,
    roughness: 0.21,
  },
  warmBrass: {
    label: 'Warm Synchronizer Brass',
    color: '#d4a048',
    metalness: 0.91,
    roughness: 0.21,
  },
  brushedCopper: {
    label: 'Brushed Electrolytic Copper',
    color: '#c96d32',
    metalness: 0.94,
    roughness: 0.2,
  },
  titaniumHeader: {
    label: 'Heat-Tinted Titanium Exhaust',
    color: '#b68a62',
    metalness: 0.88,
    roughness: 0.24,
  },
  turbineInconel: {
    label: 'Cast Inconel Turbine / Housing',
    color: '#4e4844',
    metalness: 0.84,
    roughness: 0.38,
  },
  twillCarbon: {
    label: '2x2 Twill Carbon Fiber Monocoque',
    color: '#464d59',
    metalness: 0.22,
    roughness: 0.4,
  },
  matteCarbonRubber: {
    label: 'Matte EPDM Track Compound',
    color: '#1b1e23',
    metalness: 0.06,
    roughness: 0.86,
  },
  rossoCrinkle: {
    label: 'Rosso Corsa Crinkle Coat',
    color: '#da291c',
    metalness: 0.26,
    roughness: 0.62,
  },
  rossoCaliper: {
    label: 'Rosso Corsa Gloss Brembo',
    color: '#da291c',
    metalness: 0.48,
    roughness: 0.18,
  },
  safetyOrangeHv: {
    label: '800V Safety-Orange HV Seal & Harness',
    color: '#ff5e00',
    metalness: 0.14,
    roughness: 0.34,
  },
  siliconSteel: {
    label: 'M19 Silicon-Steel Laminations',
    color: '#2c323b',
    metalness: 0.84,
    roughness: 0.34,
  },
  pcbGreen: {
    label: 'FR-4 Solder-Mask Green PCB',
    color: '#0e5a35',
    metalness: 0.18,
    roughness: 0.4,
  },
  brightMagnet: {
    label: 'Nickel-Plated NdFeB Magnets',
    color: '#edf2f8',
    metalness: 0.95,
    roughness: 0.14,
  },
};

export function createStudioMaterialProps(role: PbrRole) {
  const spec = STUDIO_PBR[role];
  return {
    color: spec.color,
    metalness: spec.metalness,
    roughness: spec.roughness,
  };
}

let cachedTwillTexture: THREE.CanvasTexture | null = null;

/**
 * Generates an offline procedural 2x2 twill carbon weave CanvasTexture (zero external fetches).
 */
export function getCarbonTwillTexture(): THREE.CanvasTexture | null {
  if (cachedTwillTexture) return cachedTwillTexture;
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#c8cfd9';
  ctx.fillRect(0, 0, size, size);
  const step = 8;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const diag = ((x / step + y / step) % 4 + 4) % 4;
      ctx.fillStyle = diag < 2 ? '#ffffff' : '#96a0b0';
      ctx.fillRect(x, y, step - 1, step - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedTwillTexture = tex;
  return tex;
}
