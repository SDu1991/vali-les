import { Quaternion, Vector3 } from 'three';
import { clothes, type ClothesId } from '../../data/clothes.ts';
import { RIFLE } from '../../data/rifle.ts';
import { FINDS } from '../../data/finds.ts';
import { BAGS, GEAR, VEHICLES, WHEELBARROW_CAPACITY, type Gear, type GearId } from '../../data/gear.ts';
import { SP, SPECIES } from '../../data/species.ts';
import { supply, type SupplyId } from '../../data/survival.ts';
import { AXES, SAWS } from '../../data/tools.ts';
import { RODS } from '../../data/fishing.ts';
import { ZONES } from '../../data/zones.ts';
import { euro } from '../../format.ts';
import { showToast } from '../../store/gameStore.ts';
import { addToCargo, cargoWeight, type Cargo, type Order, type SaveData } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { pick, randomRange } from '../core/math.ts';
import { getSaleLog } from '../models/logModels.ts';
import { CART_SPOT, YARD } from '../world/yard.ts';
import { dogKind, type DogId } from '../../data/dogs.ts';
import { adoptDog } from './dog.ts';
import { trophyValue } from './legends.ts';
import { catchValue } from './fishing.ts';
import { launch } from './logs.ts';
import { burst } from './particles.ts';
import { player } from './player.ts';
import { isTrailerAtSawmill, parkQuad, quad, trailerCapacity } from './quad.ts';
import { commit, currentSaw, currentTool, hasArtifact, session } from './session.ts';
import { refreshHands } from './toolUse.ts';
import { priceFactor } from './woods.ts';
import { cart, isCartAtSawmill, parkCart } from './wheelbarrow.ts';
import { heroSays } from './voice.ts';

/** Деньги: продажа, заказы, покупки и заправка. */

/** Сколько ещё секунд быстро крутится диск пилорамы после продажи. */
export const sawmill = { spin: 0 };

/** Стоимость всего, что можно продать прямо сейчас. */
export function saleValue(): number {
  const { inventory, trailer, barrow, pocketFinds } = session.save;
  const factor = priceFactor();
  const cargoValue = (cargo: Cargo): number =>
    Object.values(cargo).reduce((sum, stack) => sum + Math.round(stack.price * factor), 0);
  const total = (
    cargoValue(inventory) +
    (isTrailerAtSawmill() ? cargoValue(trailer) : 0) +
    (isCartAtSawmill() ? cargoValue(barrow) : 0) +
    pocketFinds.reduce((sum, find) => sum + FINDS[find]!.price, 0) +
    catchValue() + trophyValue()
  );
  return Math.round(total * (hasArtifact('horseshoe') ? 1.1 : 1));
}

export function sellAll(): void {
  const { save } = session;
  const value = saleValue();
  if (!value) return;
  const useTrailer = isTrailerAtSawmill();
  let bonus = 0;
  let launched = 0;

  const sellCargo = (cargo: Cargo, from: Vector3): void => {
    for (const [key, stack] of Object.entries(cargo)) {
      const species = Number(key);
      save.stats.sold += stack.count;
      bonus += deliverToOrders(species, stack.count);
      // Показываем не больше 20 летящих брёвен, даже если продали 100.
      for (let i = 0; i < stack.count && launched < 20; i++, launched++) {
        launchSaleLog(species, from, launched);
      }
    }
  };
  const front = new Vector3(
    player.x - Math.sin(player.yaw) * 0.7, player.y + 1.1, player.z - Math.cos(player.yaw) * 0.7,
  );
  sellCargo(save.inventory, front);
  save.inventory = {};
  if (useTrailer) {
    sellCargo(save.trailer, new Vector3(quad.trailer.x, 1.4, quad.trailer.z));
    save.trailer = {};
  }
  if (isCartAtSawmill()) {
    sellCargo(save.barrow, new Vector3(cart.x, cart.pose.y + 0.9, cart.z));
    save.barrow = {};
  }
  save.pocketFinds = [];
  save.fish = {};
  save.trophies = [];
  save.money += value + bonus;
  save.stats.earned += value + bonus;
  save.orders = save.orders.filter((order) => order.delivered < order.need);
  fillOrders(save);

  sawmill.spin = 1.2 + launched * 0.08;
  sounds.sawmill(sawmill.spin);
  if (bonus) heroSays('order');
  else if (value >= 300) heroSays('bigSale');
  showToast(`Продано на ${euro(value)}`, 'good');
  commit();
}

