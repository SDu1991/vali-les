import { RIVERS } from '../../data/waters.ts';
import { riverLines, waterDepth } from './terrain.ts';

/** Столько точек русла вперёд и назад усредняем. Между точками 2.5 м. */
const SMOOTH = 8;

/** Куда течёт река в точке: направление и мягкое притяжение к середине русла. null, если реки тут нет. */
export function riverFlowAt(x: number, z: number): { x: number; z: number } | null {
  if (waterDepth(x, z) < 0.08) return null;
  let best: { x: number; z: number } | null = null;
  let nearest = Infinity;
  riverLines.forEach((line, r) => {
    const reach = RIVERS[r]!.half + 1.5;
    for (let i = 0; i < line.length - 1; i++) {
      const point = line[i]!;
      const distance = Math.hypot(point.x - x, point.z - z);
      if (distance > reach || distance >= nearest) continue;
      nearest = distance;
      // На изломах русла соседние точки идут чуть назад, поэтому направление берём по длинному отрезку.
      const from = line[Math.max(0, i - SMOOTH)]!;
      const to = line[Math.min(line.length - 1, i + SMOOTH)]!;
      const length = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      best = {
        x: (to.x - from.x) / length + (point.x - x) * 0.06,
        z: (to.z - from.z) / length + (point.z - z) * 0.06,
      };
    }
  });
  return best;
}
