import { PLOT_MIN_TREES, PLOT_SIZE, SAPLING_WORTH, THIN, WASTE } from '../../data/woods.ts';
import { clamp, lerp, smoothstep } from '../core/math.ts';
import { trees, type Tree } from './forest.ts';
import { WORLD_HALF } from './terrain.ts';

/** Здоровье леса по участкам: сколько деревьев стоит из тех, что росли здесь сначала. */

export const PLOTS = Math.ceil((WORLD_HALF * 2) / PLOT_SIZE);
/** Ширина квадрата, который покрывают участки, м. Чуть больше карты. */
export const PLOTS_WIDTH = PLOTS * PLOT_SIZE;

const total = new Uint16Array(PLOTS * PLOTS);
const alive = new Float32Array(PLOTS * PLOTS);
/** Насколько участок похож на пустошь, 0…1. goal меняется сразу, shown плавно: по нему красится земля. */
const goal = new Float32Array(PLOTS * PLOTS);
export const shown = new Float32Array(PLOTS * PLOTS);
/** Растёт, когда изменился вид земли. */
export const wasteland = { version: 0, count: 0 };

const index = (v: number): number => clamp(Math.floor((v + WORLD_HALF) / PLOT_SIZE), 0, PLOTS - 1);
export const plotAt = (x: number, z: number): number => index(z) * PLOTS + index(x);

for (const tree of trees) total[plotAt(tree.x, tree.z)]!++;

const worth = ({ state }: Tree): number => (state === 'down' ? 0 : state === 'sapling' ? SAPLING_WORTH : 1);

/** Пересчитывает участки после рубки, посадки или роста. */
export function countPlots(): void {
  alive.fill(0);
  for (const tree of trees) alive[plotAt(tree.x, tree.z)]! += worth(tree);
  wasteland.count = 0;
  for (let i = 0; i < goal.length; i++) {
    const many = total[i]! >= PLOT_MIN_TREES;
    goal[i] = many ? 1 - smoothstep(WASTE, THIN, alive[i]! / total[i]!) : 0;
    if (goal[i]! > 0.5) wasteland.count++;
  }
}

/** Доля живого леса на участке, 0…1. */
export const plotHealth = (plot: number): number => (total[plot] ? alive[plot]! / total[plot]! : 1);
export const isWaste = (x: number, z: number): boolean => goal[plotAt(x, z)]! > 0.5;

/** Плавная пустошь в точке: соседние участки перетекают друг в друга. */
export function wasteAt(x: number, z: number): number {
  const u = clamp((x + WORLD_HALF) / PLOT_SIZE - 0.5, 0, PLOTS - 1.001);
  const v = clamp((z + WORLD_HALF) / PLOT_SIZE - 0.5, 0, PLOTS - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const at = (di: number, dj: number): number => shown[(j + dj) * PLOTS + i + di]!;
  return lerp(lerp(at(0, 0), at(1, 0), u - i), lerp(at(0, 1), at(1, 1), u - i), v - j);
}

/** Земля сохнет и зеленеет за несколько секунд. instant нужен при загрузке игры. */
export function fadePlots(dt: number, instant = false): void {
  let changed = false;
  for (let i = 0; i < goal.length; i++) {
    const gap = goal[i]! - shown[i]!;
    if (Math.abs(gap) < 0.002) continue;
    shown[i] = instant || Math.abs(gap) < 0.02 ? goal[i]! : shown[i]! + gap * Math.min(1, dt * 0.35);
    changed = true;
  }
  if (changed) wasteland.version++;
}
