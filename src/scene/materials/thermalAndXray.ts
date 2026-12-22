import * as THREE from 'three';

const COOL_HEADER_COLOR = new THREE.Color('#b68a62');
const WARM_HEADER_COLOR = new THREE.Color('#9a7ea6');
const HOT_HEADER_COLOR = new THREE.Color('#e07846');
const HEADER_EMISSIVE = new THREE.Color('#ea580c');

const TURBO_EMISSIVE = new THREE.Color('#dc4a1c');
const ROTOR_BASE_COOL = new THREE.Color('#c2c8d2');
const ROTOR_CHERRY_HOT = new THREE.Color('#9e2b20');
const ROTOR_CHERRY_EMISSIVE = new THREE.Color('#ff2208');
const ROTOR_ORANGE_EMISSIVE = new THREE.Color('#ff5e14');

/**
 * Updates exhaust header titanium heat tint and subtle thermal glow from core temp (C).
 */
export function applyExhaustHeatTint(
  mat: THREE.MeshStandardMaterial,
  tempC: number,
  loadRatio: number,
): void {
  const heatNorm = THREE.MathUtils.clamp((tempC - 90) / 220 + loadRatio * 0.45, 0, 1);
  if (heatNorm < 0.5) {
    mat.color.copy(COOL_HEADER_COLOR).lerp(WARM_HEADER_COLOR, heatNorm * 2);
  } else {
    mat.color.copy(WARM_HEADER_COLOR).lerp(HOT_HEADER_COLOR, (heatNorm - 0.5) * 2);
  }
  mat.emissive.copy(HEADER_EMISSIVE);
  mat.emissiveIntensity = Math.max(0, (heatNorm - 0.42) * 1.15);
}

/**
 * Drives the dull-red glow of a manifold or header from core temperature and load; the temper colours are
 * part of the surface shader, so the base colour stays untouched.
 */
export function applyExhaustGlow(mat: THREE.MeshStandardMaterial, tempC: number, loadRatio: number): void {
  if (mat.userData.__wasHighlighted) return;
  const heatNorm = THREE.MathUtils.clamp((tempC - 90) / 220 + loadRatio * 0.45, 0, 1);
  mat.emissive.copy(HEADER_EMISSIVE);
  mat.emissiveIntensity = Math.max(0, (heatNorm - 0.55) * 0.6);
}

/**
 * Applies subtle turbine-side heat glow on TurboHousing driven by boost pressure & turbo RPM.
 */
export function applyTurboHeatGlow(
  mat: THREE.MeshStandardMaterial,
  turboRpm: number,
  boostPa: number,
  coreTempC: number,
): void {
  const rpmNorm = THREE.MathUtils.clamp(turboRpm / 160000, 0, 1);
  const boostNorm = THREE.MathUtils.clamp(boostPa / 140000, 0, 1);
  const tempNorm = THREE.MathUtils.clamp((coreTempC - 95) / 140, 0, 1);
  const heat = THREE.MathUtils.clamp(rpmNorm * 0.5 + boostNorm * 0.35 + tempNorm * 0.25, 0, 1);
  mat.emissive.copy(TURBO_EMISSIVE);
  mat.emissiveIntensity = Math.max(0, (heat - 0.22) * 1.65);
}

/**
 * Drives cherry-red glowing cross-drilled brake rotors when discTempC > 250 C.
 */
export function applyBrakeRotorGlow(
  mat: THREE.MeshStandardMaterial,
  discTempC: number,
): void {
  if (mat.userData.__wasHighlighted) return;
  const glowNorm = THREE.MathUtils.clamp((discTempC - 250) / 550, 0, 1);
  mat.color.copy(ROTOR_BASE_COOL).lerp(ROTOR_CHERRY_HOT, glowNorm * 0.72);
  if (glowNorm <= 0.005) {
    mat.emissive.setHex(0x000000);
    mat.emissiveIntensity = 0;
  } else {
    mat.emissive.copy(ROTOR_CHERRY_EMISSIVE).lerp(ROTOR_ORANGE_EMISSIVE, Math.max(0, glowNorm - 0.5) * 1.2);
    mat.emissiveIntensity = glowNorm * glowNorm * 3.4 + glowNorm * 0.65;
  }
}

