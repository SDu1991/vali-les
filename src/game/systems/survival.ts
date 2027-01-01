import { Quaternion, Vector3 } from 'three';
import {
  CAMPFIRE, FLASK_SIPS, HUNGER_SECONDS, ROAST, SIP_WATER, SLEEP, SLEEP_SECONDS, STAMINA, THIRST_SECONDS, supply,
  type SupplyId, type VitalId,
} from '../../data/survival.ts';
import { clothes, type ClothesId } from '../../data/clothes.ts';
import { ZONE } from '../../data/zones.ts';
import { flashHurt, showBlackout, showToast, type ToastKind } from '../../store/gameStore.ts';
import { addItem, newId, removeItem, world, type Campfire, type Roast } from '../../store/worldStore.ts';
import { sounds } from '../core/audio.ts';
import { clock } from '../core/clock.ts';
import { clamp } from '../core/math.ts';
import { supplyModel } from '../models/supplyModels.ts';
import { floorAt } from '../world/caves.ts';
import type { Plant } from '../world/undergrowth.ts';
import { pickPlant } from '../world/undergrowth.ts';
import { WORMS, isWorm, worm } from '../../data/worms.ts';
import { YARD } from '../world/yard.ts';
import { returnAnimalsHome } from './animals.ts';
import { cave } from './caves.ts';
import { shelter } from './buildings.ts';
import { currentSeason } from './calendar.ts';
import { daylight } from './daylight.ts';
import { startGesture } from './gestures.ts';
import { distanceToFire } from './fires.ts';
import { launch } from './logs.ts';
import { burst } from './particles.ts';
import { addShake, isWet, player, resetPlayer, waterUnder } from './player.ts';
import { quad } from './quad.ts';
import { commit, hasArtifact, isSawInHands, session, worn } from './session.ts';
import { resetFishing } from './fishing.ts';
import { resetSwimming, swim } from './swimming.ts';
import { releaseCart } from './wheelbarrow.ts';
import { dropAsleep, rest } from './sleep.ts';
import { currentZone } from './zones.ts';
import type { HeroEvent } from '../../data/voices.ts';
import { later } from '../core/clock.ts';
import { heroSays, hush } from './voice.ts';

/** Тело лесоруба: голод, жажда, силы, тепло, раны, еда и костры. */

export const isSurvivalOn = (): boolean => session.save.survival;

export function change(vital: VitalId, amount: number): void {
  const { vitals } = session.save;
  vitals[vital] = clamp(vitals[vital] + amount, 0, 100);
}

/** Тратит силы. На нуле лесоруб выдыхается и не бежит, пока не отдышится. */
export function spendStamina(amount: number): void {
  if (!isSurvivalOn()) return;
  change('stamina', -amount * (hasArtifact('heartOfMountain') ? 0.5 : 1));
  tired = 0.8;
  if (session.save.vitals.stamina <= 0) player.exhausted = true;
}

/** Сколько ещё секунд силы не восстанавливаются после нагрузки. */
let tired = 0;
/** Чтобы не считать каждый кадр, раны и голод бьют по здоровью раз в секунду. */
let untilPulse = 1;
const warned = new Map<string, number>();

function warnOnce(key: string, text: string, every: number, kind: ToastKind = 'warn'): boolean {
  if (clock.time - (warned.get(key) ?? -999) < every) return false;
  warned.set(key, clock.time);
  showToast(text, kind);
  return true;
}

/** Подсказка на экране, а герой говорит о том же своими словами. */
function remind(key: string, text: string, pause: number, event: HeroEvent): boolean {
  const shown = warnOnce(key, text, pause);
  if (shown) heroSays(event);
  return shown;
}

export function resetSurvival(): void {
  warned.clear();
  player.exhausted = false;
  tired = 0;
}