function launchSaleLog(species: number, from: Vector3, index: number): void {
  const table = new Vector3(YARD.sawmill.x + 0.6, 1.4, YARD.sawmill.z);
  launch({
    geometry: getSaleLog(species), sharedGeometry: true, quaternion: new Quaternion(),
    from, target: () => table, delay: index * 0.075, duration: 0.45,
    onArrive: () => {
      sounds.coin(index);
      burst(table.x, table.y + 0.1, table.z, {
        count: 5, color: SPECIES[species]!.woodColor, size: 0.04, speed: 2.4, life: 0.7,
      });
    },
  });
}

/** Засчитывает брёвна в заказы и возвращает премию. */
function deliverToOrders(species: number, count: number): number {
  let bonus = 0;
  for (const order of session.save.orders) {
    if (order.species !== species || order.delivered >= order.need) continue;
    order.delivered += count;
    if (order.delivered >= order.need) {
      bonus += order.bonus;
      const name = SPECIES[species]!.name.toLowerCase();
      showToast(`Заказ выполнен: ${name}, премия ${euro(order.bonus)}`, 'good');
    }
  }
  return bonus;
}

/** Держит на доске три заказа. Просит только то, что игроку уже по силам. */
export function fillOrders(save: SaveData): void {
  while (save.orders.length < 3) save.orders.push(createOrder(save));
}

function createOrder(save: SaveData): Order {
  const isFree = (species: number): boolean => !save.orders.some((o) => o.species === species);
  const available = ZONES
    .filter((_, zone) => save.seenZones[zone])
    .flatMap((zone) => zone.mix.map(([species]) => species))
    .filter((species) => SPECIES[species]!.minTier <= currentTool().tier + 1 && isFree(species));
  const fallback = [SP.pine, SP.spruce, SP.maple, SP.birch].filter(isFree);
  const species = pick(available.length ? available : fallback);
  const rare = species === SP.sequoia || species === SP.bogOak;
  const need = Math.floor(rare ? randomRange(3, 6) : randomRange(5, 12));
  const bonus = Math.round((need * SPECIES[species]!.logPrice * 0.75) / 5 + 1) * 5;
  return { species, need, delivered: 0, bonus };
}

export type ShopItem =
  | { kind: 'axe' | 'saw' | 'bag' | 'rod'; level: number }
  | { kind: 'gear'; id: GearId }
  | { kind: 'dog'; id: DogId }
  | { kind: 'supply'; id: SupplyId }
  | { kind: 'clothes'; id: ClothesId };

export const findGear = (id: GearId): Gear => [...GEAR, ...VEHICLES].find((g) => g.id === id)!;

export function itemPrice(item: ShopItem): number {
  switch (item.kind) {
    case 'axe': return AXES[item.level]!.price;
    case 'saw': return SAWS[item.level - 1]!.price;
    case 'bag': return BAGS[item.level]!.price;
    case 'rod': return RODS[item.level - 1]!.price;
    case 'gear': return findGear(item.id).price;
    case 'dog': return dogKind(item.id).price;
    case 'supply': return supply(item.id).price!;
    case 'clothes': return clothes(item.id).price!;
  }
}

