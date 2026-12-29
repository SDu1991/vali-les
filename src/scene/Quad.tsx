import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Group, type Object3D } from 'three';
import { makeTrailerLoad } from '../game/models/logModels.ts';
import { solidMaterial } from '../game/models/materials.ts';
import {
  WHEEL_POSITIONS, makeQuadBody, makeTrailer, makeWheel,
} from '../game/models/vehicleModels.ts';
import { quad, type Pose } from '../game/systems/quad.ts';
import { useGameStore } from '../store/gameStore.ts';

export function Quad() {
  const owned = useGameStore((s) => Boolean(s.save.gear.quad));
  return owned ? <QuadModel /> : null;
}

function applyPose(object: Object3D, pose: Pose): void {
  object.position.set(pose.x, pose.y, pose.z);
  object.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
}

function QuadModel() {
  const body = useRef<Group>(null!);
  const trailer = useRef<Group>(null!);
  const wheels = useRef<Group>(null!);
  const bigTrailer = useGameStore((s) => Boolean(s.save.gear.bigTrailer));
  const cargo = useGameStore((s) => s.save.trailer);

  const bodyGeometry = useMemo(makeQuadBody, []);
  const wheelGeometry = useMemo(makeWheel, []);
  const trailerGeometry = useMemo(() => makeTrailer(bigTrailer), [bigTrailer]);
  const loadGeometry = useMemo(() => makeTrailerLoad(cargo, bigTrailer), [cargo, bigTrailer]);
  // Старую геометрию груза освобождаем сами, когда появилась новая.
  useEffect(() => () => loadGeometry?.dispose(), [loadGeometry]);

  useFrame(() => {
    applyPose(body.current, quad.body);
    applyPose(trailer.current, quad.trailer);
    for (const wheel of wheels.current.children) wheel.rotation.x = quad.wheelAngle;
  });

  return (
    <group dispose={null}>
      <group ref={body}>
        <mesh geometry={bodyGeometry} material={solidMaterial} castShadow receiveShadow />
        <group ref={wheels}>
          {WHEEL_POSITIONS.map((position, i) => (
            <mesh
              key={i} position={position} geometry={wheelGeometry} material={solidMaterial}
              castShadow
            />
          ))}
        </group>
      </group>
      <group ref={trailer}>
        <mesh geometry={trailerGeometry} material={solidMaterial} castShadow receiveShadow />
        {loadGeometry && (
          <mesh geometry={loadGeometry} material={solidMaterial} castShadow receiveShadow dispose={null} />
        )}
      </group>
    </group>
  );
}
