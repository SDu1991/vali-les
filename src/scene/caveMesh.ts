import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { edgeTable, triTable } from 'three/addons/objects/MarchingCubes.js';
import { caveDistance, dayAt, tunnels } from '../game/world/caves.ts';
import { groundHeight } from '../game/world/terrain.ts';

/**
 * Стены пещер: алгоритм «шагающие кубы». Пространство делим на кубики
 * и там, где один угол в камне, а другой в воздухе, протягиваем поверхность.
 */

/** Размер кубика и сколько их на сторону куска. */
const CUBE = 0.75;
const SIDE = 16;
export const CAVE_CHUNK = CUBE * SIDE;

export interface CaveChunk {
  x: number;
  y: number;
  z: number;
}

/** Куски, через которые проходят ходы. x, y, z это середина. */
export function caveChunks(): CaveChunk[] {
  const found = new Map<string, CaveChunk>();
  for (const { a, b } of tunnels) {
    const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    for (let s = 0; s <= length; s += 2) {
      const t = s / length;
      const r = (t < 0.45 ? a.r : t > 0.55 ? b.r : Math.min(a.r, b.r)) + 1.6;
      const [x, y, z] = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t];
      const cell = (v: number): number => Math.floor(v / CAVE_CHUNK);
      for (let i = cell(x - r); i <= cell(x + r); i++) {
        for (let j = cell(y - r); j <= cell(y + r); j++) {
          for (let k = cell(z - r); k <= cell(z + r); k++) {
            found.set(`${i}_${j}_${k}`, { x: (i + 0.5) * CAVE_CHUNK, y: (j + 0.5) * CAVE_CHUNK, z: (k + 0.5) * CAVE_CHUNK });
          }
        }
      }
    }
  }
  return [...found.values()];
}

/** Углы кубика в порядке, которого ждут готовые таблицы: угол c включает бит 1 << c. */
const CORNERS = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] as const;
/** Ребро: между какими углами из OFFSETS оно натянуто. */
const EDGES = [[0, 1], [1, 3], [2, 3], [0, 2], [4, 5], [5, 7], [6, 7], [4, 6], [0, 4], [1, 5], [3, 7], [2, 6]] as const;
/** Те же углы, пронумерованные проще: x это бит 1, y бит 2, z бит 4. */
const OFFSETS = Array.from({ length: 8 }, (_, i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1] as const);

const ROW = SIDE + 1;
const field = new Float32Array(ROW ** 3);
const at = (i: number, j: number, k: number): number => (k * ROW + j) * ROW + i;

/** Строит кусок. null, если в нём нет ни одной стены. */
export function buildCaveChunk(chunk: CaveChunk): BufferGeometry | null {
  const x0 = chunk.x - CAVE_CHUNK / 2;
  const y0 = chunk.y - CAVE_CHUNK / 2;
  const z0 = chunk.z - CAVE_CHUNK / 2;
  let air = 0;
  for (let k = 0; k < ROW; k++) {
    for (let i = 0; i < ROW; i++) {
      const top = groundHeight(x0 + i * CUBE, z0 + k * CUBE) + 1.6;
      for (let j = 0; j < ROW; j++) {
        const y = y0 + j * CUBE;
        // Над землёй пещеры нет, считать там незачем.
        const value = y > top ? 1 : caveDistance(x0 + i * CUBE, y, z0 + k * CUBE);
        field[at(i, j, k)] = value;
        if (value < 0) air++;
      }
    }
  }
  if (!air || air === field.length) return null;

  const positions: number[] = [];
  const index: number[] = [];
  /** Точка на ребре общая для соседних кубиков: так поверхность получается гладкой. */
  const shared = new Map<number, number>();
  const vertex = (i: number, j: number, k: number, edge: number): number => {
    const [from, to] = EDGES[edge]!;
    const a = OFFSETS[from]!;
    const b = OFFSETS[to]!;
    const ia = at(i + a[0], j + a[1], k + a[2]);
    const ib = at(i + b[0], j + b[1], k + b[2]);
    const key = Math.min(ia, ib) * 3 + (a[0] !== b[0] ? 0 : a[1] !== b[1] ? 1 : 2);
    let number = shared.get(key);
    if (number === undefined) {
      const va = field[ia]!;
      const vb = field[ib]!;
      const t = Math.abs(va - vb) < 1e-6 ? 0.5 : va / (va - vb);
      number = positions.length / 3;
      shared.set(key, number);
      positions.push(
        x0 + (i + a[0] + (b[0] - a[0]) * t) * CUBE, y0 + (j + a[1] + (b[1] - a[1]) * t) * CUBE, z0 + (k + a[2] + (b[2] - a[2]) * t) * CUBE,
      );
    }
    return number;
  };
  for (let k = 0; k < SIDE; k++) {
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        let code = 0;
        for (let c = 0; c < 8; c++) {
          const [cx, cy, cz] = CORNERS[c]!;
          if (field[at(i + cx, j + cy, k + cz)]! < 0) code |= 1 << c;
        }
        if (!edgeTable[code]) continue;
        for (let n = code * 16; triTable[n] !== -1; n += 3) {
          index.push(vertex(i, j, k, triTable[n]!), vertex(i, j, k, triTable[n + 1]!), vertex(i, j, k, triTable[n + 2]!));
        }
      }
    }
  }
  if (!index.length) return null;

  const count = positions.length / 3;
  const normals = new Float32Array(count * 3);
  const place = new Float32Array(count * 2);
  const e = 0.22;
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]!;
    const z = positions[i * 3 + 2]!;
    const here = caveDistance(x, y, z);
    // Нормаль смотрит туда, где воздух.
    const nx = here - caveDistance(x + e, y, z);
    const ny = here - caveDistance(x, y + e, z);
    const nz = here - caveDistance(x, y, z + e);
    const length = Math.hypot(nx, ny, nz) || 1;
    normals.set([nx / length, ny / length, nz / length], i * 3);
    place[i * 2] = groundHeight(x, z) - y;
    place[i * 2 + 1] = dayAt(x, y, z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('aPlace', new BufferAttribute(place, 2));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(chunk.x, chunk.y, chunk.z), CAVE_CHUNK * 0.87);
  return geometry;
}
