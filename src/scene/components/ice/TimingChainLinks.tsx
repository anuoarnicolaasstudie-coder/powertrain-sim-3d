import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { chainPoint, type ChainSegment } from '../../../physics/valvetrain';
import type { NodeMap } from './iceKinematics';

export interface TimingChainSpec {
  links: number;
  pitchM: number;
  crankTeeth: number;
  planeX_M: number;
  segments: readonly ChainSegment[];
}

interface TimingChainLinksProps {
  nodes: NodeMap;
  spec: TimingChainSpec;
  crankAngleRef: React.MutableRefObject<number>;
}

const TEMPLATES = ['ChainLinkInner', 'ChainLinkOuter'] as const;

/** Every link of the bush chain, instanced from the two CAD link templates and driven by the crank sprocket. */
export function TimingChainLinks({ nodes, spec, crankAngleRef }: TimingChainLinksProps) {
  const lastAngle = useRef(Number.NaN);
  const segments = spec.segments as ChainSegment[];
  const loopM = useMemo(() => segments.reduce((sum, seg) => sum + seg.length, 0), [segments]);

  const batches = useMemo(
    () =>
      TEMPLATES.map((name) => {
        const meshes: THREE.InstancedMesh[] = [];
        nodes[name]?.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, spec.links / 2);
          inst.name = 'TimingChain';
          inst.frustumCulled = false;
          inst.castShadow = true;
          meshes.push(inst);
        });
        return meshes;
      }),
    [nodes, spec.links],
  );

  useEffect(() => {
    TEMPLATES.forEach((name) => {
      if (nodes[name]) nodes[name].visible = false;
    });
    lastAngle.current = Number.NaN;
    return () => batches.flat().forEach((inst) => inst.dispose());
  }, [nodes, batches]);

  const scratch = useMemo(
    () => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1), x: new THREE.Vector3(1, 0, 0) }),
    [],
  );

  useFrame(() => {
    const theta = crankAngleRef.current;
    if (theta === lastAngle.current) return;
    lastAngle.current = theta;
    const travel = (theta * spec.crankTeeth * spec.pitchM) / (2 * Math.PI);
    const { m, p, q, s, x } = scratch;
    for (let k = 0; k < spec.links; k += 1) {
      const a = chainPoint(segments, loopM, k * spec.pitchM - travel);
      const b = chainPoint(segments, loopM, (k + 1) * spec.pitchM - travel);
      p.set(spec.planeX_M, (a.y + b.y) / 2, (a.z + b.z) / 2);
      q.setFromAxisAngle(x, Math.atan2(b.z - a.z, b.y - a.y));
      m.compose(p, q, s);
      batches[k % 2].forEach((inst) => inst.setMatrixAt(k >> 1, m));
    }
    batches.flat().forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
    });
  });

  return (
    <group>
      {batches.flat().map((inst) => (
        <primitive key={inst.uuid} object={inst} />
      ))}
    </group>
  );
}
