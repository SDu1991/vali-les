import { ZONE } from '../../data/zones.ts';
import { clamp, hash2, lerp, noise, smoothstep } from '../core/math.ts';

/**
 * Рельеф и границы лесов. Здесь только расчёты, без Three.js:
 * любая система может спросить высоту земли или узнать, какой лес в точке (x, z).
 * Ось x смотрит на восток, ось z на юг, двор стоит в точке (0, 0).
 */

/** Половина размера карты: она идёт от -320 до 320 м. */
export const WORLD_HALF = 320;
/** Дальше этого расстояния от двора не пройти. */
export const PLAY_RADIUS = 292;
export const WATER_LEVEL = -1.15;

export const GIANTS_CENTER = { x: 150, z: -150 };
export const GRANDPA_POSITION = { x: -160, z: -158 };

/** Тропы от двора: угол, длина и лес, к которому тропа ведёт. */
export const PATHS = [
  { angle: 0, length: 285, zone: ZONE.pines },
  { angle: Math.PI / 2, length: 270, zone: ZONE.swamp },
  { angle: Math.PI, length: 285, zone: ZONE.oaks },
  { angle: -Math.PI / 2, length: 285, zone: ZONE.north },
  { angle: -Math.PI / 4, length: 262, zone: ZONE.giants },
  { angle: -Math.PI * 0.752, length: 214, zone: ZONE.grandpa },
];

/** Расстояние до ближайшей тропы (99, если она далеко). */
export function distanceToPath(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < 20) return 99;
  const angle = Math.atan2(z, x);
  let nearest = 99;
  PATHS.forEach((path, i) => {
    let delta = angle - path.angle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    if (Math.abs(delta) > 1 || r > path.length) return;
    // Тропа слегка виляет: отклоняем её синусом.
    const wiggle = Math.sin(r * 0.035 + i * 1.7) * 9 * smoothstep(28, 90, r);
    nearest = Math.min(nearest, Math.abs(r * Math.sin(delta) - wiggle));
  });
  return nearest;
}

/** Номер леса (индекс в ZONES) в точке карты. */
export function zoneAt(x: number, z: number): number {
  // Шум делает границы лесов неровными.
  const wx = x + (noise(x * 0.02 + 9, z * 0.02) - 0.5) * 46;
  const wz = z + (noise(x * 0.02, z * 0.02 + 31) - 0.5) * 46;
  if (Math.hypot(wx - GIANTS_CENTER.x, wz - GIANTS_CENTER.z) < 74) return ZONE.giants;
  if (Math.hypot(wx - GRANDPA_POSITION.x, wz - GRANDPA_POSITION.z) < 52) return ZONE.grandpa;
  if (Math.hypot(wx, wz) < 74) return ZONE.meadow;
  const angle = Math.atan2(wz, wx);
  if (angle > -Math.PI / 4 && angle <= Math.PI / 4) return ZONE.pines;
  if (angle > Math.PI / 4 && angle <= Math.PI * 0.75) return ZONE.swamp;
  if (angle > -Math.PI * 0.75 && angle <= -Math.PI / 4) return ZONE.north;
  return ZONE.oaks;
}

/** Высота по формуле. Медленная, поэтому ниже она один раз считается для сетки. */
function computeHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const hills = smoothstep(26, 95, r);
  let h =
    ((noise(x * 0.013, z * 0.013) - 0.42) * 15 + (noise(x * 0.045 + 5, z * 0.045) - 0.5) * 3.2) *
    hills;
  // Север выше остальных.
  h += smoothstep(100, 270, -z) * 9;
  // На юге низина с водой.
  const swamp = smoothstep(70, 125, z - Math.abs(x) * 0.75);
  const swampHeight = (noise(x * 0.07, z * 0.07 + 3) - 0.56) * 3.4 - 0.55;
  h = lerp(Math.max(h, -0.35 + h * 0.06), swampHeight, swamp);
  // Тропа через топь не уходит под воду.
  const path = distanceToPath(x, z);
  if (path < 9) h = lerp(h, swamp > 0.2 ? Math.max(h, -0.55) : h, 1 - path / 9);
  // Каменный вал по краю карты.
  return h + Math.max(0, (Math.min(r, 322) - 286) / 26) ** 2 * 13;
}

/** Сетка высот: 160 × 160 клеток по 4 м. */
export const GRID_CELLS = 160;
export const CELL_SIZE = 4;
const ROW = GRID_CELLS + 1;
export const heights = new Float32Array(ROW * ROW);
for (let j = 0; j <= GRID_CELLS; j++) {
  for (let i = 0; i <= GRID_CELLS; i++) {
    heights[j * ROW + i] = computeHeight(i * CELL_SIZE - WORLD_HALF, j * CELL_SIZE - WORLD_HALF);
  }
}

/** Высота земли в точке. Считает по тем же треугольникам, из которых сделана модель земли. */
export function groundHeight(x: number, z: number): number {
  let u = clamp((x + WORLD_HALF) / CELL_SIZE, 0, GRID_CELLS - 0.001);
  let v = clamp((z + WORLD_HALF) / CELL_SIZE, 0, GRID_CELLS - 0.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  u -= i;
  v -= j;
  const topLeft = heights[j * ROW + i]!;
  const topRight = heights[j * ROW + i + 1]!;
  const bottomLeft = heights[(j + 1) * ROW + i]!;
  const bottomRight = heights[(j + 1) * ROW + i + 1]!;
  return u + v < 1
    ? topLeft + (topRight - topLeft) * u + (bottomLeft - topLeft) * v
    : bottomRight + (bottomLeft - bottomRight) * (1 - u) + (topRight - bottomRight) * (1 - v);
}

/** Мелкая рябь цвета земли, 0…1. */
export const groundGrain = (x: number, y: number): number => hash2(x, y);
