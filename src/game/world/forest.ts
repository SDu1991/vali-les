import { Matrix4, Quaternion, Vector3 } from 'three';
import { SP, SPECIES } from '../../data/species.ts';
import { isCut } from './caves.ts';
import { isNearPlace } from '../../data/places.ts';
import { ZONE, ZONES } from '../../data/zones.ts';
import { noise, seededRandom, smoothstep } from '../core/math.ts';
import {
  GRANDPA_POSITION, PLAY_RADIUS, WORLD_HALF, distanceToPath, groundHeight, shoreHeight, slopeAt, waterLevelAt, zoneAt,
} from './terrain.ts';

/** standing: целое; cutting: уже подрублено; down: упало, стоит только пень; sapling: посажено и растёт. */
export type TreeState = 'standing' | 'cutting' | 'down' | 'sapling';

/** Можно ли рубить: от упавшего остался пень, а саженец ещё мал. */
export const isStanding = (tree: Tree): boolean => tree.state === 'standing' || tree.state === 'cutting';

export interface Tree {
  id: number;
  species: number;
  /** Порода и размер, с которыми дерево родилось: к ним возвращает новая игра. */
  native: { species: number; scale: number };
  x: number;
  y: number;
  z: number;
  scale: number;
  radius: number;
  height: number;
  rotation: number;
  state: TreeState;
  /** Насколько крона выступает в сторону, м. */
  reach: number;
}

export const trees: Tree[] = [];

/** Карта разбита на клетки по 8 м, чтобы быстро находить деревья рядом. */
const GRID = 8;
const grid = new Map<number, Tree[]>();
const cell = (v: number): number => Math.floor((v + WORLD_HALF + 20) / GRID);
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
    species, x, z, scale, native: { species, scale },
    y: groundHeight(x, z) - 0.06,
    radius: SPECIES[species]!.radius * scale,
    height: SPECIES[species]!.height * scale,
    rotation: random() * Math.PI * 2,
    state: 'standing',
    reach: SPECIES[species]!.crownWidth * 1.3 * scale,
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
      if (waterLevelAt(x, z) - shoreHeight(x, z) > (zone === ZONE.swamp ? 0.7 : 0.05) || isNearPlace(x, z, 2.5) || isCut(x, z, 2)) continue;
      // Высоко в горах лес редеет и кончается, а на обрывах не растёт вовсе.
      const height = shoreHeight(x, z);
      if (height > 24 + densityRoll * 60 || slopeAt(x, z, shoreHeight) > 0.95) continue;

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

/** Растёт, когда дерево срубили или оно выросло: по нему сцена понимает, что списки устарели. */
export const forest = { version: 0 };

/** Положение, поворот и размер каждого дерева, подряд по 16 чисел. */
export const treeMatrices = createMatrices();

function createMatrices(): Float32Array {
  const array = new Float32Array(trees.length * 16);
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const size = new Vector3();
  const vertical = new Vector3(0, 1, 0);
  trees.forEach((tree, i) => {
    position.set(tree.x, tree.y, tree.z);
    rotation.setFromAxisAngle(vertical, tree.rotation);
    matrix.compose(position, rotation, size.setScalar(tree.scale)).toArray(array, i * 16);
  });
  return array;
}

/** На месте старого дерева вырастает другая порода. */
export function changeSpecies(tree: Tree, species: number, scale = tree.scale): void {
  const { radius, height, crownWidth } = SPECIES[species]!;
  const ratio = scale / tree.scale;
  Object.assign(tree, { species, scale, radius: radius * scale, height: height * scale, reach: crownWidth * 1.3 * scale });
  // В матрице размер это длина первых трёх столбцов.
  for (let k = 0; k < 11; k++) if (k % 4 < 3) treeMatrices[tree.id * 16 + k]! *= ratio;
}

/** Сообщает сцене, что дерево начали рубить, срубили или оно выросло снова. */
export function touchForest(): void {
  forest.version++;
}

/** Возвращает на место все срубленные деревья. */
export function regrowForest(): void {
  for (const tree of trees) {
    tree.state = 'standing';
    if (tree.species !== tree.native.species) changeSpecies(tree, tree.native.species, tree.native.scale);
  }
  touchForest();
}