export function updateSurvival(dt: number): void {
  updateRoasts(dt);
  if (!isSurvivalOn()) return;
  const { save } = session;
  const { vitals } = save;
  const running = player.sprinting && player.speed > 5 && !quad.riding;

  change('food', (-100 / HUNGER_SECONDS) * (running ? 1.7 : 1) * dt);
  change('water', (-100 / THIRST_SECONDS) * (hasArtifact('springFlask') ? 0.67 : 1) * (running ? 2 : 1) * dt);
  change('sleep', (-100 / SLEEP_SECONDS) * (1 + daylight.night * 0.4) * dt);
  if (vitals.sleep <= 0 && !rest.kind) dropAsleep();
  if (running) spendStamina(STAMINA.sprint * dt);
  tired = Math.max(0, tired - dt);
  if (!tired) {
    // Голодный лесоруб отдыхает дольше.
    const fed = 0.45 + 0.55 * Math.min(1, Math.min(vitals.food, vitals.water) / 35);
    change('stamina', STAMINA.rest * fed * (vitals.sleep < SLEEP.drowsy ? 0.55 : 1) * (hasArtifact('owlFeather') ? 1.5 : 1) * dt);
    if (vitals.stamina > 25) player.exhausted = false;
  }
  updateWarmth(dt);
  // Падение с высоты: до пяти метров только коленки гудят.
  const soft = hasArtifact('swiftBoots') ? 14 : 11.5;
  if (player.landing > soft) hurtPlayer((player.landing - soft) * 9, null);
  player.landing = 0;

  untilPulse -= dt;
  if (untilPulse <= 0) {
    untilPulse = 1;
    pulse();
  }
}

/** К какой температуре тянется тело: 100 тепло, ниже 25 опасно. */
function comfort(): number {
  let value =
    // Под землёй всегда одинаково прохладно.
    cave.inside ? 74
    : currentZone.index === ZONE.north ? 48 - daylight.night * 34
    // В горах холоднее с каждым метром.
    : currentZone.index === ZONE.mountains ? 84 - Math.max(0, player.y - 12) * 0.9 - daylight.night * 34
    : 100 - daylight.night * 38;
  value -= currentSeason().chill;
  value += worn('warmth');
  if ((isWet() || swim.active) && !quad.riding) value -= swim.under > 0.5 ? 45 : 30;
  // Под крышей тепло, а с закрытой дверью ещё теплее.
  if (shelter.roofed) value = Math.max(value, shelter.hidden ? 84 : 66);
  if (distanceToFire() < 6.5) value = 100;
  return clamp(value, 0, 100);
}

function updateWarmth(dt: number): void {
  const { warmth } = session.save.vitals;
  const goal = comfort();
  // У костра греемся быстро, остываем медленно.
  change('warmth', goal > warmth ? Math.min(goal - warmth, 7 * dt) : -Math.min(warmth - goal, 0.42 * (hasArtifact('shawl') ? 0.5 : 1) * dt));
}

/** Раз в секунду: последствия голода, ран и холода или, наоборот, заживление. */
function pulse(): void {
  const { save } = session;
  const { vitals } = save;
  let harm = 0;
  if (vitals.food <= 0) harm += 0.5;
  if (vitals.water <= 0) harm += 0.8;
  if (vitals.warmth < 20) harm += 0.7;
  if (save.bleeding > 0) {
    save.bleeding--;
    harm += 0.7;
    burst(player.x, player.y + 0.6, player.z, { count: 1, color: 0xe2675c, size: 0.03, speed: 0.4, life: 0.6 });
  }
  if (save.poison > 0) {
    save.poison--;
    harm += 0.6;
    player.roll += Math.sin(clock.time) * 0.05;
  }
  if (harm) change('health', -harm);
  else if (vitals.food > 30 && vitals.water > 30) change('health', hasArtifact('amber') ? 0.9 : 0.45);

  if (vitals.water < 22) remind('water', 'Хочется пить. Вода есть в колодце во дворе и в болоте', 70, 'thirsty');
  if (vitals.food < 22) remind('food', 'Живот урчит. Поищи ягоды и грибы или загляни в рюкзак', 70, 'hungry');
  if (vitals.warmth < 30) remind('cold', 'Холодно! Согрейся у костра', 45, 'cold');
  if (vitals.sleep < SLEEP.drowsy && !rest.kind) {
    if (remind('sleepy', 'Глаза слипаются. Найди кровать и выспись', 55, 'sleepy')) sounds.yawn();
  }
  if (player.exhausted) remind('tired', 'Выдохся. Отдышись пару секунд', 25, 'exhausted');
  if (vitals.health < 28) remind('health', 'Тебе плохо! Поешь, перевяжись или иди в избу', 30, 'lowHealth');
  if (vitals.health <= 0) faint();
}

