import { CAVE_LAKE, CAVE_LINKS, CAVE_MOUTHS, CAVE_NODES, type CaveNode } from '../../data/caves.ts';
import { clamp, noise3, smoothstep } from '../core/math.ts';
import { groundHeight } from './terrain.ts';

/**
 * Форма пещер. Одна функция отвечает на вопрос «сколько метров до стены»:
 * по ней строится сетка в scene/Caves.tsx и по ней же ходит игрок, поэтому стены всегда там, где их видно.
 * Без Three.js, как и terrain.ts.
 */

/** Ход: отрезок с радиусом на каждом конце. */
export interface Tunnel {
  a: CaveNode;
  b: CaveNode;
  /** Насколько неровные стены: у входа гладко, чтобы совпасть с вырезом в склоне. */
  rough: number;
}

/** Пол срезает нижнюю часть хода на этой доле радиуса. */
export const FLOOR_SHARE = 0.68;

export interface Mouth {
  name: string;
  /** Площадка перед входом. */
  x: number;
  y: number;
  z: number;
  into: number;
  /** Гладкий ход сквозь склон. */
  tunnel: Tunnel;
}

const MOUTH_RADIUS = 2.45;
/** Ход начинается немного впереди площадки, м. */
const MOUTH_START = 3.4;

export const mouths: Mouth[] = CAVE_MOUTHS.map(({ name, x, z, into, leads }) => {
  const y = groundHeight(x, z);
  // Пол у входа чуть ниже земли, чтобы поверхности не спорили.
  const center = y - 0.04 + MOUTH_RADIUS * FLOOR_SHARE;
  const a = { x: x + Math.sin(into) * MOUTH_START, y: center, z: z + Math.cos(into) * MOUTH_START, r: MOUTH_RADIUS };
  return { name, x, y, z, into, tunnel: { a, b: CAVE_NODES[leads]!, rough: 0 } };
});

export const tunnels: Tunnel[] = [
  ...mouths.map((mouth) => mouth.tunnel),
  ...CAVE_LINKS.map(([a, b]) => ({ a: CAVE_NODES[a]!, b: CAVE_NODES[b]!, rough: 1 })),
];

/** Клетки 16 × 16 м: какие ходы рядом. Остальная карта не тратит на пещеры ни одной проверки. */
const CELL = 16;
const NONE: Tunnel[] = [];
const cells = new Map<number, Tunnel[]>();
const cellKey = (x: number, z: number): number => Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
for (const tunnel of tunnels) {
  const { a, b } = tunnel;
  const reach = Math.max(a.r, b.r) + 5;
  for (let i = Math.floor((Math.min(a.x, b.x) - reach) / CELL); i <= Math.floor((Math.max(a.x, b.x) + reach) / CELL); i++) {
    for (let j = Math.floor((Math.min(a.z, b.z) - reach) / CELL); j <= Math.floor((Math.max(a.z, b.z) + reach) / CELL); j++) {
      const key = i * 1000 + j;
      const list = cells.get(key);
      if (list) list.push(tunnel);
      else cells.set(key, [tunnel]);
    }
  }
}
export const tunnelsNear = (x: number, z: number): Tunnel[] => cells.get(cellKey(x, z)) ?? NONE;
export const isNearCaves = (x: number, z: number): boolean => cells.has(cellKey(x, z));

/** Последний посчитанный ход: до его стен и до его пола. Отдельные числа вместо объекта, чтобы не мусорить в памяти. */
let toSide = 0;
let toFloor = 0;

