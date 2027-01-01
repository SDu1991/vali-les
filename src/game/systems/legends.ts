import { ANIMALS, LEGENDS, type AnimalId } from '../../data/animals.ts';
import { ZONES } from '../../data/zones.ts';
import { euro } from '../../format.ts';
import { showBanner, showToast } from '../../store/gameStore.ts';
import type { SaveData } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { clock, later } from '../core/clock.ts';
import { input } from '../core/input.ts';
import { TAU, pick, randomRange } from '../core/math.ts';
import { groundHeight, waterDepth, zoneAt } from '../world/terrain.ts';
import { animals, isHunting, placeAnimal, startHunt, type Animal } from './animals.ts';
import { cave } from './caves.ts';
import { burst } from './particles.ts';
import { addShake, collide, player } from './player.ts';
import { quad } from './quad.ts';
import { commit, session } from './session.ts';
import { hurtPlayer, spendStamina } from './survival.ts';
import { heroSays } from './voice.ts';

/** Легендарные звери: кто сейчас бродит по лесу, как о нём узнают и что он умеет в бою. */

/** Сколько суток леса отдыхают после победы и сколько легенда бродит, если её не нашли. */
const REST_DAYS = 1;
const STAY_DAYS = 3;
/** Убитая легенда возвращается нескоро: следующего своего вида ждать столько суток. */
const RETURN_DAYS = 6;
/** С какого расстояния чувствуется присутствие, м. */
const AURA = 70;

let noticed = false;
let untilSpark = 0;
/** Сколько раз за бой сработала особая сила и когда она сработает снова. */
let used = 0;
let untilPower = 0;

export const isLegendOut = (animal: Animal): boolean => session.save.legend.id === animal.kind.id;
export const currentLegend = (save: SaveData = session.save): (typeof LEGENDS)[number] | undefined => LEGENDS.find(({ kind }) => kind.id === save.legend.id);
/** «Глухая чаща»: где искать. */
export const legendZone = (species: number): string => ZONES[ANIMALS[species]!.homes[0]![0]]!.name;

export function resetLegends(): void {
  noticed = false;
  used = 0;
  untilPower = 0;
}

/** Решает, не пора ли новой легенде выйти из чащи. Зовём раз в кадр, работа только на рассвете. */
export function updateLegends(dt: number): void {
  const { save } = session;
  const { legend, days } = save;
  const { kind: known } = currentLegend() ?? {};
  const beast = known ? animals.find((a) => a.kind === known) : undefined;
  if (beast) {
    if (!housed.has(beast)) giveHome(beast);
    if (beast.mood !== 'dead') haunt(beast, dt);
    // Ушла сама, если её так и не нашли.
    if (days - legend.day > STAY_DAYS && !beast.active) leave(days);
    return;
  }
  if (days - legend.day < REST_DAYS || save.stats.seconds < 240) return;
  const ready = LEGENDS.filter(({ kind }) => days - (save.legendsDown[kind.id] ?? -99) >= RETURN_DAYS);
  if (!ready.length) return;
  // Сначала те, кого игрок ещё не побеждал.
  const fresh = ready.filter(({ species }) => !save.hunted[species]);
  const { kind, legend: story } = pick(fresh.length ? fresh : ready);
  save.legend = { id: kind.id, day: days };
  const animal = animals.find((a) => a.kind === kind);
  if (animal) placeAnimal(animal, animal.homeX, animal.homeZ);
  resetLegends();
  later(4, () => showToast(`Слух: ${story.rumour.charAt(0).toLowerCase()}${story.rumour.slice(1)}. Подробности в журнале`, 'info'));
  commit();
}

function leave(days: number): void {
  session.save.legend = { id: null, day: days };
  resetLegends();
  commit();
}

/** Ровное место без деревьев и скал вплотную: с большим зверем нужен простор. */
function isClearing(x: number, z: number): boolean {
  const height = groundHeight(x, z);
  const spot = { x, z };
  if (waterDepth(x, z) > -0.3 || collide(spot, 1.6)) return false;
  for (let i = 0; i < 16; i++) {
    const angle = (i / 8) * TAU;
    const r = i < 8 ? 5 : 10;
    const side = { x: x + Math.cos(angle) * r, z: z + Math.sin(angle) * r };
    if (Math.abs(groundHeight(side.x, side.z) - height) > r * 0.32 || waterDepth(side.x, side.z) > 0) return false;
  }
  return true;
}

const housed = new Set<Animal>();

/** Переселяет легенду на ближайшую поляну своего леса. Делается один раз за игру. */
function giveHome(beast: Animal): void {
  housed.add(beast);
  const zone = beast.kind.homes[0]![0];
  for (let i = 0; i < 900; i++) {
    const r = Math.sqrt(i) * 5;
    const x = beast.homeX + Math.cos(i * 2.4) * r;
    const z = beast.homeZ + Math.sin(i * 2.4) * r;
    if (zoneAt(x, z) !== zone || !isClearing(x, z)) continue;
    beast.homeX = x;
    beast.homeZ = z;
    placeAnimal(beast, x, z);
    return;
  }
}

