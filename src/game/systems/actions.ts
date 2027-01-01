import { euro } from '../../format.ts';
import { showToast } from '../../store/gameStore.ts';
import { worm } from '../../data/worms.ts';
import { WHEELBARROW_CAPACITY } from '../../data/gear.ts';
import { cargoCount, cargoWeight } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { nearestForage } from '../world/undergrowth.ts';
import { YARD } from '../world/yard.ts';
import {
  climbing, nearestBed, nearestContainer, nearestDoor, nearestLadder, search, startClimbing, toggleDoor,
} from './buildings.ts';
import { moveToCart, moveToTrailer, refill, refillPrice, saleValue, sellAll } from './economy.ts';
import { openDialog } from './game.ts';
import { nearestFire } from './fires.ts';
import { canLightTorch, catchWorm, cave, lightTorch, nearestWorm } from './caves.ts';
import { player, waterUnder } from './player.ts';
import { dismountQuad, isTrailerAtSawmill, mountQuad, quad, trailerFreeSpace } from './quad.ts';
import { canSleep, canUseBag, rest, sleepInBag, sleepInBed, sleepLabel } from './sleep.ts';
import { dogAction } from './dog.ts';
import { fishing } from './fishing.ts';
import { nearestShell, openShell } from './shells.ts';
import { swim } from './swimming.ts';
import { commit, session } from './session.ts';
import {
  boilFlask, canRoast, countOf, drinkFromWell, feedFire, fillFlask, flaskSize, harvest, putRoast, readyRoast,
  takeRoast,
} from './survival.ts';

import { nearestNeighbour, talkTo } from './neighbours.ts';
import { nearestStump, plantSapling } from './woods.ts';
import { cart, cartFreeSpace, hasCart, releaseCart, takeCart } from './wheelbarrow.ts';

/** Действие, доступное по клавише E или большой кнопке на экране. */
export interface Action {
  label: string;
  /** Из нескольких действий показываем ближайшее. */
  distance: number;
  run: () => void;
}

const distanceTo = (x: number, z: number): number => Math.hypot(player.x - x, player.z - z);

export function findAction(): Action | null {
  if (climbing.ladder || rest.kind) return null;
  if (swim.active) {
    const found = nearestShell();
    return found && { label: 'Открыть ракушку', distance: found.distance, run: () => openShell(found.shell) };
  }
  if (fishing.stage !== 'idle') return null;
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
  // С тачкой впереди вплотную не подойти, поэтому продаём чуть издалека.
  if (value) near(YARD.sawmill.x, YARD.sawmill.z + 3.5, cart.held ? 8 : 5.2, `Продать всё: ${euro(value)}`, sellAll);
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
  const pet = dogAction();
  if (pet) actions.push(pet);
  const friend = nearestNeighbour();
  if (friend) {
    const { id, name } = friend.neighbour;
    actions.push({ label: `Поговорить: ${name}`, distance: friend.distance - 1.5, run: () => talkTo(id, () => openDialog('talk')) });
  }
  const stump = !cart.held && countOf('sapling') ? nearestStump() : null;
  if (stump) {
    actions.push({
      label: `Посадить саженец (${countOf('sapling')})`, distance: stump.distance, run: () => plantSapling(stump.stump),
    });
  }
  fireActions(actions);
  if (!cart.held) buildingActions(actions);
  // Руки заняты ручками: ягоды подождут.
  if (!cart.held) wildActions(actions);
  cartActions(actions);
  if (save.gear.quad) {
    const { x, z } = quad.trailer;
    if (cargoCount(save.inventory) && trailerFreeSpace() > 0) {
      near(x, z, 3.6, 'Сложить в прицеп', moveToTrailer);
      // Перекладывание важнее, чем посадка за руль.
      const last = actions.at(-1);
      if (last?.run === moveToTrailer) last.distance -= 0.6;
    }
    const distance = Math.min(distanceTo(quad.x, quad.z), distanceTo(x, z) + 0.4);
    if (distance < 2.8) actions.push({ label: 'Сесть на квадроцикл', distance, run() {
      releaseCart();
      mountQuad();
    } });
  }
  return actions;
}

