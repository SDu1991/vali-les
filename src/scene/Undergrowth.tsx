import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { ZONE, ZONES } from '../data/zones.ts';
import { UP } from '../game/models/ModelBuilder.ts';
import { leafMaterial } from '../game/models/materials.ts';
import { PLANT_MODELS, SIMPLE_PLANT_MODELS } from '../game/models/plantModels.ts';
import { player } from '../game/systems/player.ts';
import { PLANTS, PLANT_CELL, isBare, isPicked, plantAt, type Plant, type PlantName } from '../game/world/undergrowth.ts';
import { useGameStore } from '../store/gameStore.ts';
import { InstanceList } from './instances.ts';
import { addShadowCaster } from './shadowPass.ts';
import { isInView, view } from './view.ts';

const isPhone = matchMedia('(pointer: coarse)').matches;
/** На каком расстоянии вокруг игрока растёт подлесок, м. */
const REACH = isPhone ? 26 : 46;
const CAPACITY = isPhone ? 140 : 360;
const COLUMNS = Math.ceil(REACH / PLANT_CELL);
/** До какого расстояния растения рисуются подробно, м. */
const DETAILED = isPhone ? 8 : 14;
const SHADOW_DISTANCE = 30;
/** На слабых устройствах подлесок растёт ближе к игроку. */
const QUALITY_REACH = [1, 0.85, 0.7, 0.55];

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

/** Что растёт в клетке, не меняется, поэтому помним ответ и не считаем заново. */
const known = new Map<number, Plant | null>();
function lookUp(column: number, row: number): Plant | null {
  const key = (column + 500) * 1000 + row + 500;
  let plant = known.get(key);
  if (plant === undefined) {
    if (known.size > 20000) known.clear();
    plant = plantAt(column, row);
    known.set(key, plant);
  }
  return plant;
}

interface Placed {
  kind: PlantName;
  x: number;
  y: number;
  z: number;
}

const MAX_PLACED = PLANTS.length * CAPACITY;

/** Кусты, папоротники, цветы и грибы. Сажаются вокруг игрока и переезжают вместе с ним. */
export function Undergrowth() {
  const lists = useMemo(() => {
    const create = (models: typeof PLANT_MODELS, casts: boolean) =>
      Object.fromEntries(PLANTS.map((name) => {
        const list = new InstanceList([[models[name], leafMaterial]], CAPACITY, !casts);
        Object.assign(list.meshes[0]!, { receiveShadow: !casts, castShadow: casts, renderOrder: 2 });
        return [name, list];
      })) as Record<PlantName, InstanceList>;
    return { near: create(PLANT_MODELS, false), far: create(SIMPLE_PLANT_MODELS, false), shadows: create(SIMPLE_PLANT_MODELS, true) };
  }, []);
  const shadowRoot = useRef<Group>(null!);
  const placed = useMemo<Placed[]>(() => [], []);
  const matrices = useMemo(() => new Float32Array(MAX_PLACED * 16), []);
  const colors = useMemo(() => new Float32Array(MAX_PLACED * 3), []);
  const last = useRef({ stamp: -1, x: Infinity, z: Infinity, age: 0 });

  /** Решает, где что стоит вокруг игрока. */
  const plantAround = (): void => {
    placed.length = 0;
    const column = Math.floor(view.x / PLANT_CELL);
    const row = Math.floor(view.z / PLANT_CELL);
    const reach = Math.ceil(COLUMNS * QUALITY_REACH[useGameStore.getState().quality]!);
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        if (i * i + j * j > reach * reach || placed.length >= MAX_PLACED) continue;
        const plant = lookUp(column + i, row + j);
        if (!plant || isBare(plant)) continue;
        // С обобранного куста пропадают ягоды: рисуем его обычным кустом. Срезанный гриб исчезает.
        let { name: kind, size } = plant;
        if (isPicked(plant.key)) {
          if (kind !== 'berries') continue;
          kind = 'bush';
          size *= 0.7;
        }
        const index = placed.length;
        position.set(plant.x, plant.y - 0.02, plant.z);
        rotation.setFromAxisAngle(UP, plant.yaw);
        matrix.compose(position, rotation, scale.setScalar(size)).toArray(matrices, index * 16);
        const tint = plant.zone === ZONE.north ? frost : TINTED.includes(kind) ? tints[plant.zone]! : white;
        tint.toArray(colors, index * 3);
        placed.push({ kind, x: plant.x, y: plant.y, z: plant.z });
      }
    }
  };

  useEffect(
    () =>
      addShadowCaster({
        root: shadowRoot.current,
        refresh() {
          for (const name of SHADOWED) lists.shadows[name].clear();
          if (!isPhone) {
            placed.forEach(({ kind, x, z }, i) => {
              if (SHADOWED.includes(kind) && Math.hypot(x - player.x, z - player.z) < SHADOW_DISTANCE) {
                lists.shadows[kind].push(matrices, i);
              }
            });
          }
          for (const name of SHADOWED) lists.shadows[name].flush();
        },
      }),
    [lists, placed, matrices],
  );

  useFrame((_, delta) => {
    const state = last.current;
    state.age += delta;
    const moved = Math.hypot(view.x - state.x, view.z - state.z) > 5;
    // Раз в секунду проверяем, не собрал ли игрок ягоды.
    if (moved || state.age > 1) {
      plantAround();
      Object.assign(state, { x: view.x, z: view.z, age: 0, stamp: -1 });
    }
    if (state.stamp === view.stamp) return;
    state.stamp = view.stamp;
    for (const name of PLANTS) {
      lists.near[name].clear();
      lists.far[name].clear();
    }
    placed.forEach(({ kind, x, y, z }, i) => {
      if (!isInView(x, y + 0.6, z, 1.3)) return;
      const detailed = (x - view.x) ** 2 + (z - view.z) ** 2 < DETAILED ** 2;
      lists[detailed ? 'near' : 'far'][kind].push(matrices, i, colors);
    });
    for (const name of PLANTS) {
      lists.near[name].flush();
      lists.far[name].flush();
    }
  });

  return (
    <>
      {PLANTS.flatMap((name) => [lists.near[name], lists.far[name]]).map(({ meshes }) => (
        <primitive key={meshes[0]!.uuid} object={meshes[0]!} dispose={null} />
      ))}
      <group ref={shadowRoot}>
        {SHADOWED.map((name) => <primitive key={name} object={lists.shadows[name].meshes[0]!} dispose={null} />)}
      </group>
    </>
  );
}
