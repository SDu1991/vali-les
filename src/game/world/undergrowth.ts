import { isCut } from './caves.ts';
import { isNearPlace } from '../../data/places.ts';
import { ZONE } from '../../data/zones.ts';
import { clock } from '../core/clock.ts';
import { TAU, hash2, noise } from '../core/math.ts';
import { forEachObstacleNear } from './obstacles.ts';
import { wasteAt } from './plots.ts';
import { PLAY_RADIUS, WATER_LEVEL, distanceToPath, groundHeight, slopeAt, waterLevelAt, zoneAt } from './terrain.ts';

/**
 * Подлесок: кусты, папоротники, цветы, камыш, грибы.
 * Ничего не хранится: что растёт в клетке карты, каждый раз решает хеш от её номера,
 * поэтому лес бесконечно подробный, но всегда один и тот же.
 */

export const PLANTS = [
  'fern', 'bush', 'berries', 'shrub', 'daisies', 'bells', 'clover', 'reeds', 'heather', 'mushrooms',
  'toadstools', 'sticks', 'pebbles',
] as const;
export type PlantName = (typeof PLANTS)[number];

/** Что растёт в каждом лесу: [растение, доля]. Сумма меньше 1, остальное просто трава. */
const MIX: Record<number, [PlantName, number][]> = {
  [ZONE.meadow]: [
    ['daisies', 0.17], ['clover', 0.15], ['bells', 0.09], ['bush', 0.06], ['berries', 0.035],
    ['mushrooms', 0.025], ['pebbles', 0.04], ['sticks', 0.03],
  ],
  [ZONE.pines]: [
    ['fern', 0.16], ['heather', 0.13], ['berries', 0.055], ['shrub', 0.06], ['mushrooms', 0.05],
    ['toadstools', 0.02], ['sticks', 0.1], ['pebbles', 0.05], ['clover', 0.05],
  ],
  [ZONE.swamp]: [
    ['reeds', 0.2], ['fern', 0.16], ['bush', 0.07], ['clover', 0.1], ['berries', 0.03],
    ['toadstools', 0.045], ['sticks', 0.06],
  ],
  [ZONE.oaks]: [
    ['fern', 0.13], ['shrub', 0.1], ['bush', 0.07], ['mushrooms', 0.055], ['toadstools', 0.025],
    ['clover', 0.08], ['bells', 0.05], ['sticks', 0.1], ['pebbles', 0.05], ['berries', 0.03],
  ],
  [ZONE.north]: [['heather', 0.05], ['sticks', 0.06], ['pebbles', 0.09], ['berries', 0.018], ['shrub', 0.02]],
  [ZONE.giants]: [
    ['fern', 0.27], ['shrub', 0.06], ['clover', 0.09], ['mushrooms', 0.05], ['toadstools', 0.02],
    ['sticks', 0.09], ['pebbles', 0.05], ['berries', 0.035],
  ],
  [ZONE.grandpa]: [
    ['fern', 0.13], ['bells', 0.1], ['daisies', 0.06], ['mushrooms', 0.08], ['toadstools', 0.03],
    ['bush', 0.06], ['shrub', 0.06], ['sticks', 0.06], ['berries', 0.05],
  ],
};

Object.assign(MIX, {
  [ZONE.mountains]: [
    ['heather', 0.1], ['pebbles', 0.2], ['fern', 0.05], ['berries', 0.03], ['sticks', 0.05], ['bells', 0.04], ['shrub', 0.03],
  ],
  [ZONE.rocks]: [
    ['pebbles', 0.26], ['heather', 0.1], ['shrub', 0.06], ['sticks', 0.05], ['daisies', 0.03], ['berries', 0.02],
  ],
  [ZONE.lakes]: [
    ['reeds', 0.16], ['daisies', 0.12], ['clover', 0.12], ['bush', 0.07], ['bells', 0.07], ['fern', 0.06],
    ['berries', 0.045], ['mushrooms', 0.03], ['sticks', 0.04],
  ],
  [ZONE.thicket]: [
    ['fern', 0.26], ['shrub', 0.08], ['bush', 0.07], ['mushrooms', 0.07], ['toadstools', 0.05], ['sticks', 0.12],
    ['berries', 0.045], ['clover', 0.05],
  ],
} satisfies typeof MIX);

/** Сторона клетки, м. */
export const PLANT_CELL = 1.9;

export interface Plant {
  key: string;
  name: PlantName;
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: number;
  zone: number;
}

/** Собранные ягоды и грибы отрастают через пять минут. */
const REGROW_SECONDS = 300;
const picked = new Map<string, number>();

export function pickPlant(plant: Plant): void {
  picked.set(plant.key, clock.time);
}

export function isPicked(key: string): boolean {
  const at = picked.get(key);
  if (at === undefined) return false;
  if (clock.time - at < REGROW_SECONDS) return true;
  picked.delete(key);
  return false;
}

/** На пустоши остаются только камни да сухие ветки. */
export const isBare = ({ name, x, z, yaw }: Plant): boolean =>
  name !== 'pebbles' && name !== 'sticks' && wasteAt(x, z) > 0.25 + (yaw % 1) * 0.5;

/** Что растёт в клетке (column, row), или null. */
export function plantAt(column: number, row: number): Plant | null {
  const roll = hash2(column * 7 + 13, row * 5 - 77);
  if (roll > 0.8) return null; // Самая редкая смесь занимает меньше, экономим расчёты.
  const x = (column + 0.15 + hash2(column, row + 900) * 0.7) * PLANT_CELL;
  const z = (row + 0.15 + hash2(column + 900, row) * 0.7) * PLANT_CELL;
  const r = Math.hypot(x, z);
  if (r < 25 || r > PLAY_RADIUS - 4 || slopeAt(x, z) > 0.95 || distanceToPath(x, z) < 1.9 || isNearPlace(x, z, -2.4) || isCut(x, z, 0.8)) return null;
  const y = groundHeight(x, z);
  const zone = zoneAt(x, z);

  // Растения собираются в куртины: шум меняет густоту от места к месту.
  const thick = 0.35 + noise(x * 0.09 + 60, z * 0.09) * 1.5;
  let sum = 0;
  let name: PlantName | null = null;
  for (const [plant, share] of MIX[zone]!) {
    sum += share * thick;
    if (roll < sum) {
      name = plant;
      break;
    }
  }
  if (!name) return null;
  if (y < waterLevelAt(x, z) + 0.04 && name !== 'reeds') return null;
  if (name === 'reeds' && Math.abs(y - WATER_LEVEL) > 0.75) return null;
  let blocked = false;
  forEachObstacleNear(x, z, (o) => {
    if (Math.hypot(o.x - x, o.z - z) < o.radius) blocked = true;
  });
  if (blocked) return null;
  return {
    key: `${column}_${row}`, name, x, y, z, zone,
    yaw: hash2(column + 31, row + 17) * TAU, size: 0.72 + hash2(column + 5, row + 71) * 0.62,
  };
}

/** Ближайшие ягоды, гриб или ветки, до которых можно дотянуться. */
export function nearestForage(x: number, z: number, reach: number): Plant | null {
  const column = Math.floor(x / PLANT_CELL);
  const row = Math.floor(z / PLANT_CELL);
  let best: Plant | null = null;
  let bestDistance = reach;
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const plant = plantAt(column + i, row + j);
      if (!plant || !['berries', 'mushrooms', 'toadstools', 'sticks'].includes(plant.name) || isPicked(plant.key) || isBare(plant)) continue;
      const distance = Math.hypot(plant.x - x, plant.z - z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = plant;
      }
    }
  }
  return best;
}