/** Двери, лестницы, сундуки и кровати. */
function buildingActions(actions: Action[]): void {
  const door = nearestDoor();
  if (door) {
    actions.push({ label: door.door.goal ? 'Закрыть дверь' : 'Открыть дверь', distance: door.distance + 0.3, run: () => toggleDoor(door.door) });
  }
  const ladder = nearestLadder();
  if (ladder) {
    actions.push({
      label: ladder.up ? 'Подняться' : 'Спуститься', distance: ladder.distance + 0.2,
      run: () => startClimbing(ladder.ladder, ladder.up),
    });
  }
  const box = nearestContainer();
  if (box) {
    const { container } = box;
    actions.push({ label: `Обыскать: ${container.name.toLowerCase()}`, distance: box.distance - 0.3, run: () => search(container) });
  }
  const bed = canSleep() ? nearestBed() : null;
  if (bed) actions.push({ label: sleepLabel(), distance: bed.distance - 0.4, run: () => sleepInBed(bed.bed) });
  else if (canUseBag()) actions.push({ label: `${sleepLabel()} в спальнике`, distance: 2.2, run: sleepInBag });
}

/** Ручная тачка: взять, поставить, сложить в неё брёвна из рук. */
function cartActions(actions: Action[]): void {
  if (!hasCart()) return;
  if (cart.held) {
    actions.push({ label: 'Поставить тачку', distance: 9, run: releaseCart });
    return;
  }
  const distance = distanceTo(cart.x, cart.z);
  if (distance > 2.6) return;
  const { inventory, barrow } = session.save;
  if (cargoCount(inventory) && cartFreeSpace() > 8) {
    actions.push({ label: 'Сложить в тачку', distance: distance - 1.2, run: moveToCart });
  }
  const weight = cargoWeight(barrow);
  actions.push({
    label: weight ? `Взять тачку: ${weight} из ${WHEELBARROW_CAPACITY} кг` : 'Взять тачку', distance: distance - 0.6, run: takeCart,
  });
}

/** Готовка и дрова у ближайшего костра. */
function fireActions(actions: Action[]): void {
  const { save } = session;
  const { fire, distance } = nearestFire(player.x, player.z);
  if (distance > 3.2) return;
  const add = (label: string, order: number, run: () => void): void => {
    actions.push({ label, distance: distance * 0.1 + order, run });
  };
  const roast = readyRoast(fire);
  if (roast) add(roast.what === 'rawFish' ? 'Снять рыбу с огня' : 'Снять мясо с огня', 0.1, () => takeRoast(roast));
  if (fire.fuel > 0) {
    if (canRoast(fire)) add(countOf('rawFish') ? `Пожарить рыбу (${countOf('rawFish')})` : `Пожарить мясо (${countOf('rawMeat')})`, 0.4, () => putRoast(fire));
    if (save.flask.dirty && save.flask.sips) add('Вскипятить воду', 0.6, boilFlask);
  }
  if (countOf('stick') && fire.fuel < 90 && fire.fuel > -30) add('Подбросить веток', 0.8, () => feedFire(fire));
}

const FORAGE_LABELS: Record<string, string> = {
  berries: 'Собрать ягоды', mushrooms: 'Сорвать грибы', toadstools: 'Сорвать мухомор', sticks: 'Подобрать ветки',
};

/** Вода и дары леса. */
function wildActions(actions: Action[]): void {
  const { survival, flask, vitals } = session.save;
  if (survival) {
    const toWell = distanceTo(YARD.well.x, YARD.well.z);
    if (toWell < 2.7 && (vitals.water < 95 || flask.sips < flaskSize() || flask.dirty)) {
      actions.push({ label: 'Напиться и набрать воды', distance: toWell, run: drinkFromWell });
    }
    if (waterUnder(player.x, player.y, player.z) > -0.06 && flask.sips < flaskSize()) {
      actions.push({ label: 'Набрать воды во флягу', distance: 2.4, run: () => fillFlask(false) });
    }
  }
  if (canLightTorch()) actions.push({ label: 'Зажечь факел', distance: 1.6, run: lightTorch });
  const crawler = nearestWorm();
  if (crawler) {
    const { spot, distance } = crawler;
    const known = session.save.worms[spot.worm];
    actions.push({ label: known ? `Поймать: ${worm(spot.worm).name.toLowerCase()}` : 'Поймать червяка', distance: distance + 0.4, run: () => catchWorm(spot) });
  }
  const plant = cave.inside ? null : nearestForage(player.x, player.z, 2);
  if (plant) {
    const distance = Math.hypot(plant.x - player.x, plant.z - player.z);
    actions.push({ label: FORAGE_LABELS[plant.name]!, distance: distance + 0.8, run: () => harvest(plant) });
  }
}
