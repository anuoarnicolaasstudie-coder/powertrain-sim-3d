export type PbrRole =
  | 'castAluminum'
  | 'cncBillet'
  | 'forgedSteel'
  | 'carburizedGear'
  | 'warmBrass'
  | 'brushedCopper'
  | 'titaniumHeader'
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
    roughness: 0.42,
  },
  cncBillet: {
    label: 'CNC Billet 6061-T6 Silver',
    color: '#dde3eb',
    metalness: 0.94,
    roughness: 0.16,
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
    roughness: 0.22,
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
    metalness: 0.93,
    roughness: 0.22,
  },
  titaniumHeader: {
    label: 'Heat-Tinted Titanium Exhaust',
    color: '#b68a62',
    metalness: 0.87,
    roughness: 0.25,
  },
  matteCarbonRubber: {
    label: 'Matte Carbon / EPDM Rubber',
    color: '#1b1e23',
    metalness: 0.08,
    roughness: 0.85,
  },
  rossoCrinkle: {
    label: 'Rosso Corsa Crinkle Coat',
    color: '#da291c',
    metalness: 0.28,
    roughness: 0.58,
  },
  rossoCaliper: {
    label: 'Rosso Corsa Gloss Brembo',
    color: '#da291c',
    metalness: 0.48,
    roughness: 0.22,
  },
  safetyOrangeHv: {
    label: '800V Safety-Orange HV Jacket',
    color: '#ff5e00',
    metalness: 0.16,
    roughness: 0.36,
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