interface XrayUniforms {
  uChassisXray: { value: number };
}

/**
 * Patches MeshStandardMaterial once to support Ferrari Daytona SP3-inspired
 * Fresnel ghost carbon X-RAY mode via a runtime uniform without shader recompiles.
 */
export function installChassisXrayShader(mat: THREE.MeshStandardMaterial): void {
  if (mat.userData.__xrayInstalled) return;
  const uniforms: XrayUniforms = { uChassisXray: { value: 0 } };
  mat.userData.__xrayUniforms = uniforms;
  mat.userData.__xrayInstalled = true;
  mat.customProgramCacheKey = () => 'chassis-fresnel-xray-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uChassisXray = uniforms.uChassisXray;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uChassisXray;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uChassisXray > 0.5) {
          float ndotv = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 2.2);
          totalEmissiveRadiance += vec3(0.56, 0.80, 0.98) * fresnel * 1.45;
          diffuseColor.a *= mix(0.06, 0.66, fresnel);
        }`,
      );
  };
}

export function setChassisXrayState(
  mat: THREE.MeshStandardMaterial,
  xray: boolean,
  isShell: boolean,
): void {
  const uniforms = mat.userData.__xrayUniforms as XrayUniforms | undefined;
  if (uniforms) {
    uniforms.uChassisXray.value = xray ? 1 : 0;
  }
  mat.transparent = xray;
  mat.depthWrite = !xray;
  mat.opacity = xray ? (isShell ? 0.92 : 0.72) : 1;
  mat.side = xray && isShell ? THREE.DoubleSide : THREE.FrontSide;
  mat.needsUpdate = true;
}

interface FrontRotorUniforms {
  uFrontRotorGlow: { value: number };
  uFrontSideSign: { value: number };
}

/**
 * Masks the inboard front brake rotor ring (r in [0.140..0.232]m, z_out in [-0.100..-0.068]m)
 * inside FrontWheel_L / FrontWheel_R so only the brake rotor glows cherry-red under braking.
 */
export function installFrontRotorGlowShader(
  mat: THREE.MeshStandardMaterial,
  sideSign: number,
): void {
  if (mat.userData.__frontRotorInstalled) return;
  const uniforms: FrontRotorUniforms = {
    uFrontRotorGlow: { value: 0 },
    uFrontSideSign: { value: sideSign },
  };
  mat.userData.__frontRotorUniforms = uniforms;
  mat.userData.__frontRotorInstalled = true;
  mat.customProgramCacheKey = () => 'front-rotor-glow-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFrontRotorGlow = uniforms.uFrontRotorGlow;
    shader.uniforms.uFrontSideSign = uniforms.uFrontSideSign;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFrontWheelPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFrontWheelPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uFrontRotorGlow;\nuniform float uFrontSideSign;\nvarying vec3 vFrontWheelPos;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uFrontRotorGlow > 0.005) {
          float rW = length(vFrontWheelPos.xy);
          float zOut = vFrontWheelPos.z * uFrontSideSign;
          float rMask = smoothstep(0.136, 0.144, rW) * (1.0 - smoothstep(0.226, 0.234, rW));
          float zMask = smoothstep(-0.104, -0.095, zOut) * (1.0 - smoothstep(-0.072, -0.063, zOut));
          float rotorMask = rMask * zMask;
          if (rotorMask > 0.01) {
            float g = uFrontRotorGlow;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.17, 0.12), rotorMask * g * 0.72);
            vec3 hotCol = mix(vec3(1.0, 0.13, 0.03), vec3(1.0, 0.37, 0.08), max(0.0, g - 0.5) * 1.2);
            totalEmissiveRadiance += hotCol * rotorMask * (g * g * 3.4 + g * 0.65);
          }
        }`,
      );
  };
}

export function updateFrontRotorGlowUniform(
  mat: THREE.MeshStandardMaterial,
  discTempC: number,
): void {
  const uniforms = mat.userData.__frontRotorUniforms as FrontRotorUniforms | undefined;
  if (uniforms) {
    uniforms.uFrontRotorGlow.value = THREE.MathUtils.clamp((discTempC - 250) / 550, 0, 1);
  }
}