/** Покупка в лавке. Возвращает false, если денег не хватило. */
export function buy(item: ShopItem): boolean {
  const { save } = session;
  const price = itemPrice(item);
  if (save.money < price) return false;
  save.money -= price;
  sounds.buy();
  if (item.kind === 'supply') {
    save.supplies[item.id] = (save.supplies[item.id] ?? 0) + (supply(item.id).pack ?? 1);
    commit();
    return true; // Инструмент в руках не изменился.
  }
  switch (item.kind) {
    case 'clothes':
      save.clothes[item.id] = true;
      save.worn[clothes(item.id).slot] = item.id;
      break;
    case 'axe':
      save.axe = item.level;
      save.sharpness = 100;
      save.tool = 'axe';
      break;
    case 'saw':
      save.saw = item.level;
      save.fuel = currentSaw()!.tank;
      save.tool = 'saw';
      showToast('Пила твоя! Q меняет топор и пилу, заправка на колонке', 'good');
      break;
    case 'dog':
      adoptDog(item.id);
      showToast('Собака теперь ходит с тобой. Мясо и бинты ей тоже пригодятся', 'good');
      break;
    case 'bag':
      save.bag = item.level;
      break;
    case 'rod':
      if (!save.rod) addStarterBait(save);
      save.rod = item.level;
      save.tool = 'rod';
      showToast('Держи кнопку удара и отпусти, чтобы забросить. R меняет наживку', 'good');
      break;
    case 'gear':
      save.gear[item.id] = true;
      if (item.id === 'rifle') {
        save.tool = 'rifle';
        save.chambers = RIFLE.barrels;
        save.supplies.cartridges = (save.supplies.cartridges ?? 0) + 6;
        showToast('Ружьё твоё! Прицел: правая кнопка, R: перезарядить, Q: сменить', 'good');
      }
      if (item.id === 'canister') save.canisterFull = true;
      if (item.id === 'wheelbarrow') {
        parkCart(CART_SPOT.x, CART_SPOT.z, CART_SPOT.yaw);
        showToast('Тачка ждёт перед лавкой. Подойди и возьми за ручки', 'good');
      }
      if (item.id === 'quad') {
        parkQuad(13, 12, Math.PI);
        showToast('Квадроцикл стоит у колонки', 'good');
      }
      if (item.id === 'bigTrailer') parkQuad(quad.x, quad.z, quad.yaw);
      break;
  }
  refreshHands();
  commit();
  return true;
}

/** С первой удочкой Степаныч даёт горсть червей. */
function addStarterBait(save: SaveData): void {
  save.supplies.earthworm = (save.supplies.earthworm ?? 0) + 10;
  save.bait = 'earthworm';
}

/** Цена полной заправки вместе с канистрой. */
export function refillPrice(): number {
  const { fuel, gear, canisterFull } = session.save;
  const saw = currentSaw();
  if (!saw) return 0;
  const tank = Math.ceil(saw.refillPrice * (1 - fuel / saw.tank));
  return tank + (gear.canister && !canisterFull ? saw.refillPrice : 0);
}

export function refill(): void {
  const { save } = session;
  const saw = currentSaw();
  if (!saw) return;
  const price = refillPrice();
  if (save.money >= price) {
    save.money -= price;
    save.fuel = saw.tank;
    if (save.gear.canister) save.canisterFull = true;
    sounds.pour();
    showToast('Полный бак');
  } else if (save.money > 0) {
    save.fuel = Math.min(saw.tank, save.fuel + (saw.tank * save.money) / saw.refillPrice);
    save.money = 0;
    sounds.pour();
    showToast('Залил, на сколько хватило');
  } else {
    showToast('Нет денег на бензин. Топор всегда с тобой', 'warn');
  }
  commit();
}

/** Перекладывает брёвна из рук, пока хватает места. */
function unloadInto(target: Cargo, capacity: number): void {
  const { inventory } = session.save;
  for (const [key, stack] of Object.entries(inventory)) {
    const species = Number(key);
    const weight = stack.weight / stack.count;
    const price = stack.price / stack.count;
    while (stack.count > 0 && cargoWeight(target) + weight <= capacity) {
      addToCargo(target, species, weight, price);
      stack.count--;
      stack.weight -= weight;
      stack.price -= price;
    }
    if (stack.count === 0) delete inventory[species];
  }
  sounds.log();
  commit();
}

export const moveToTrailer = (): void => unloadInto(session.save.trailer, trailerCapacity());
export const moveToCart = (): void => unloadInto(session.save.barrow, WHEELBARROW_CAPACITY);
