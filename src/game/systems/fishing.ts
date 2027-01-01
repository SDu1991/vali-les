import { Quaternion, Vector3 } from 'three';
import { appetite, fishKind, fishPrice, type FishId, type FishKind } from '../../data/fish.ts';
import { BAITS, RODS, type Bait, type BaitId, type Rod } from '../../data/fishing.ts';
import { supply, type SupplyId } from '../../data/survival.ts';
import { WORMS } from '../../data/worms.ts';
import { decimal, euro } from '../../format.ts';
import { showToast } from '../../store/gameStore.ts';
import type { SaveData } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { clock } from '../core/clock.ts';
import { input } from '../core/input.ts';
import { approach, clamp, randomRange } from '../core/math.ts';
import { fishModel } from '../models/fishModels.ts';
import { groundHeight, waterDepth, waterLevelAt } from '../world/terrain.ts';
import { daylight } from './daylight.ts';
import { callFish, fishNear, fishOf, loner, pickWeighted, releaseFish, splashAt, startle, turn, waterAt } from './fish.ts';
import { launch } from './logs.ts';
import { eyePosition, lookDirection, player } from './player.ts';
import { commit, session } from './session.ts';
import { addSupply, countOf, flyToBackpack, spendStamina } from './survival.ts';
import { heroSays } from './voice.ts';

/** Рыбалка: заброс, ожидание, поклёвка, подсечка и вываживание. */

export type FishingStage = 'idle' | 'charge' | 'cast' | 'wait' | 'bite' | 'fight';

export const fishing = {
  stage: 'idle' as FishingStage,
  /** Сила заброса, 0…1. */
  power: 0,
  /** Поплавок в мире. */
  float: new Vector3(),
  velocity: new Vector3(),
  /** На сколько поплавок сейчас утоплен, м. */
  dip: 0,
  /** Трогает ли рыба наживку прямо сейчас: подсекать ещё рано. */
  nibbling: false,
  /** Натяжение лески, 0…1. На единице рвётся. */
  tension: 0,
  distance: 0,
  /** Рыба рвётся в глубину. */
  rushing: false,
  /** Когда был заброс: по нему руки делают взмах. */
  castAt: -9,
  /** Кончик удочки в мире, его находит scene/Hands.tsx. */
  tip: new Vector3(),
};

let timer = 0;
let nibbles = 0;
let strain = 0;
let slack = 0;
let energy = 1;
let side = 0;
let wasDown = false;
let emptyWarned = false;
let hooked: { kind: FishKind; weight: number } | null = null;

export const isRodInHands = (): boolean => session.save.tool === 'rod' && session.save.rod > 0;
export const currentRod = (): Rod => RODS[Math.max(1, session.save.rod) - 1]!;

/* ---------- Наживка ---------- */

const caveWorm = (): SupplyId | undefined => WORMS.find((w) => !w.treasure && countOf(w.id as SupplyId))?.id as SupplyId | undefined;

/** Сколько осталось наживки. null: не тратится. */
export function baitLeft({ id, supply: stock }: Bait, save: SaveData = session.save): number | null {
  if (id === 'lure') return save.rod >= 2 ? null : 0;
  if (id === 'cave') return WORMS.reduce((sum, w) => sum + (w.treasure ? 0 : save.supplies[w.id as SupplyId] ?? 0), 0);
  return save.supplies[stock!] ?? 0;
}
const hasBait = (bait: Bait): boolean => baitLeft(bait) !== 0;
export const currentBait = (): Bait => BAITS.find(({ id }) => id === session.save.bait) ?? BAITS[0]!;

/** Следующая наживка из тех, что есть. */
export function switchBait(): void {
  if (fishing.stage !== 'idle' && fishing.stage !== 'wait') return;
  const mine = BAITS.filter(hasBait);
  if (!mine.length) {
    showToast('Наживки нет. Черви и хлеб продаются в лавке', 'warn');
    return;
  }
  const next = mine[(mine.findIndex(({ id }) => id === session.save.bait) + 1) % mine.length]!;
  setBait(next.id);
  sounds.rustle();
  showToast(`Наживка: ${next.name.toLowerCase()}${baitLeft(next) === null ? '' : `, ${baitLeft(next)}`}`);
}

export function setBait(id: BaitId): void {
  session.save.bait = id;
  commit();
}

