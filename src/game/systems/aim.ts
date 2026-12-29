import { clamp } from '../core/math.ts';
import type { Part } from '../world/structures.ts';
import { forEachTreeNear, isStanding, type Tree } from '../world/forest.ts';
import { world, type CutMark, type LyingTrunk } from '../../store/worldStore.ts';
import { animals, type Animal } from './animals.ts';
import { aimAtPart } from './destruction.ts';
import { eyePosition, lookDirection } from './player.ts';

/** На что смотрит лесоруб: стоящее дерево, зверь или место распила на лежащем стволе. */
export type Target =
  | { kind: 'tree'; species: number; tree: Tree; height: number; angle: number }
  | { kind: 'mark'; species: number; trunk: LyingTrunk; mark: CutMark }
  | { kind: 'animal'; animal: Animal }
  | { kind: 'part'; part: Part };

export function findTarget(isSaw: boolean): Target | null {
  const eye = eyePosition();
  const dir = lookDirection();
  const flat = Math.hypot(dir.x, dir.z) || 1e-4;
  const reach = isSaw ? 3.1 : 2.9;
  let best: Target | null = null;
  let bestDistance = 9;

  forEachTreeNear(eye.x, eye.z, 6, (tree) => {
    if (!isStanding(tree)) return;
    const ox = eye.x - tree.x;
    const oz = eye.z - tree.z;
    const r = tree.radius * 1.12;

    // Луч взгляда против цилиндра ствола: обычное квадратное уравнение.
    const a = flat * flat;
    const b = ox * dir.x + oz * dir.z;
    const c = ox * ox + oz * oz - r * r;
    const discriminant = b * b - a * c;
    if (discriminant > 0) {
      const t = (-b - Math.sqrt(discriminant)) / a;
      const y = eye.y + dir.y * t - tree.y;
      if (t > 0 && y > -0.3 && y < 5 && t * flat <= reach) {
        if (t < bestDistance) {
          bestDistance = t;
          best = {
            kind: 'tree', species: tree.species, tree, height: clamp(y, 0.4, 1.85),
            angle: Math.atan2(oz + dir.z * t, ox + dir.x * t),
          };
        }
        return;
      }
    }

    // Промахнулись чуть-чуть, но стоим вплотную: помогаем прицелиться.
    const distance = Math.hypot(ox, oz);
    const gap = distance - tree.radius;
    if (gap >= 2.2 || gap + 0.9 >= bestDistance || dir.y <= -0.75) return;
    const facing = (-ox * dir.x - oz * dir.z) / (distance * flat);
    const allowed = Math.min(0.8, 0.2 + Math.atan2(tree.radius + 0.35, distance));
    if (facing > Math.cos(allowed)) {
      bestDistance = gap + 0.9;
      best = {
        kind: 'tree', species: tree.species, tree,
        height: clamp(eye.y + dir.y * gap - tree.y, 0.7, 1.4), angle: Math.atan2(oz, ox),
      };
    }
  });

  for (const animal of animals) {
    if (!animal.active || animal.mood === 'dead' || !animal.kind.health) continue;
    // Зверь это шар на уровне груди. Он вёртлый, поэтому целиться помогаем.
    const { radius } = animal.kind;
    const dx = animal.x - eye.x;
    const dy = animal.y + radius * 1.3 - eye.y;
    const dz = animal.z - eye.z;
    const along = dx * dir.x + dy * dir.y + dz * dir.z;
    if (along < 0 || along - radius > reach + 0.5) continue;
    const gap = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
    // Зверь важнее дерева за ним, поэтому считаем его чуть ближе.
    if (gap < radius + 0.55 && along - radius - 0.6 < bestDistance) {
      bestDistance = along - radius - 0.6;
      best = { kind: 'animal', animal };
    }
  }

  for (const trunk of world().trunks) {
    // Кратчайшее расстояние между лучом взгляда и осью лежащего ствола.
    const u = trunk.direction;
    const w = eye.clone().sub(trunk.origin);
    const b = dir.dot(u);
    const d = w.dot(dir);
    const e = w.dot(u);
    const denominator = 1 - b * b;
    let alongLook = denominator > 1e-3 ? (b * e - d) / denominator : 0;
    const alongTrunk = clamp(e + b * alongLook, -0.2, trunk.length + 0.2);
    const point = trunk.origin.clone().addScaledVector(u, alongTrunk);
    alongLook = Math.max(0, point.clone().sub(eye).dot(dir));
    const gap = eye.clone().addScaledVector(dir, alongLook).distanceTo(point) - trunk.radius;
    const distance = alongLook - trunk.radius + (gap > 0 ? 0.6 : 0);
    if (gap >= 0.45 || alongLook >= 4.4 + trunk.radius || distance >= bestDistance) continue;

    const nearest = trunk.marks
      .filter((mark) => !mark.done)
      .sort((m, n) => Math.abs(m.at - alongTrunk) - Math.abs(n.at - alongTrunk))[0];
    if (nearest) {
      bestDistance = alongLook - trunk.radius;
      best = { kind: 'mark', species: trunk.species, trunk, mark: nearest };
    }
  }

  // Постройки и мебель: их выбираем, если ничего важнее ближе нет.
  const aimed = aimAtPart(eye, dir, reach);
  if (aimed && aimed.distance < bestDistance) return { kind: 'part', part: aimed.part };
  return best;
}
