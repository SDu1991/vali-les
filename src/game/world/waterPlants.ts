import { TARN } from '../../data/waters.ts';
import { ZONE } from '../../data/zones.ts';
import { TAU, hash2 } from '../core/math.ts';
import { riverFlowAt } from './rivers.ts';
import { PLAY_RADIUS, groundHeight, waterLevelAt, zoneAt } from './terrain.ts';

/** Подводный мир: водоросли, кувшинки, камни, топляк и ракушки. Что растёт в клетке, зависит только от её номера. */

export const WATER_PLANTS = ['kelp', 'seagrass', 'lily', 'stone', 'sunkLog', 'shell'] as const;
export type WaterPlantName = (typeof WATER_PLANTS)[number];

export interface WaterPlant {
  key: number;
  name: WaterPlantName;
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: number;
}

/** Сторона клетки, м. */
export const WATER_CELL = 1.9;

export function waterPlantAt(column: number, row: number): WaterPlant | null {
  const x = (column + 0.15 + hash2(column + 900, row) * 0.7) * WATER_CELL;
  const z = (row + 0.15 + hash2(column, row + 700) * 0.7) * WATER_CELL;
  if (Math.hypot(x, z) > PLAY_RADIUS) return null;
  const ground = groundHeight(x, z);
  const level = waterLevelAt(x, z);
  const depth = level - ground;
  if (depth < 0.35) return null;
  const swamp = zoneAt(x, z) === ZONE.swamp;
  const roll = hash2(column + 31, row + 57);
  const key = (column + 1000) * 4000 + row + 1000;
  const yaw = hash2(column + 5, row + 3) * TAU;
  const spread = 0.75 + hash2(column + 77, row + 19) * 0.5;
  const make = (name: WaterPlantName, size: number, y = ground): WaterPlant => ({ key, name, x, y, z, yaw, size });

  // Кувшинки держатся у берега и там, где вода стоит.
  if (depth < 2.1 && roll < (swamp ? 0.1 : 0.14) && Math.hypot(x - TARN.x, z - TARN.z) > TARN.radius * 1.4) {
    return riverFlowAt(x, z) ? null : make('lily', spread, level + 0.015);
  }
  if (depth < 0.7) return null;
  if (roll < 0.16) return make('stone', 0.5 + spread * 0.7);
  if (roll < 0.175) return make('sunkLog', spread);
  if (roll < 0.19 && depth > 1.8) return make('shell', 1);
  // Водоросли растут пятнами: где-то голое дно, где-то заросли.
  const patch = hash2(Math.floor(column / 4), Math.floor(row / 4) + 400);
  if (patch < 0.35) return null;
  // Высокие не достают до поверхности.
  if (roll < 0.19 + patch * 0.34 && depth > 1.3) return make('kelp', Math.min(1.45, (depth - 0.45) / 2.7) * spread);
  return roll < 0.72 ? make('seagrass', spread * Math.min(1.1, depth)) : null;
}
