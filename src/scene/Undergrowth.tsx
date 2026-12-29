import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Color, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { ZONE, ZONES } from '../data/zones.ts';
import { UP } from '../game/models/ModelBuilder.ts';
import { leafMaterial } from '../game/models/materials.ts';
import { PLANT_MODELS } from '../game/models/plantModels.ts';
import { useGameStore } from '../store/gameStore.ts';
import { PLANTS, PLANT_CELL, isPicked, plantAt, type PlantName } from '../game/world/undergrowth.ts';

const isPhone = matchMedia('(pointer: coarse)').matches;
/** На каком расстоянии вокруг игрока растёт подлесок, м. */
const REACH = isPhone ? 26 : 46;
const CAPACITY = isPhone ? 140 : 360;
const COLUMNS = Math.ceil(REACH / PLANT_CELL);

/** Зелень подстраивается под цвет травы своего леса. */
const tints = ZONES.map(({ grassColor }) => new Color(grassColor).lerp(new Color(0xffffff), 0.62));
const TINTED: PlantName[] = ['fern', 'bush', 'shrub', 'clover', 'berries', 'reeds'];

/** Тень заметна только от крупных растений. */
const SHADOWED: PlantName[] = ['bush', 'fern', 'shrub', 'berries', 'reeds'];

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const white = new Color(0xffffff);
const frost = new Color(0xeef5fa);

/** Кусты, папоротники, цветы и грибы. Сажаются вокруг игрока и переезжают вместе с ним. */
export function Undergrowth() {
  const meshes = useRef<Partial<Record<PlantName, InstancedMesh>>>({});
  const planted = useRef({ x: Infinity, z: Infinity, age: 0 });

  useFrame(({ camera }, delta) => {
    const { x, z } = camera.position;
    planted.current.age += delta;
    const moved = Math.hypot(x - planted.current.x, z - planted.current.z) > 5;
    // Раз в секунду проверяем, не собрал ли игрок ягоды.
    if (!moved && planted.current.age < 1) return;
    planted.current = { x, z, age: 0 };

    const counts = Object.fromEntries(PLANTS.map((name) => [name, 0])) as Record<PlantName, number>;
    const column = Math.floor(x / PLANT_CELL);
    const row = Math.floor(z / PLANT_CELL);
    // На слабых устройствах подлесок растёт ближе к игроку.
    const reach = Math.ceil(COLUMNS * [1, 0.8, 0.62, 0.45][useGameStore.getState().quality]!);
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        if (i * i + j * j > reach * reach) continue;
        const plant = plantAt(column + i, row + j);
        if (!plant) continue;
        // С обобранного куста пропадают ягоды: рисуем его обычным кустом. Срезанный гриб исчезает.
        let { name } = plant;
        let { size } = plant;
        if (isPicked(plant.key)) {
          if (name !== 'berries') continue;
          name = 'bush';
          size *= 0.7;
        }
        const index = counts[name];
        const mesh = meshes.current[name];
        if (!mesh || index >= CAPACITY) continue;
        counts[name]++;
        position.set(plant.x, plant.y - 0.02, plant.z);
        rotation.setFromAxisAngle(UP, plant.yaw);
        scale.setScalar(size);
        mesh.setMatrixAt(index, matrix.compose(position, rotation, scale));
        const tint = plant.zone === ZONE.north ? frost : TINTED.includes(name) ? tints[plant.zone]! : white;
        mesh.setColorAt(index, tint);
      }
    }
    for (const name of PLANTS) {
      const mesh = meshes.current[name];
      if (!mesh) continue;
      mesh.count = counts[name];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      {PLANTS.map((name) => (
        <instancedMesh
          key={name}
          ref={(mesh) => {
            if (mesh) meshes.current[name] = mesh;
          }}
          args={[PLANT_MODELS[name], leafMaterial, CAPACITY]}
          frustumCulled={false} castShadow={!isPhone && SHADOWED.includes(name)} receiveShadow dispose={null}
        />
      ))}
    </>
  );
}
