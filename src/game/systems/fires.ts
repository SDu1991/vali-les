import { newId, removeItem, world, type Campfire } from '../../store/worldStore.ts';
import { player } from './player.ts';

/** Все горящие костры: вечный во дворе и те, что игрок развёл в лесу. */

export const yardFire: Campfire = { id: newId(), x: 0, y: 0, z: 0, size: 1, fuel: Infinity };

export const allFires = (): Campfire[] => [yardFire, ...world().campfires];

export function nearestFire(x: number, z: number): { fire: Campfire; distance: number } {
  let fire = yardFire;
  let distance = Math.hypot(x, z);
  for (const other of world().campfires) {
    const d = Math.hypot(other.x - x, other.z - z);
    if (d < distance) {
      fire = other;
      distance = d;
    }
  }
  return { fire, distance };
}

/** Насколько ярко горит костёр, 0…1: догорая, он плавно слабеет. */
export const fireStrength = (fire: Campfire): number => Math.min(1, Math.max(0, fire.fuel / 25));

export function updateFires(dt: number): void {
  for (const fire of world().campfires) {
    fire.fuel -= dt;
    if (fire.fuel > -40) continue;
    removeItem('campfires', fire);
    for (const roast of world().roasts) if (roast.fire === fire) removeItem('roasts', roast);
  }
}

export const distanceToFire = (): number => {
  const { fire, distance } = nearestFire(player.x, player.z);
  return fire.fuel > 0 ? distance : 99;
};
