import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { UP } from '../game/models/ModelBuilder.ts';
import { WATER_MODELS, updateWaterTime } from '../game/models/waterModels.ts';
import { isShellTaken } from '../game/systems/shells.ts';
import { swim } from '../game/systems/swimming.ts';
import { WATER_CELL, WATER_PLANTS, waterPlantAt, type WaterPlant, type WaterPlantName } from '../game/world/waterPlants.ts';
import { useGameStore } from '../store/gameStore.ts';
import { InstanceList } from './instances.ts';
import { isInView, view } from './view.ts';

const isPhone = matchMedia('(pointer: coarse)').matches;
/** Дальше этого под водой уже ничего не видно, м. */
const REACH = isPhone ? 20 : 32;
const CAPACITY = isPhone ? 260 : 620;
const QUALITY_REACH = [1, 0.85, 0.7, 0.55];

const known = new Map<number, WaterPlant | null>();
function lookUp(column: number, row: number): WaterPlant | null {
  const key = (column + 1000) * 4000 + row + 1000;
  let plant = known.get(key);
  if (plant === undefined) {
    if (known.size > 16000) known.clear();
    known.set(key, (plant = waterPlantAt(column, row)));
  }
  return plant;
}

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();

/** Заросли, камни и ракушки на дне вокруг игрока, кувшинки на поверхности. */
export function WaterPlants() {
  const lists = useMemo(
    () => Object.fromEntries(WATER_PLANTS.map((name) => {
      const list = new InstanceList([WATER_MODELS[name]], CAPACITY);
      list.meshes[0]!.receiveShadow = true;
      return [name, list];
    })) as Record<WaterPlantName, InstanceList>,
    [],
  );
  const placed = useMemo<WaterPlant[]>(() => [], []);
  const matrices = useMemo(() => new Float32Array(CAPACITY * WATER_PLANTS.length * 16), []);
  const last = useRef({ stamp: -1, x: Infinity, z: Infinity, age: 0 });

  useFrame((_, delta) => {
    updateWaterTime();
    const state = last.current;
    state.age += delta;
    if (Math.hypot(view.x - state.x, view.z - state.z) > 3 || state.age > 1.2) {
      placed.length = 0;
      const column = Math.floor(view.x / WATER_CELL);
      const row = Math.floor(view.z / WATER_CELL);
      const far = (swim.under > 0.5 ? 1 : 0.9) * REACH * QUALITY_REACH[useGameStore.getState().quality]!;
      const reach = Math.ceil(far / WATER_CELL);
      for (let i = -reach; i <= reach; i++) {
        for (let j = -reach; j <= reach; j++) {
          if (i * i + j * j > reach * reach || placed.length * 16 >= matrices.length) continue;
          const plant = lookUp(column + i, row + j);
          if (!plant || (plant.name === 'shell' && isShellTaken(plant.key))) continue;
          position.set(plant.x, plant.y - (plant.name === 'stone' ? 0.1 : 0), plant.z);
          rotation.setFromAxisAngle(UP, plant.yaw);
          matrix.compose(position, rotation, scale.setScalar(plant.size)).toArray(matrices, placed.length * 16);
          placed.push(plant);
        }
      }
      Object.assign(state, { x: view.x, z: view.z, age: 0, stamp: -1 });
    }
    if (state.stamp === view.stamp) return;
    state.stamp = view.stamp;
    for (const name of WATER_PLANTS) lists[name].clear();
    placed.forEach(({ name, x, y, z, size }, i) => {
      if (isInView(x, y + 0.8, z, 1.6 * Math.max(1, size))) lists[name].push(matrices, i);
    });
    for (const name of WATER_PLANTS) lists[name].flush();
  });

  return (
    <>
      {WATER_PLANTS.map((name) => <primitive key={name} object={lists[name].meshes[0]!} dispose={null} />)}
    </>
  );
}
