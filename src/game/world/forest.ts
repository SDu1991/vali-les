import { Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { SP, SPECIES } from '../../data/species.ts';
import { ZONE, ZONES } from '../../data/zones.ts';
import { noise, seededRandom, smoothstep } from '../core/math.ts';
import {
  GRANDPA_POSITION, PLAY_RADIUS, WATER_LEVEL, distanceToPath, groundHeight, zoneAt,
} from './terrain.ts';

/** standing: целое; cutting: уже подрублено; down: упало, стоит только пень. */
export type TreeState = 'standing' | 'cutting' | 'down';

export interface Tree {
  id: number;
  species: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  radius: number;
  height: number;
  rotation: number;
  state: TreeState;
  chunk: ForestChunk | null;
  /** Номер копии внутри InstancedMesh своего участка. */
  instance: number;
}

/** Сторона участка леса, м. */
const CHUNK_SIZE = 40;

/** Участок леса с деревьями одной породы. Рисуется за один вызов видеокарты. */
export interface ForestChunk {
  key: string;
  species: number;
  trees: Tree[];
  /** Сетки ствола и листвы. Заполняет компонент scene/Forest.tsx. */
  meshes: InstancedMesh[];
}

export const trees: Tree[] = [];

/** Карта разбита на клетки по 8 м, чтобы быстро находить деревья рядом. */
const GRID = 8;
const grid = new Map<number, Tree[]>();
const cell = (v: number): number => Math.floor((v + 400) / GRID);
const cellKey = (i: number, j: number): number => i * 1000 + j;

/** Вызывает visit для каждого дерева в клетках рядом с точкой (с небольшим запасом). */
export function forEachTreeNear(
  x: number, z: number, radius: number, visit: (tree: Tree) => void,
): void {
  for (let i = cell(x - radius); i <= cell(x + radius); i++) {
    for (let j = cell(z - radius); j <= cell(z + radius); j++) {
      grid.get(cellKey(i, j))?.forEach(visit);
    }
  }
}

function plant(random: () => number, species: number, x: number, z: number, scale: number): Tree {
  const tree: Tree = {
    id: trees.length,
    species, x, z, scale,
    y: groundHeight(x, z) - 0.06,
    radius: SPECIES[species]!.radius * scale,
    height: SPECIES[species]!.height * scale,
    rotation: random() * Math.PI * 2,
    state: 'standing',
    chunk: null,
    instance: 0,
  };
  trees.push(tree);
  const key = cellKey(cell(x), cell(z));
  const list = grid.get(key);
  if (list) list.push(tree);
  else grid.set(key, [tree]);
  return tree;
}

/** Выбирает породу по долям из ZONES. */
function chooseSpecies(zone: number, roll: number): number {
  const { mix } = ZONES[zone]!;
  let sum = 0;
  for (const [species, share] of mix) {
    sum += share;
    if (roll < sum) return species;
  }
  return mix[0]![0];
}

function plantForest(): Tree {
  const random = seededRandom(20261);
  const grandpa = plant(random, SP.grandpa, GRANDPA_POSITION.x, GRANDPA_POSITION.z, 1);
  const step = 5.2;
  for (let gx = -PLAY_RADIUS; gx < PLAY_RADIUS; gx += step) {
    for (let gz = -PLAY_RADIUS; gz < PLAY_RADIUS; gz += step) {
      const x = gx + random() * step * 0.86;
      const z = gz + random() * step * 0.86;
      const densityRoll = random();
      const speciesRoll = random();
      const r = Math.hypot(x, z);
      if (r > PLAY_RADIUS - 3 || r < 27) continue;

      const zone = zoneAt(x, z);
      const clearing = zone === ZONE.meadow ? smoothstep(26, 44, r) * 0.6 + 0.4 : 1;
      const density = ZONES[zone]!.density * (0.55 + noise(x * 0.035, z * 0.035) * 0.95) * clearing;
      if (densityRoll > density) continue;
      if (distanceToPath(x, z) < 2.9) continue;
      if (Math.hypot(x - GRANDPA_POSITION.x, z - GRANDPA_POSITION.z) < 19) continue;
      if (groundHeight(x, z) < WATER_LEVEL - 0.7) continue;

      const species = chooseSpecies(zone, speciesRoll);
      const scale = 0.84 + random() * 0.36;
      const radius = SPECIES[species]!.radius * scale;
      let free = true;
      forEachTreeNear(x, z, 9, (other) => {
        const giant = species === SP.sequoia || other.species === SP.sequoia;
        const gap = other.radius + radius + (giant ? 3 : 2.3);
        if (Math.hypot(other.x - x, other.z - z) < gap) free = false;
      });
      if (free) plant(random, species, x, z, scale);
    }
  }
  return grandpa;
}

export const grandpaTree = plantForest();

function splitIntoChunks(): ForestChunk[] {
  const map = new Map<string, ForestChunk>();
  for (const tree of trees) {
    const column = Math.floor((tree.x + 320) / CHUNK_SIZE);
    const row = Math.floor((tree.z + 320) / CHUNK_SIZE);
    const key = `${column}_${row}_${tree.species}`;
    let chunk = map.get(key);
    if (!chunk) {
      chunk = { key, species: tree.species, trees: [], meshes: [] };
      map.set(key, chunk);
    }
    tree.chunk = chunk;
    tree.instance = chunk.trees.length;
    chunk.trees.push(tree);
  }
  return [...map.values()];
}

export const forestChunks = splitIntoChunks();

const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const VERTICAL = new Vector3(0, 1, 0);

/** Показывает целое дерево в общей сетке участка или прячет его, если его уже рубят. */
export function syncTreeInstance(tree: Tree): void {
  const meshes = tree.chunk?.meshes ?? [];
  const matrix = tree.state === 'standing'
    ? new Matrix4().compose(
        new Vector3(tree.x, tree.y, tree.z),
        new Quaternion().setFromAxisAngle(VERTICAL, tree.rotation),
        new Vector3(tree.scale, tree.scale, tree.scale),
      )
    : HIDDEN;
  for (const mesh of meshes) {
    mesh.setMatrixAt(tree.instance, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Возвращает на место все срубленные деревья. */
export function regrowForest(): void {
  for (const tree of trees) {
    if (tree.state === 'standing') continue;
    tree.state = 'standing';
    syncTreeInstance(tree);
  }
}
