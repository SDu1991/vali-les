import { euro } from '../../format.ts';
import { showToast } from '../../store/gameStore.ts';
import { cargoCount } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { YARD } from '../world/yard.ts';
import { daylight } from './daylight.ts';
import { moveToTrailer, refill, refillPrice, saleValue, sellAll } from './economy.ts';
import { openDialog } from './game.ts';
import { player } from './player.ts';
import { dismountQuad, isTrailerAtSawmill, mountQuad, quad, trailerFreeSpace } from './quad.ts';
import { commit, session } from './session.ts';

/** Действие, доступное по клавише E или большой кнопке на экране. */
export interface Action {
  label: string;
  /** Из нескольких действий показываем ближайшее. */
  distance: number;
  run: () => void;
}

const distanceTo = (x: number, z: number): number => Math.hypot(player.x - x, player.z - z);

export function findAction(): Action | null {
  const actions = quad.riding ? ridingActions() : walkingActions();
  return actions.sort((a, b) => a.distance - b.distance)[0] ?? null;
}

function ridingActions(): Action[] {
  if (Math.abs(quad.speed) > 3) return [];
  const { trailer, inventory } = session.save;
  const actions: Action[] = [
    { label: 'Слезть с квадроцикла', distance: 2, run: dismountQuad },
  ];
  if (isTrailerAtSawmill() && cargoCount(trailer) + cargoCount(inventory) > 0) {
    actions.push({ label: `Продать всё: ${euro(saleValue())}`, distance: 1, run: sellAll });
  }
  return actions;
}

function walkingActions(): Action[] {
  const { save } = session;
  const actions: Action[] = [];
  const near = (x: number, z: number, radius: number, label: string, run: () => void): void => {
    const distance = distanceTo(x, z);
    if (distance < radius) actions.push({ label, distance, run });
  };

  const value = saleValue();
  if (value) near(YARD.sawmill.x, YARD.sawmill.z + 3.5, 5.2, `Продать всё: ${euro(value)}`, sellAll);
  near(YARD.shop.x, YARD.shop.z + 4.5, 4.4, 'Открыть лавку', () => openDialog('shop'));
  near(YARD.orders.x, YARD.orders.z + 1.2, 2.4, 'Посмотреть заказы', () => openDialog('orders'));
  if (save.sharpness < 100) {
    near(YARD.grindstone.x, YARD.grindstone.z + 0.5, 2.6, 'Наточить топор', () => {
      save.sharpness = 100;
      sounds.grind();
      showToast('Топор острый');
      commit();
    });
  }
  const price = refillPrice();
  if (price > 0) near(YARD.fuel.x, YARD.fuel.z + 1.5, 4, `Заправиться: ${euro(price)}`, refill);
  if (daylight.night > 0.3) {
    near(YARD.cabin.x + 4, YARD.cabin.z + 1, 2.8, 'Поспать до утра', () => {
      save.dayTime = 0.03;
      sounds.bird();
      showToast('Доброе утро!');
      commit();
    });
  }
  if (save.gear.quad) {
    const { x, z } = quad.trailer;
    if (cargoCount(save.inventory) && trailerFreeSpace() > 0) {
      near(x, z, 3.6, 'Сложить в прицеп', moveToTrailer);
      // Перекладывание важнее, чем посадка за руль.
      const last = actions.at(-1);
      if (last?.run === moveToTrailer) last.distance -= 0.6;
    }
    const distance = Math.min(distanceTo(quad.x, quad.z), distanceTo(x, z) + 0.4);
    if (distance < 2.8) actions.push({ label: 'Сесть на квадроцикл', distance, run: mountQuad });
  }
  return actions;
}