/** Урон от зверя или упавшего дерева. */
export function hurtPlayer(amount: number, from: { x: number; z: number } | null, bleed = 0): void {
  flashHurt();
  sounds.hurt();
  addShake(0.55);
  if (from) {
    const distance = Math.hypot(player.x - from.x, player.z - from.z) || 1;
    player.knockX += ((player.x - from.x) / distance) * 4.5;
    player.knockZ += ((player.z - from.z) / distance) * 4.5;
    // Голова дёргается в сторону от удара.
    const side = Math.sin(player.yaw - Math.atan2(from.x - player.x, from.z - player.z));
    player.roll += clamp(side, -1, 1) * 0.12;
    player.pitch += 0.03;
  }
  if (!isSurvivalOn()) return;
  change('health', -amount * (1 - Math.min(0.6, worn('armor'))));
  if (bleed && Math.random() < bleed) {
    session.save.bleeding = Math.max(session.save.bleeding, 25);
    showToast('Рана кровоточит. Нужен бинт (клавиша 3 или рюкзак)', 'warn');
  }
  if (session.save.vitals.health <= 0) faint();
  else if (from) heroSays(session.save.bleeding >= 25 ? 'bleeding' : 'hurt');
}

/** Силы кончились: Степаныч находит лесоруба и тащит в избу. */
function faint(): void {
  const { save } = session;
  const fee = Math.min(300, Math.round(save.money * 0.1));
  save.money -= fee;
  save.bleeding = 0;
  save.poison = 0;
  save.fainted++;
  Object.assign(save.vitals, {
    health: 60, stamina: 70, warmth: 90,
    food: Math.max(45, save.vitals.food), water: Math.max(45, save.vitals.water), sleep: Math.max(50, save.vitals.sleep),
  });
  quad.riding = false;
  resetSwimming();
  releaseCart();
  resetSurvival();
  resetFishing();
  returnAnimalsHome();
  resetPlayer(YARD.cabin.x + 5.4, YARD.cabin.z + 1, -Math.PI / 2);
  showBlackout('Темнота…');
  hush();
  later(3, () => heroSays('fainted'));
  showToast(
    fee ? `Степаныч дотащил тебя до избы. За хлопоты взял ${fee} €` : 'Степаныч дотащил тебя до избы. С пустого кармана денег не взял',
    'warn',
  );
  commit();
}

/* ---------- Припасы ---------- */

export const countOf = (id: SupplyId): number => session.save.supplies[id] ?? 0;

export function addSupply(id: SupplyId, count: number): void {
  const left = countOf(id) + count;
  if (left > 0) session.save.supplies[id] = left;
  else delete session.save.supplies[id];
}

/** Съесть, перевязать, принять: всё, что можно сделать с предметом из рюкзака. */
export function useSupply(id: SupplyId): void {
  const item = supply(id);
  if (!item.verb || !countOf(id)) return;
  const { save } = session;
  addSupply(id, -1);
  for (const [vital, amount] of Object.entries(item.gives ?? {})) change(vital as VitalId, amount);
  if (item.stopsBleeding) save.bleeding = 0;
  if (item.curesPoison) save.poison = 0;
  startGesture(item.gives?.food ? 'eat' : 'heal', id);
  if (isWorm(id) && !save.tasted[id]) {
    save.tasted[id] = true;
    showToast(`${item.name}. ${worm(id).verdict}`, worm(id).edible ? 'good' : 'warn');
    later(1.1, () => heroSays(worm(id).edible ? 'wormGood' : 'wormBad'));
  }
  if (item.gives?.food) sounds.eat();
  else sounds.rustle();
  if (item.poison && Math.random() < item.poison) poison(id === 'toadstool' ? 50 : 30);
  else showToast(`${item.name}: ${effectText(id)}`, 'good');
  commit();
}

function poison(seconds: number): void {
  session.save.poison = Math.max(session.save.poison, seconds);
  heroSays('poisoned');
  showToast('Мутит… Кажется, это было лишнее. Поможет активированный уголь', 'warn');
}

const VITAL_NAMES: Record<VitalId, string> = {
  health: 'здоровье', food: 'еда', water: 'вода', stamina: 'силы', warmth: 'тепло', sleep: 'бодрость',
};