function spendBait(): void {
  const bait = currentBait();
  const stock = bait.id === 'cave' ? caveWorm() : bait.supply;
  if (stock) addSupply(stock, -1);
  if (hasBait(bait)) return;
  const other = BAITS.find(hasBait);
  if (other) session.save.bait = other.id;
}

/* ---------- Один кадр ---------- */

export function resetFishing(): void {
  if (loner.fish) releaseFish();
  hooked = null;
  Object.assign(fishing, { stage: 'idle', power: 0, dip: 0, tension: 0, nibbling: false, rushing: false });
}

export function updateFishing(dt: number, held: boolean): void {
  if (!held) {
    if (fishing.stage !== 'idle') resetFishing();
    wasDown = input.attack;
    return;
  }
  const pressed = input.attack && !wasDown;
  const released = !input.attack && wasDown;
  wasDown = input.attack;
  const { float } = fishing;

  switch (fishing.stage) {
    case 'idle':
      if (pressed) startCharge();
      break;
    case 'charge':
      // Сила растёт и падает, пока держишь кнопку.
      timer += dt;
      fishing.power = 1 - Math.abs(((timer / 1.1) % 2) - 1);
      if (released) cast();
      break;
    case 'cast':
      fly(dt);
      break;
    case 'wait':
      wait(dt, pressed);
      break;
    case 'bite':
      timer -= dt;
      fishing.dip = 0.34 + Math.sin(clock.time * 24) * 0.05;
      if (pressed) hook();
      else if (timer <= 0) miss('Сорвалась. Подсекай сразу, как поплавок уйдёт под воду');
      break;
    case 'fight':
      fight(dt);
      break;
  }
  if (fishing.stage === 'wait' || fishing.stage === 'bite' || fishing.stage === 'fight') {
    float.y = waterLevelAt(float.x, float.z) + Math.sin(clock.time * 2.1) * 0.015 - fishing.dip;
    if (Math.hypot(float.x - player.x, float.z - player.z) > currentRod().reach * 1.6 + 4) {
      resetFishing();
      showToast('Леска кончилась: ты отошёл слишком далеко');
    }
  }
}

function startCharge(): void {
  if (!hasBait(currentBait())) {
    const other = BAITS.find(hasBait);
    if (!other) {
      showToast('Наживки нет. Черви и хлеб продаются в лавке', 'warn');
      return;
    }
    session.save.bait = other.id;
  }
  fishing.stage = 'charge';
  timer = fishing.power = 0;
}

function cast(): void {
  const eye = eyePosition();
  const look = lookDirection();
  const flat = Math.hypot(look.x, look.z) || 1;
  const range = currentRod().reach * (0.25 + 0.75 * fishing.power);
  const { float, velocity } = fishing;
  float.set(eye.x + look.x * 1.3, eye.y + 0.7, eye.z + look.z * 1.3);
  const up = 4.6 + fishing.power * 1.6;
  // Летит столько, чтобы упасть ровно на нужной дальности.
  const time = (up + Math.sqrt(up * up + 2 * 9.8 * 2.4)) / 9.8;
  velocity.set((look.x / flat) * (range / time), up, (look.z / flat) * (range / time));
  fishing.stage = 'cast';
  fishing.castAt = clock.time;
  fishing.dip = 0;
  sounds.miss();
}

function fly(dt: number): void {
  const { float, velocity } = fishing;
  velocity.y -= 9.8 * dt;
  float.addScaledVector(velocity, dt);
  const level = waterLevelAt(float.x, float.z);
  if (float.y <= level && waterDepth(float.x, float.z) > 0.35) {
    splashAt(float.x, float.z, 0.18);
    startle(float.x, float.z, 2.2);
    fishing.stage = 'wait';
    emptyWarned = false;
    planBite();
  } else if (float.y <= groundHeight(float.x, float.z) + 0.05) {
    fishing.stage = 'idle';
    showToast(waterDepth(float.x, float.z) > 0 ? 'Тут слишком мелко, рыбы нет' : 'Мимо воды. Силу заброса показывает кольцо прицела');
  }
}

