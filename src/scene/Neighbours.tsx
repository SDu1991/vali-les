import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Mesh } from 'three';
import { NEIGHBOURS, SHIPYARD, type Neighbour } from '../data/neighbours.ts';
import { clock } from '../game/core/clock.ts';
import { approach } from '../game/core/math.ts';
import { outdoorMaterial, solidMaterial } from '../game/models/materials.ts';
import { ARK_STAGES, makeArk, makeNeighbour } from '../game/models/neighbourModels.ts';
import { player } from '../game/systems/player.ts';
import { groundHeight } from '../game/world/terrain.ts';
import { arkStage } from '../game/systems/neighbours.ts';
import { useGameStore } from '../store/gameStore.ts';
import { daylight } from '../game/systems/daylight.ts';
import { requestShadows } from './shadowPass.ts';

/** Соседи и стройка деда Савелия. */
export function Neighbours() {
  return (
    <>
      {NEIGHBOURS.map((neighbour) => <Person key={neighbour.id} neighbour={neighbour} />)}
      <Ark />
    </>
  );
}

/** Дышит, переминается и поворачивается к игроку, когда тот рядом. */
function Person({ neighbour: { id, x, z } }: { neighbour: Neighbour }) {
  const ref = useRef<Mesh>(null!);
  const energy = useRef(0);
  const geometry = useMemo(() => makeNeighbour(id), [id]);
  const y = useMemo(() => groundHeight(x, z), [x, z]);
  const home = id === 'kuzmich' ? 2.4 : Math.atan2(-x, -z);
  useFrame((_, delta) => {
    const mesh = ref.current;
    const distance = Math.hypot(player.x - x, player.z - z);
    mesh.visible = distance < daylight.viewDistance;
    if (distance > 40) return;
    const goal = distance < 11 ? Math.atan2(player.x - x, player.z - z) : home + Math.sin(clock.time * 0.3) * 0.5;
    const turn = Math.atan2(Math.sin(goal - mesh.rotation.y), Math.cos(goal - mesh.rotation.y));
    mesh.rotation.y += approach(0, turn, 4, delta);
    // Когда говорит, кивает и покачивается в такт словам.
    const talking = useGameStore.getState().subtitle?.who === id ? 1 : 0;
    energy.current = approach(energy.current, talking, 6, delta);
    const beat = performance.now() / 1000;
    mesh.rotation.x = energy.current * (0.03 + Math.sin(beat * 5.1) * 0.022 + Math.sin(beat * 8.3) * 0.014);
    mesh.rotation.z = Math.sin(clock.time * 0.9 + x) * 0.012 + energy.current * Math.sin(beat * 2.3) * 0.025;
    mesh.scale.y = 1 + Math.sin(clock.time * 1.7 + x) * 0.008;
  });
  return <mesh ref={ref} geometry={geometry} material={solidMaterial} position={[x, y, z]} rotation-y={home} castShadow receiveShadow />;
}

function Ark() {
  const ref = useRef<Mesh>(null!);
  const stage = useGameStore((s) => Math.min(ARK_STAGES, arkStage(s.save)));
  const geometry = useMemo(() => makeArk(stage), [stage]);
  useEffect(() => {
    requestShadows();
    return () => geometry.dispose();
  }, [geometry]);
  const { x, z, yaw } = SHIPYARD;
  useFrame(() => {
    ref.current.visible = Math.hypot(player.x - x, player.z - z) < daylight.viewDistance + 10;
  });
  return (
    <mesh
      ref={ref} geometry={geometry} material={outdoorMaterial}
      position={[x, groundHeight(x, z), z]} rotation-y={yaw} castShadow receiveShadow
    />
  );
}