/** «еда +42, силы +60». Про незнакомого червяка честно молчим. */
export function effectText(id: SupplyId): string {
  const item = supply(id);
  if (isWorm(id)) {
    if (!session.save.tasted[id]) return 'Съедобный ли? Никто не проверял';
    if (!worm(id).edible) return worm(id).verdict;
  }
  const parts = Object.entries(item.gives ?? {}).map(([vital, n]) => `${VITAL_NAMES[vital as VitalId]} ${n > 0 ? '+' : '−'}${Math.abs(n)}`);
  if (item.stopsBleeding) parts.push('останавливает кровь');
  if (item.curesPoison) parts.push('снимает отравление');
  return parts.join(', ');
}

/** Клавиша 1: съесть самое подходящее. Сырое и ядовитое само не съест. */
export function eatBest(): void {
  const order: SupplyId[] = [
    'friedMeat', 'friedFish', 'bread', 'stew', 'mushrooms', 'berries',
    // Червяков сам съест, только если уже знает, что они хорошие.
    ...WORMS.filter((w) => w.edible && w.gives?.food && w.gives.food > 10 && session.save.tasted[w.id]).map((w) => w.id as SupplyId),
    'burntMeat',
  ];
  const food = order.find((id) => countOf(id));
  if (food) useSupply(food);
  else showToast('Еды нет. Ягоды и грибы растут в лесу, хлеб есть в лавке');
}

/** Клавиша 3: перевязаться или принять уголь, смотря что болит. */
export function healBest(): void {
  const { save } = session;
  const order: SupplyId[] = save.poison && !save.bleeding ? ['coal', 'medkit'] : ['bandage', 'medkit'];
  const cure = order.find((id) => countOf(id));
  if (cure) useSupply(cure);
  else showToast('Лечиться нечем. Бинты продаются в лавке', 'warn');
}

/** Собирает ягоды, гриб или ветки. Они летят в рюкзак. */
const HARVEST: Partial<Record<Plant['name'], [id: SupplyId, count: number]>> = {
  berries: ['berries', 3], mushrooms: ['mushrooms', 2], toadstools: ['toadstool', 1], sticks: ['stick', 2],
};

export function harvest(plant: Plant): void {
  const loot = HARVEST[plant.name];
  if (!loot) return;
  const [id, count] = loot;
  pickPlant(plant);
  sounds.rustle();
  addSupply(id, count);
  flyToBackpack(id, new Vector3(plant.x, plant.y + 0.4, plant.z));
  showToast(`${supply(id).name}: +${count}`);
  commit();
}

export function flyToBackpack(id: SupplyId, from: Vector3): void {
  const backpack = new Vector3();
  launch({
    geometry: supplyModel(id), sharedGeometry: true, quaternion: new Quaternion(), from,
    target: () => backpack.set(player.x, player.y + 1, player.z), delay: 0, duration: 0.35, onArrive: () => {},
  });
}

/** Надевает вещь вместо прежней или снимает, если она уже надета. */
export function changeClothes(id: ClothesId): void {
  const { worn: on } = session.save;
  const { slot } = clothes(id);
  if (on[slot] === id) delete on[slot];
  else on[slot] = id;
  sounds.rustle();
  commit();
}

/* ---------- Вода ---------- */

export const flaskSize = (): number => (session.save.gear.flask ? FLASK_SIPS.big : FLASK_SIPS.small);

export function fillFlask(clean: boolean): void {
  const { flask } = session.save;
  // Чистая вода, смешанная с болотной, чистой уже не будет.
  flask.dirty = !clean || (flask.dirty && flask.sips > 0);
  flask.sips = flaskSize();
  sounds.pour();
  showToast(clean ? 'Фляга полная' : 'Набрал болотной воды. Вскипяти её на костре', clean ? 'good' : 'info');
  commit();
}

export function boilFlask(): void {
  session.save.flask.dirty = false;
  sounds.pour();
  showToast('Вода вскипела, теперь её можно пить', 'good');
  commit();
}

export function drinkFlask(): void {
  const { flask } = session.save;
  if (!flask.sips) {
    showToast('Фляга пуста. Колодец стоит во дворе', 'warn');
    return;
  }
  flask.sips--;
  startGesture('drink');
  change('water', SIP_WATER);
  sounds.drink();
  if (flask.dirty && Math.random() < 0.45) poison(25);
  else showToast(`Глоток воды. Осталось: ${flask.sips}`);
  commit();
}

export function drinkFromWell(): void {
  change('water', 100);
  sounds.drink();
  showToast('Холодная, аж зубы сводит!', 'good');
  const { flask } = session.save;
  flask.dirty = false;
  flask.sips = flaskSize();
  commit();
}