/** Решает, кто и когда клюнет. */
function planBite(): void {
  const { float } = fishing;
  const bait = currentBait();
  const depth = waterDepth(float.x, float.z);
  const water = waterAt(float.x, float.z);
  const choices = water ? fishOf(water, depth) : [];
  const { dayTime } = session.save;
  const kind = pickWeighted(choices, (k) =>
    k.common * (k.common < 3 ? bait.luck : 1) * bait.likes[k.diet] * appetite(k, dayTime, daylight.night) * (1 + fishNear(k.id, float.x, float.z, 9) * 0.15));
  nibbles = 0;
  fishing.nibbling = false;
  fishing.dip = 0;
  hooked = null;
  if (!kind) {
    timer = 12;
    return;
  }
  const [from, to] = kind.weight;
  hooked = { kind, weight: Math.round((from + (to - from) * Math.random() ** (2.6 / Math.sqrt(bait.luck))) * 100) / 100 };
  const lively = fishNear(kind.id, float.x, float.z, 9) ? 0.65 : 1;
  timer = (randomRange(5, 13) * lively) / bait.pace;
}

function wait(dt: number, pressed: boolean): void {
  const { float } = fishing;
  timer -= dt;
  fishing.dip = Math.max(0, fishing.dip - dt * 0.35);
  if (!hooked) {
    if (timer < 0 && !emptyWarned) {
      emptyWarned = true;
      showToast('Тут не клюёт: мелко или пусто. Забрось туда, где глубже', 'warn');
    }
    if (pressed) resetFishing();
    return;
  }
  // За пару секунд до поклёвки к крючку подплывает рыба: её видно в прозрачной воде.
  if (timer < 2.6 && !loner.fish) {
    const [from, to] = hooked.kind.weight;
    callFish(hooked.kind.id, float.x, float.z, clamp(Math.cbrt(hooked.weight / ((from + to) / 2)), 0.6, 1.5));
  }
  if (loner.fish) approachHook(dt);
  if (pressed) {
    if (fishing.nibbling || loner.fish) miss('Рано! Спугнул. Жди, пока поплавок уйдёт под воду');
    else resetFishing();
    return;
  }
  if (timer > 0) return;
  if (nibbles < 1 + Math.floor(Math.random() * 3) && Math.random() < 0.75) {
    // Пробует: поплавок вздрагивает.
    nibbles++;
    fishing.nibbling = true;
    fishing.dip = randomRange(0.06, 0.12);
    timer = randomRange(0.55, 1.3);
    sounds.splash(0.05, float);
    return;
  }
  fishing.stage = 'bite';
  fishing.nibbling = false;
  timer = currentRod().grace * (1.15 - hooked.kind.fight * 0.35);
  splashAt(float.x, float.z, 0.3);
  // Телефон вздрагивает вместе с удочкой.
  navigator.vibrate?.(70);
}

function approachHook(dt: number): void {
  const fish = loner.fish!;
  const { float } = fishing;
  const dx = float.x - fish.x;
  const dz = float.z - fish.z;
  const left = Math.hypot(dx, dz);
  turn(fish, Math.atan2(-dx, -dz), 4, dt);
  fish.speed = approach(fish.speed, clamp((left - fish.length * 0.45) * 1.8, 0, fish.kind.speed * 1.6), 4, dt);
  fish.x -= Math.sin(fish.yaw) * fish.speed * dt;
  fish.z -= Math.cos(fish.yaw) * fish.speed * dt;
  const goal = Math.max(groundHeight(fish.x, fish.z) + 0.2, waterLevelAt(float.x, float.z) - 0.65);
  fish.y = approach(fish.y, goal, 1.6, dt);
}

function miss(text: string): void {
  if (Math.random() < 0.5) spendBait();
  releaseFish();
  hooked = null;
  showToast(text, 'warn');
  fishing.stage = 'wait';
  fishing.nibbling = false;
  planBite();
  timer += 2;
}

function hook(): void {
  const fish = loner.fish;
  if (!hooked || !fish) {
    resetFishing();
    return;
  }
  spendBait();
  fishing.stage = 'fight';
  fishing.castAt = clock.time;
  fishing.tension = 0.35;
  fishing.distance = Math.hypot(fishing.float.x - player.x, fishing.float.z - player.z);
  fishing.rushing = true;
  strain = slack = 0;
  energy = 1;
  side = Math.random() < 0.5 ? -1 : 1;
  timer = randomRange(0.8, 1.6);
  sounds.find();
  if (!session.save.stats.fish) showToast('На крючке! Держи кнопку, чтобы тянуть. Когда рыба рвётся, отпускай', 'good');
}

