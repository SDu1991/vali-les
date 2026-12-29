import { RIVERS, TARN } from '../../data/waters.ts';
import {
  CELL_SIZE, GRID_CELLS, WATER_LEVEL, WORLD_HALF, groundHeight, heights, riverLines, streams,
} from './terrain.ts';

/** Строит поверхность рек, озёр и ручьёв: треугольники только там, где вода видна. */

export interface WaterSurface {
  positions: Float32Array;
  /** На вершину: течение x и z, глубина, пенистость. */
  water: Float32Array;
  index: Uint32Array;
}

const ROW = GRID_CELLS + 1;
/** Поверхность режем на квадраты: за спиной и за туманом вода не рисуется. */
const PATCH = 135;

class Patch {
  positions: number[] = [];
  water: number[] = [];
  index: number[] = [];
  nodes = new Map<number, number>();

  finish(): WaterSurface {
    return {
      positions: Float32Array.from(this.positions), water: Float32Array.from(this.water), index: Uint32Array.from(this.index),
    };
  }
}

/** Течение рек, записанное в узлах сетки рядом с руслом. */
function flowField(): Map<number, [number, number]> {
  const field = new Map<number, [number, number]>();
  riverLines.forEach((line, r) => {
    const reach = Math.ceil((RIVERS[r]!.half + 3) / CELL_SIZE);
    for (let i = 0; i < line.length - 1; i++) {
      const { x, z } = line[i]!;
      const dx = line[i + 1]!.x - x;
      const dz = line[i + 1]!.z - z;
      const length = Math.hypot(dx, dz) || 1;
      const ci = Math.round((x + WORLD_HALF) / CELL_SIZE);
      const cj = Math.round((z + WORLD_HALF) / CELL_SIZE);
      for (let j = -reach; j <= reach; j++) {
        for (let k = -reach; k <= reach; k++) field.set((cj + j) * ROW + ci + k, [(dx / length) * 0.9, (dz / length) * 0.9]);
      }
    }
  });
  return field;
}

export function waterSurface(): WaterSurface[] {
  const patches = new Map<string, Patch>();
  const patchAt = (x: number, z: number): Patch => {
    const key = `${Math.floor(x / PATCH)}_${Math.floor(z / PATCH)}`;
    let patch = patches.get(key);
    if (!patch) patches.set(key, (patch = new Patch()));
    return patch;
  };
  const flow = flowField();

  // Реки, озёра и болото: клетки сетки, где дно ниже уровня воды.
  for (let j = 0; j < GRID_CELLS; j++) {
    for (let i = 0; i < GRID_CELLS; i++) {
      const corners = [j * ROW + i, j * ROW + i + 1, (j + 1) * ROW + i, (j + 1) * ROW + i + 1];
      const x = i * CELL_SIZE - WORLD_HALF;
      const z = j * CELL_SIZE - WORLD_HALF;
      const nearTarn = Math.hypot(x - TARN.x, z - TARN.z) < TARN.radius * 1.3 + 4;
      const level = nearTarn ? TARN.level : WATER_LEVEL;
      if (Math.min(...corners.map((k) => heights[k]!)) > level + 0.02 || Math.hypot(x, z) > WORLD_HALF - 6) continue;
      const patch = patchAt(x, z);
      const ids = corners.map((k) => {
        let id = patch.nodes.get(k);
        if (id === undefined) {
          id = patch.positions.length / 3;
          patch.nodes.set(k, id);
          patch.positions.push((k % ROW) * CELL_SIZE - WORLD_HALF, level, Math.floor(k / ROW) * CELL_SIZE - WORLD_HALF);
          const [fx, fz] = flow.get(k) ?? [0.05, 0.03];
          patch.water.push(fx, fz, level - heights[k]!, 0);
        }
        return id;
      }) as [number, number, number, number];
      patch.index.push(ids[0], ids[2], ids[1], ids[1], ids[2], ids[3]);
    }
  }

  // Ручьи: лента вдоль русла, на крутых местах пенится.
  for (const line of streams) {
    let patch: Patch | null = null;
    let previous = -1;
    line.forEach((point, i) => {
      const next = line[Math.min(i + 1, line.length - 1)]!;
      const last = line[Math.max(i - 1, 0)]!;
      const dx = next.x - last.x;
      const dz = next.z - last.z;
      const length = Math.hypot(dx, dz) || 1;
      const drop = Math.min(1, ((last.y - next.y) / length) * 1.3);
      const here = patchAt(point.x, point.z);
      const add = (target: Patch): number => {
        const id = target.positions.length / 3;
        for (const side of [-1, 0, 1]) {
          const x = point.x - (dz / length) * side * 2.3;
          const z = point.z + (dx / length) * side * 2.3;
          target.positions.push(x, point.y, z);
          const speed = 0.8 + drop * 1.6;
          target.water.push((dx / length) * speed, (dz / length) * speed, Math.max(side ? 0 : 0.2, point.y - groundHeight(x, z)), Math.max(0, drop) * 0.9 + 0.08);
        }
        return id;
      };
      const id = add(here);
      if (patch && previous >= 0) {
        // На стыке квадратов повторяем поперечник в старом, чтобы лента не рвалась.
        const to = patch === here ? id : add(patch);
        for (const k of [0, 1]) {
          patch.index.push(previous + k, previous + k + 1, to + k, to + k, previous + k + 1, to + k + 1);
        }
      }
      patch = here;
      previous = id;
    });
  }
  return [...patches.values()].map((patch) => patch.finish());
}