/* ---------- Костёр и готовка ---------- */

/** Почему нельзя развести костёр, или null, если всё готово. */
export function campfireProblem(): string | null {
  if (!countOf('matches')) return 'Нет спичек';
  if (countOf('stick') < CAMPFIRE.sticks) return `Нужно веток: ${CAMPFIRE.sticks}`;
  return null;
}

export function makeCampfireHere(): void {
  const problem = campfireProblem();
  if (problem) {
    showToast(problem, 'warn');
    return;
  }
  const x = player.x - Math.sin(player.yaw) * 1.9;
  const z = player.z - Math.cos(player.yaw) * 1.9;
  const y = floorAt(x, player.y, z);
  if (waterUnder(x, y, z) > -0.05) {
    showToast('В воде костёр не разжечь', 'warn');
    return;
  }
  addSupply('matches', -1);
  addSupply('stick', -CAMPFIRE.sticks);
  addItem('campfires', { id: newId(), x, y, z, size: 0.72, fuel: CAMPFIRE.burns });
  sounds.sizzle({ x, y, z });
  showToast('Костёр горит. Волки к нему не подойдут', 'good');
  commit();
}

export function feedFire(fire: Campfire): void {
  addSupply('stick', -1);
  fire.fuel = Math.max(0, fire.fuel) + CAMPFIRE.perStick;
  sounds.log();
  burst(fire.x, fire.y + 0.5, fire.z, { count: 10, color: [0xffb25e, 0xff7a3d], size: 0.03, speed: 1.8, direction: [0, 1.6, 0], gravity: -0.3, life: 1 });
  commit();
}

const roastsAt = (fire: Campfire): Roast[] => world().roasts.filter((r) => r.fire === fire);

/** Что можно снять с огня: сначала готовое. */
export const readyRoast = (fire: Campfire): Roast | undefined => roastsAt(fire).find((r) => r.time >= ROAST.done);
export const canRoast = (fire: Campfire): boolean => (countOf('rawMeat') > 0 || countOf('rawFish') > 0) && roastsAt(fire).length < 4;

export function putRoast(fire: Campfire): void {
  const taken = roastsAt(fire).map((r) => r.slot);
  const slot = [0, 1, 2, 3].find((s) => !taken.includes(s));
  if (slot === undefined) return;
  const what = countOf('rawFish') ? 'rawFish' : 'rawMeat';
  addSupply(what, -1);
  addItem('roasts', { id: newId(), fire, what, slot, time: 0 });
  sounds.sizzle(fire);
  commit();
}

export function takeRoast(roast: Roast): void {
  const fish = roast.what === 'rawFish';
  const id: SupplyId = roast.time >= ROAST.burnt ? 'burntMeat' : fish ? 'friedFish' : 'friedMeat';
  removeItem('roasts', roast);
  addSupply(id, 1);
  flyToBackpack(id, new Vector3(roast.fire.x, roast.fire.y + 0.9, roast.fire.z));
  sounds.rustle();
  showToast(id === 'burntMeat' ? 'Пригорело…' : `${supply(id).name}! Клавиша 1, чтобы съесть`, id === 'burntMeat' ? 'warn' : 'good');
  commit();
}

function updateRoasts(dt: number): void {
  for (const roast of world().roasts) {
    if (roast.fire.fuel <= 0) continue;
    const before = roast.time;
    roast.time += dt;
    if (before < ROAST.done && roast.time >= ROAST.done) {
      sounds.sizzle(roast.fire);
      if (Math.hypot(roast.fire.x - player.x, roast.fire.z - player.z) < 25) {
        showToast(roast.what === 'rawFish' ? 'Рыба готова, снимай!' : 'Мясо готово, снимай!', 'good');
        heroSays('cooked');
      }
    }
    if (Math.random() < dt * 1.5) {
      burst(roast.fire.x, roast.fire.y + 1.1, roast.fire.z, { count: 1, color: 0xf4f0ea, size: 0.06, speed: 0.4, direction: [0, 1.4, 0], gravity: -0.4, life: 1.2, spread: 0.3 });
    }
  }
}

/** Усталый лесоруб машет топором медленнее. */
export const swingPace = (): number => (isSurvivalOn() && player.exhausted ? 1.45 : 1) * (1 - worn('grip'));
export const chopCost = (): number => (isSawInHands() ? STAMINA.saw : STAMINA.chop * (1 - worn('grip')));
