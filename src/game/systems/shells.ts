import { FINDS, type Find } from '../../data/finds.ts';
import { euro } from '../../format.ts';
import { showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { WATER_CELL, waterPlantAt, type WaterPlant } from '../world/waterPlants.ts';
import { player } from './player.ts';
import { commit, session } from './session.ts';
import { swim } from './swimming.ts';

/** Ракушки на дне: ради них и стоит нырять. */

const PEARLS = FINDS.flatMap((find: Find, i) => (find.place === 'water' ? [i] : []));
/** Через сколько суток ракушка вырастает снова. */
const REGROW = 3;

export const isShellTaken = (key: number): boolean => {
  const day = session.save.shells[key];
  return day !== undefined && session.save.days - day < REGROW;
};

export function nearestShell(): { shell: WaterPlant; distance: number } | null {
  if (!swim.active) return null;
  const column = Math.floor(player.x / WATER_CELL);
  const row = Math.floor(player.z / WATER_CELL);
  let best: { shell: WaterPlant; distance: number } | null = null;
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const plant = waterPlantAt(column + i, row + j);
      if (plant?.name !== 'shell' || isShellTaken(plant.key)) continue;
      const distance = Math.hypot(plant.x - player.x, plant.y - player.y - 0.9, plant.z - player.z);
      if (distance < 2.5 && distance < (best?.distance ?? Infinity)) best = { shell: plant, distance };
    }
  }
  return best;
}

export function openShell(shell: WaterPlant): void {
  const { save } = session;
  save.shells[shell.key] = save.days;
  sounds.squish();
  // В половине ракушек пусто. Чёрная жемчужина попадается редко.
  const roll = Math.random();
  const find = roll < 0.07 ? PEARLS[1]! : roll < 0.55 ? PEARLS[0]! : null;
  if (find === null) showToast('Пусто. Ракушка закрылась и обиделась');
  else {
    save.finds[find] = (save.finds[find] ?? 0) + 1;
    save.pocketFinds.push(find);
    sounds.find();
    const { name, price, description } = FINDS[find]!;
    showToast(`${name}, ${euro(price)}. ${description}`, 'good');
  }
  commit();
}