/** Насколько тяжела рыба для этой удочки: 1 это предел. */
const heaviness = (): number =>
  clamp((hooked!.weight * (0.55 + hooked!.kind.fight * 0.75)) / currentRod().strength + hooked!.kind.fight * 0.25, 0.1, 2.4);

function fight(dt: number): void {
  const fish = loner.fish!;
  const { float } = fishing;
  const { kind } = hooked!;
  const rod = currentRod();
  const load = heaviness();
  const reeling = input.attack && !player.exhausted;

  timer -= dt;
  if (timer <= 0) {
    fishing.rushing = !fishing.rushing;
    timer = fishing.rushing ? randomRange(0.8, 1.7) * (0.6 + kind.fight) : randomRange(1.5, 3.2) * (1.3 - kind.fight * 0.5);
    if (fishing.rushing) {
      side = Math.random() < 0.5 ? -1 : 1;
      splashAt(fish.x, fish.z, 0.2 + Math.min(0.6, fish.length * 0.4));
      navigator.vibrate?.(40);
    }
  }
  const pull = (fishing.rushing ? 1 : 0.3) * (0.4 + 0.6 * energy);
  // Тянешь вместе с рывком: леска натягивается до звона.
  const wanted = reeling ? 0.34 + load * pull * 0.72 + (fishing.rushing ? 0.16 : 0) : load * pull * 0.3;
  fishing.tension = approach(fishing.tension, Math.min(1.15, wanted), reeling ? 1.9 : 3.2, dt);
  if (reeling) {
    spendStamina((1.5 + load * 2.5) * dt);
    energy = Math.max(0, energy - dt * (0.05 + 0.1 / (0.4 + load)));
    if (Math.floor(clock.time * 9) !== Math.floor((clock.time - dt) * 9)) sounds.reel(fishing.tension);
  }
  const gain = reeling ? rod.reel * (1 - clamp(load * pull * 0.8, 0, 0.92)) : 0;
  const loss = fishing.rushing && !reeling ? 0.8 + load * 1.1 * (0.4 + energy * 0.6) : 0;
  fishing.distance = Math.max(0, fishing.distance + (loss - gain) * dt);

  // Рыба ходит из стороны в сторону и не вылезает на берег.
  const angle = Math.atan2(float.z - player.z, float.x - player.x) + side * (fishing.rushing ? 0.32 : 0.08) * (0.3 + kind.fight) * dt;
  const x = player.x + Math.cos(angle) * fishing.distance;
  const z = player.z + Math.sin(angle) * fishing.distance;
  const shallow = waterDepth(x, z) < 0.3;
  if (!shallow) float.set(x, float.y, z);
  else if (gain === 0) {
    side = -side;
    fishing.distance = Math.hypot(float.x - player.x, float.z - player.z);
  }
  fishing.dip = 0.16 + fishing.tension * 0.2;
  const dx = float.x - fish.x;
  const dz = float.z - fish.z;
  turn(fish, angle + (fishing.rushing ? Math.PI / 2 : -Math.PI / 2) + Math.sin(clock.time * 7) * 0.5, 6, dt);
  fish.x += dx * Math.min(1, dt * 7);
  fish.z += dz * Math.min(1, dt * 7);
  fish.y = approach(fish.y, Math.max(groundHeight(fish.x, fish.z) + 0.15, waterLevelAt(fish.x, fish.z) - 0.4 - (fishing.rushing ? 0.5 : 0)), 2, dt);
  fish.pitch = Math.sin(clock.time * 9) * 0.2;

  strain = fishing.tension >= 0.97 ? strain + dt : Math.max(0, strain - dt);
  slack = fishing.tension < 0.12 && !reeling ? slack + dt : 0;
  if (strain > 0.55) lose('Леска лопнула! Отпускай кнопку, когда рыба рвётся');
  else if (slack > 4) lose('Сошла с крючка: леска провисла');
  else if (fishing.distance < 2.6 || (shallow && reeling)) land();
}

