import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import * as THREE from 'three';
import type { PowertrainMode } from '../../types/powertrain';
import { getPresetGoal, type CameraView } from '../camera/cameraPresets';
import {
  flyStep, focusPose, MAX_RANGE_M, MIN_PIVOT_M, pivotAtDepth, wheelPixels, zoomPose, type CameraPose,
} from '../camera/freeCamera';
import { useFlyKeys } from '../camera/useFlyKeys';
import { INSPECTABLE_ROOT, pickPartHit } from '../inspector/pickPart';

/** A pause this long, or a moved pointer, starts a new wheel gesture with a new zoom anchor. */
const WHEEL_GESTURE_MS = 250;
const WHEEL_GESTURE_PX = 4;
/** Radians kept clear of straight up and down, where the compass heading would be lost and the view could spin. */
const POLE_MARGIN = 0.02;

interface CameraRigProps {
  view: CameraView;
  exploded: boolean;
  mode: PowertrainMode;
  /** Called when the user takes the camera away from the preset view. */
  onFree: () => void;
}

/** Pose the camera is heading for; with `settled` false, where it is right now. */
function readPose(controls: CameraControls, settled: boolean): CameraPose {
  return {
    position: controls.getPosition(new THREE.Vector3(), settled),
    target: controls.getTarget(new THREE.Vector3(), settled),
  };
}

function applyPose(controls: CameraControls, { position: p, target: t }: CameraPose, smooth: boolean): void {
  void controls.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, smooth);
}

/** Orbit, pan, zoom-to-pointer, double-click focus and keyboard flight, with glides to the preset views. */
export function CameraRig({ view, exploded, mode, onFree }: CameraRigProps) {
  const controlsRef = useRef<CameraControls>(null);
  const placedRef = useRef(false);
  const onFreeRef = useRef(onFree);
  onFreeRef.current = onFree;
  const flyKeys = useFlyKeys();
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const { camera, gl, scene } = useThree();

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls || !view.id) return;
    applyPose(controls, getPresetGoal(view.id, exploded, mode), placedRef.current);
    placedRef.current = true;
  }, [view, exploded, mode]);

  useEffect(() => {
    const controls = controlsRef.current;
    const canvas = gl.domElement;
    if (!controls) return;
    const { left: orbit, right: pan } = controls.mouseButtons;
    controls.mouseButtons.middle = pan;
    let gesture = { time: -Infinity, x: 0, y: 0, anchor: new THREE.Vector3() };

    const aim = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      );
      raycaster.setFromCamera(ndc, camera);
      const root = scene.getObjectByName(INSPECTABLE_ROOT);
      return root ? (pickPartHit(raycaster.intersectObject(root, true))?.point ?? null) : null;
    };

    // Runs before the controls see the event: the drag then turns or slides around the grabbed depth
    const handlePointerDown = (e: PointerEvent) => {
      controls.mouseButtons.left = e.shiftKey || e.ctrlKey || e.metaKey ? pan : orbit;
      const point = aim(e);
      if (point) applyPose(controls, pivotAtDepth(readPose(controls, false), point), false);
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const moved = Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > WHEEL_GESTURE_PX;
      if (moved || e.timeStamp - gesture.time > WHEEL_GESTURE_MS) {
        const pose = readPose(controls, false);
        const depth = Math.max(0.5, pose.position.distanceTo(pose.target));
        const anchor = aim(e) ?? raycaster.ray.at(depth, new THREE.Vector3());
        gesture = { time: e.timeStamp, x: e.clientX, y: e.clientY, anchor };
      }
      const next = zoomPose(readPose(controls, true), gesture.anchor, wheelPixels(e));
      gesture.time = e.timeStamp;
      gesture.anchor = next.anchor;
      applyPose(controls, next, true);
      onFreeRef.current();
    };

    const handleDoubleClick = (e: MouseEvent) => {
      const point = aim(e);
      if (!point) return;
      applyPose(controls, focusPose(readPose(controls, false), point), true);
      onFreeRef.current();
    };

    const handleControl = () => onFreeRef.current();

    canvas.addEventListener('pointerdown', handlePointerDown, { capture: true });
    canvas.addEventListener('wheel', handleWheel, { capture: true, passive: false });
    canvas.addEventListener('dblclick', handleDoubleClick);
    controls.addEventListener('control', handleControl);
    return () => {
      canvas.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      canvas.removeEventListener('wheel', handleWheel, { capture: true });
      canvas.removeEventListener('dblclick', handleDoubleClick);
      controls.removeEventListener('control', handleControl);
    };
  }, [camera, gl, raycaster, scene]);

  // Ahead of the controls' own update (priority -1), so held keys act in the same frame
  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || flyKeys.current.held.size === 0) return;
    const pose = readPose(controls, true);
    const step = flyStep(pose, flyKeys.current.held, flyKeys.current.fast, delta);
    if (!step) return;
    applyPose(controls, { position: pose.position.add(step), target: pose.target.add(step) }, true);
    onFreeRef.current();
  }, -2);

  return (
    <CameraControls
      ref={controlsRef}
      makeDefault
      smoothTime={0.18}
      draggingSmoothTime={0.06}
      minDistance={MIN_PIVOT_M}
      maxDistance={MAX_RANGE_M}
      minPolarAngle={POLE_MARGIN}
      maxPolarAngle={Math.PI - POLE_MARGIN}
      dollyToCursor
    />
  );
}