/** Расстояния до гладкого хода: меньше нуля внутри. Та же формула вырезает вход в шейдере земли. */
function measure({ a, b }: Tunnel, x: number, y: number, z: number): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const t = clamp(((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  // К залу ход расширяется только у самого конца.
  const thin = Math.min(a.r, b.r);
  const wide = t < 0.5 ? a.r + (thin - a.r) * smoothstep(0, 0.45, t) : thin + (b.r - thin) * smoothstep(0.55, 1, t);
  const cy = a.y + dy * t;
  toSide = Math.hypot(x - a.x - dx * t, (y - cy) * 1.06, z - a.z - dz * t) - wide;
  toFloor = cy - wide * FLOOR_SHARE - y;
}

/** До ближайшей стены пещеры, м: минус внутри, плюс в камне. Земля и небо здесь не учитываются. */
export function caveDistance(x: number, y: number, z: number): number {
  const near = tunnelsNear(x, z);
  let distance = 99;
  let rough = 1;
  for (const tunnel of near) {
    measure(tunnel, x, y, z);
    distance = Math.min(distance, Math.max(toSide, toFloor));
    if (!tunnel.rough) {
      // Шероховатость нарастает по мере удаления от входа.
      const { a } = tunnel;
      rough = Math.min(rough, smoothstep(9, 18, Math.hypot(x - a.x, y - a.y, z - a.z)));
    }
  }
  if (distance > 3 || distance < -6 || !rough) return distance;
  const bumps = ((noise3(x * 0.42, y * 0.5, z * 0.42) - 0.5) * 1.15 + (noise3(x * 1.3 + 9, y * 1.5, z * 1.3) - 0.5) * 0.4 - 0.12) * rough;
  // Стены бугристые, а пол почти ровный: по нему ходить.
  distance = 99;
  for (const tunnel of near) {
    measure(tunnel, x, y, z);
    distance = Math.min(distance, Math.max(toSide + bumps, toFloor + bumps * 0.3));
  }
  return distance;
}

/** До ближайшей твёрдой поверхности с учётом земли: минус в воздухе, плюс в камне. */
export function solidDistance(x: number, y: number, z: number): number {
  const deep = groundHeight(x, z) - y;
  return deep < -1 ? deep : Math.min(deep, caveDistance(x, y, z));
}

/** Вырезана ли земля в этой точке: здесь вход, и расти тут ничего не может. */
export const isCut = (x: number, z: number, margin = 0.6): boolean =>
  isNearCaves(x, z) && caveDistance(x, groundHeight(x, z) - 0.1, z) < margin;

/** Под землёй ли точка: над головой камень, вокруг пещера. */
export const isUnderground = (x: number, y: number, z: number): boolean =>
  isNearCaves(x, z) && y + 1.2 < groundHeight(x, z) && caveDistance(x, y + 1, z) < 0.8;

/** Пол под ногами: в пещере её дно, снаружи обычная земля. */
export function floorAt(x: number, y: number, z: number): number {
  const top = groundHeight(x, z);
  if (!isNearCaves(x, z)) return top;
  const inside = y + 0.7 < top || caveDistance(x, top - 0.02, z) < 0;
  if (!inside || caveDistance(x, y + 1, z) > 0.6) return top;
  let high = y + 0.9;
  // Если голова уже в камне, поднимаемся не выше пола.
  while (solidDistance(x, high, z) > 0 && high > y - 0.6) high -= 0.1;
  let low = high;
  for (let i = 0; i < 200; i++) {
    low -= 0.22;
    if (solidDistance(x, low, z) > 0) break;
    high = low;
  }
  for (let i = 0; i < 5; i++) {
    const middle = (high + low) / 2;
    if (solidDistance(x, middle, z) > 0) low = middle;
    else high = middle;
  }
  return high;
}

/** Сколько дневного света доходит до точки, 0…1. */
export function dayAt(x: number, y: number, z: number): number {
  let day = 0;
  for (const { tunnel } of mouths) {
    const { a, b } = tunnel;
    const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const along = ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y) + (z - a.z) * (b.z - a.z)) / length;
    const aside = Math.hypot(x - a.x - ((b.x - a.x) / length) * along, z - a.z - ((b.z - a.z) / length) * along);
    day = Math.max(day, (1 - smoothstep(4, 21, along)) * (1 - smoothstep(3, 9, aside)));
  }
  return day;
}

/** Сколько метров до ближайшего входа. */
export const distanceToMouth = (x: number, y: number, z: number): number =>
  Math.min(...mouths.map(({ tunnel: { a } }) => Math.hypot(a.x - x, a.y - y, a.z - z)));

const lake = CAVE_NODES[CAVE_LAKE.node]!;
/** Глубина подземной воды в точке, м. Ноль и меньше: сухо. */
export const caveWaterDepth = (x: number, y: number, z: number): number =>
  y < CAVE_LAKE.level + 1 && Math.hypot(x - lake.x, z - lake.z) < lake.r + 3 ? CAVE_LAKE.level - y : -1;