function lose(text: string): void {
  sounds.twig(fishing.float);
  splashAt(fishing.float.x, fishing.float.z, 0.4);
  releaseFish();
  hooked = null;
  fishing.stage = 'idle';
  fishing.dip = fishing.tension = 0;
  heroSays('fishLost');
  showToast(text, 'warn');
}

function land(): void {
  const { save } = session;
  const { kind, weight } = hooked!;
  const fish = loner.fish!;
  loner.fish = null;
  splashAt(fish.x, fish.z, 0.5);
  const shape = fishModel(kind.id).clone();
  shape.scale(fish.length, fish.length, fish.length);
  const pack = new Vector3();
  launch({
    geometry: shape, sharedGeometry: false, quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), fish.yaw),
    from: new Vector3(fish.x, fish.y, fish.z), target: () => pack.set(player.x, player.y + 1, player.z), delay: 0, duration: 0.55, onArrive: () => sounds.log(),
  });
  const best = save.fishBest[kind.id] ?? 0;
  const price = fishPrice(kind.id, weight);
  const stack = (save.fish[kind.id] ??= { count: 0, weight: 0, price: 0 });
  stack.count++;
  stack.weight += weight;
  stack.price += price;
  save.fishCaught[kind.id] = (save.fishCaught[kind.id] ?? 0) + 1;
  save.fishBest[kind.id] = Math.max(best, weight);
  save.stats.fish++;
  sounds.find();
  const record = best && weight > best ? '. Новый рекорд!' : best ? '' : '. Первый раз!';
  showToast(`${kind.name}, ${decimal(weight)} кг, ${euro(price)}${record}`, 'good');
  const big = weight > 7 || weight > kind.weight[0] + (kind.weight[1] - kind.weight[0]) * 0.7;
  heroSays(kind.id === 'goldfish' ? 'goldFish' : big ? 'bigFish' : 'fishCaught');
  hooked = null;
  fishing.stage = 'idle';
  fishing.dip = fishing.tension = 0;
  commit();
}

/* ---------- Улов ---------- */

/** Сколько стоит весь улов на приёмке. */
export const catchValue = (save: SaveData = session.save): number =>
  Object.values(save.fish).reduce((sum, stack) => sum + stack.price, 0);

/** Зоя платит больше приёмки. */
export const ZOYA_RATE = 1.3;

export function sellFishToZoya(): void {
  const { save } = session;
  const value = Math.round(catchValue() * ZOYA_RATE);
  if (!value) return;
  save.fish = {};
  save.money += value;
  save.stats.earned += value;
  sounds.buy();
  showToast(`Зоя забрала улов за ${euro(value)}`, 'good');
  commit();
}

/** Сколько порций выйдет из рыбы такого веса. */
export const portions = (weight: number): number => clamp(Math.round(weight / 0.8), 1, 8);

/** Разделывает одну рыбу: порции идут в рюкзак, их можно пожарить. */
export function cleanFish(id: FishId): void {
  const { save } = session;
  const stack = save.fish[id];
  if (!stack) return;
  const weight = stack.weight / stack.count;
  const price = stack.price / stack.count;
  stack.count--;
  stack.weight -= weight;
  stack.price = Math.round(stack.price - price);
  if (stack.count <= 0) delete save.fish[id];
  const count = portions(weight);
  addSupply('rawFish', count);
  flyToBackpack('rawFish', new Vector3(player.x, player.y + 1, player.z));
  sounds.squish();
  showToast(`${fishKind(id).name}: ${count} × ${supply('rawFish').name.toLowerCase()}. Пожарь на костре`, 'good');
  commit();
}

/** Золотую рыбку можно отпустить: она благодарит. */
export function releaseGoldfish(): void {
  const { save } = session;
  const stack = save.fish.goldfish;
  if (!stack) return;
  if (--stack.count <= 0) delete save.fish.goldfish;
  else {
    stack.weight -= stack.weight / (stack.count + 1);
    stack.price = Math.round(stack.price * (stack.count / (stack.count + 1)));
  }
  for (const vital of Object.keys(save.vitals) as (keyof SaveData['vitals'])[]) save.vitals[vital] = 100;
  save.bleeding = save.poison = 0;
  save.money += 300;
  sounds.find();
  showToast('Рыбка вильнула хвостом. Ты сыт, бодр, здоров, а в кармане откуда-то 300 €', 'good');
  commit();
}