/** Искры вокруг зверя и тревога, когда подходишь близко. */
function haunt(animal: Animal, dt: number): void {
  const distance = Math.hypot(animal.x - player.x, animal.z - player.z);
  if (distance > AURA * 2) noticed = false;
  if (!animal.active) return;
  const { aura } = animal.kind.legend!;
  untilSpark -= dt;
  if (untilSpark < 0) {
    untilSpark = 0.14;
    const { radius } = animal.kind;
    burst(animal.x, animal.y + radius * 1.5, animal.z, { count: 1, color: aura, size: 0.05, speed: 0.5, direction: [0, 0.9, 0], gravity: -0.5, life: 1.7, drag: 0.6, spread: radius * 0.95 });
  }
  if (noticed || distance > AURA || cave.inside) return;
  noticed = true;
  showBanner(animal.kind.name);
  sounds.legend(animal);
  later(1.6, () => heroSays('legendNear'));
  if (!session.save.seenAnimals[animal.species]) showToast('Легендарный зверь рядом. Ружьё, собака и бинты сейчас кстати', 'warn');
}

/** Особые силы в бою. Вызывает animals.ts, пока зверь охотится. */
export function usePower(animal: Animal, distance: number, dt: number): void {
  const { kind } = animal;
  const left = animal.health / kind.health!;
  untilPower -= dt;
  switch (kind.id as AnimalId) {
    case 'whiteWolf':
      if (used < 2 && left < (used ? 0.32 : 0.66)) {
        used++;
        callPack(animal);
      }
      break;
    case 'oldBear':
      if (used < 3 && left < 0.92 - used * 0.3 && distance < 22) {
        used++;
        animal.mood = 'windup';
        animal.timer = 1.25;
        sounds.legend(animal);
        addShake(1);
        spendStamina(45);
        player.velocityX *= 0.1;
        player.velocityZ *= 0.1;
        showToast('От рёва подкосились ноги', 'warn');
      }
      break;
    case 'moonMoose':
      if (untilPower < 0 && distance < 6.5) {
        untilPower = randomRange(7, 11);
        stomp(animal, distance);
      }
      break;
    case 'fireFox':
      // Видит замах и отскакивает.
      if (untilPower < 0 && input.attack && distance < 6) {
        untilPower = randomRange(1.3, 2.6);
        const side = Math.random() < 0.5 ? 1 : -1;
        const angle = Math.atan2(animal.x - player.x, animal.z - player.z);
        animal.pushX += Math.cos(angle) * side * 15;
        animal.pushZ -= Math.sin(angle) * side * 15;
        burst(animal.x, animal.y + 0.4, animal.z, { count: 16, color: [0xffc24a, 0xff6a2a], size: 0.06, speed: 1.8, gravity: -0.6, life: 0.8, drag: 1.5, spread: 0.4 });
      }
      break;
  }
}

/** Ближайшие волки прибегают на вой вожака. */
function callPack(leader: Animal): void {
  sounds.howl({ x: leader.x, y: leader.y + 1, z: leader.z });
  const wolves = animals
    .filter((a) => a.kind.id === 'wolf' && !isHunting(a))
    .sort((a, b) => Math.hypot(a.x - leader.x, a.z - leader.z) - Math.hypot(b.x - leader.x, b.z - leader.z)).slice(0, 2);
  for (const wolf of wolves) {
    for (let i = 0; i < 12; i++) {
      const angle = Math.random() * TAU;
      const x = player.x + Math.cos(angle) * 24;
      const z = player.z + Math.sin(angle) * 24;
      if (waterDepth(x, z) > -0.05) continue;
      placeAnimal(wolf, x, z);
      wolf.active = true;
      wolf.anger = 40;
      startHunt(wolf);
      break;
    }
  }
  showToast('Белый Клык позвал стаю!', 'warn');
}

/** Удар копытами: волна сбивает всех, кто рядом. */
function stomp(animal: Animal, distance: number): void {
  sounds.crash(1.6, animal);
  addShake(1);
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * TAU;
    const x = animal.x + Math.cos(angle) * 1.6;
    const z = animal.z + Math.sin(angle) * 1.6;
    burst(x, groundHeight(x, z) + 0.15, z, { count: 2, color: [0xcfe0ff, 0xe8dcc6], size: 0.11, speed: 4.5, direction: [Math.cos(angle), 0.35, Math.sin(angle)], gravity: 3, life: 0.8, drag: 2 });
  }
  if (quad.riding || player.y - animal.y > 1.6) return; // Подпрыгнул: волна прошла под ногами.
  const power = 1 - distance / 7.5;
  player.knockX += ((player.x - animal.x) / (distance || 1)) * 11 * power;
  player.knockZ += ((player.z - animal.z) / (distance || 1)) * 11 * power;
  hurtPlayer(16 * power, animal);
}

/** Зверь пал: записываем победу. Трофей выпадет сам, см. animals.ts. */
export function legendFallen(animal: Animal): void {
  const { save } = session;
  save.legendsDown[animal.kind.id] = save.days;
  save.legend = { id: null, day: save.days };
  resetLegends();
  showBanner('Легенда повержена!');
  sounds.find();
  later(1.8, () => heroSays('legendDown'));
  const { trophy, price } = animal.kind.legend!;
  later(2.6, () => showToast(`${trophy}: ${euro(price)} на приёмке. Мясо легенды есть нельзя`, 'good'));
}

export const legendFightStarted = (): void => void (clock.time > 0 && heroSays('legendFight'));

/** Сколько стоят трофеи в рюкзаке. */
export const trophyValue = (save: SaveData = session.save): number =>
  save.trophies.reduce((sum, id) => sum + (ANIMALS.find((a) => a.id === id)?.legend?.price ?? 0), 0);
