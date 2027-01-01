import type { AnimalKind } from '../../data/animals.ts';
import { DOGS, dogKind, type DogId, type DogKind } from '../../data/dogs.ts';
import { supply, type SupplyId } from '../../data/survival.ts';
import { showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { clock } from '../core/clock.ts';
import { approach, clamp, pick, randomRange } from '../core/math.ts';
import { floorAt } from '../world/caves.ts';
import { groundHeight, waterDepth, waterLevelAt } from '../world/terrain.ts';
import { YARD } from '../world/yard.ts';
import { animals, hitAnimal, isHunting, isScary, startFleeing, type Animal } from './animals.ts';
import { cave, pushFromRock } from './caves.ts';
import { startGesture } from './gestures.ts';
import { burst } from './particles.ts';
import { collide, lookDirection, player } from './player.ts';
import { quad } from './quad.ts';
import { commit, session } from './session.ts';
import { rest } from './sleep.ts';
import { addSupply, countOf, isSurvivalOn } from './survival.ts';
import { swim } from './swimming.ts';
import { heroSays } from './voice.ts';

/** Собака: идёт рядом, чует хищников раньше тебя, лает и бросается в бой. */

/** Собака устроена как зверь: те же походка и поза броска, поэтому и рисует её тот же код. */
export interface Dog extends Animal {
  breed: DogKind;
  /** Насколько села, 0…1. */
  sit: number;
  /** Лежит раненая и ждёт помощи. */
  down: boolean;
  enemy: Animal | null;
  swims: boolean;
}

const asAnimal = (breed: DogKind): AnimalKind => ({
  id: 'wolf', name: breed.name, description: breed.description, homes: [], gait: 'walk', walkSpeed: 1.8, runSpeed: breed.speed,
  shyDistance: 0, ground: 'land', radius: breed.radius, health: breed.health, damage: breed.damage,
});

function createDog(breed: DogKind): Dog {
  return {
    id: 3, species: -1, kind: asAnimal(breed), breed, homeX: 0, homeZ: 0, x: 0, y: 0, z: 0, yaw: 0, targetYaw: 0, targetX: 0, targetZ: 0,
    speed: 0, mood: 'watch', timer: 0, step: 0, gaze: 0, dangerX: 0, dangerZ: 0, active: false, near: false, health: breed.health, anger: 0,
    pushX: 0, pushZ: 0, hitAt: -9, bitten: false, foe: null, sit: 0, down: false, enemy: null, swims: false,
  };
}

/** Все четыре породы, но рядом с игроком только одна. */
const kennel = new Map<DogId, Dog>(DOGS.map((breed) => [breed.id, createDog(breed)]));

export const dog = (): Dog | null => (session.save.dog ? kennel.get(session.save.dog)! : null);
/** Собака, которая сейчас на ногах: за неё могут взяться звери. */
export const fightingDog = (): Dog | null => {
  const mine = dog();
  return mine?.active && !mine.down ? mine : null;
};

let untilSearch = 0;
let untilBark = 0;
let untilFetch = 120;
let lastAlert = -60;
let idle = 0;
let alarmed: Animal | null = null;

/** Ставит собаку рядом с хозяином, чуть позади, чтобы она не возникала на глазах. */
function comeBeside(mine: Dog, distance = 2.4): void {
  for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 3.1]) {
    mine.x = player.x + Math.sin(player.yaw + turn) * distance;
    mine.z = player.z + Math.cos(player.yaw + turn) * distance;
    if (cave.inside || waterDepth(mine.x, mine.z) < 0.3) break;
  }
  mine.y = cave.inside ? floorAt(mine.x, player.y + 0.4, mine.z) : groundHeight(mine.x, mine.z);
  mine.yaw = mine.targetYaw = player.yaw;
  mine.enemy = null;
  mine.mood = 'watch';
}

export function resetDog(): void {
  for (const mine of kennel.values()) Object.assign(mine, { active: false, enemy: null, down: false, sit: 0, health: mine.breed.health });
  alarmed = null;
}

/** Зовёт с собой одну из своих собак. */
export function takeDog(id: DogId): void {
  const { save } = session;
  if (!save.dogs[id]) return;
  const old = dog();
  if (old) old.active = false;
  save.dog = id;
  const mine = kennel.get(id)!;
  mine.down = false;
  mine.health = Math.max(mine.health, mine.breed.health * 0.5);
  comeBeside(mine);
  sounds.bark(mine, mine.breed.voice, 1);
  commit();
}

export function leaveDog(): void {
  const mine = dog();
  if (mine) mine.active = false;
  session.save.dog = null;
  commit();
}

export function updateDog(dt: number): void {
  const mine = dog();
  if (!mine) return;
  if (!mine.active) comeBeside(mine);
  mine.active = mine.near = !rest.kind || Math.hypot(mine.x - player.x, mine.z - player.z) < 12;
  const distance = Math.hypot(mine.x - player.x, mine.z - player.z);
  // Отстала, застряла или хозяин нырнул в пещеру: догоняет за кадром.
  const lost = distance > (quad.riding ? 48 : 34) || (Math.abs(mine.y - player.y) > 7 && !swim.active && !player.airborne) || (cave.inside && distance > 13);
  if (lost && !mine.down) comeBeside(mine, 7);

  mine.timer -= dt;
  if (mine.down) {
    lieWounded(mine, dt);
    return;
  }
  const calm = clock.time - mine.hitAt > 8 && !mine.enemy;
  if (calm) mine.health = Math.min(mine.breed.health, mine.health + dt * 1.4);
  search(mine, dt);
  if (mine.enemy) fight(mine, mine.enemy, dt);
  else follow(mine, distance, dt);
  fetchThings(mine, distance, dt);
  move(mine, dt);
}

/* ---------- Опасность ---------- */

/** Ищет, кто угрожает: нападающего на хозяина или хищника неподалёку. */
function search(mine: Dog, dt: number): void {
  const { enemy, breed } = mine;
  if (enemy && (enemy.mood === 'dead' || !enemy.active || (enemy.mood === 'flee' && Math.hypot(enemy.x - player.x, enemy.z - player.z) > 16))) {
    if (enemy.mood === 'dead') heroSays('dogWon');
    mine.enemy = null;
    mine.mood = 'watch';
  }
  untilBark -= dt;
  untilSearch -= dt;
  if (untilSearch > 0) return;
  untilSearch = 0.3;
  if (!isSurvivalOn() || quad.riding || cave.inside) {
    alarmed = null;
    return;
  }
  let nearest: Animal | null = null;
  let best = Infinity;
  alarmed = null;
  for (const animal of animals) {
    if (!animal.active || animal.mood === 'dead' || animal.mood === 'flee' || !isScary(animal)) continue;
    const distance = Math.hypot(animal.x - player.x, animal.z - player.z);
    if (isHunting(animal) && distance < 30) {
      if (distance < best) {
        best = distance;
        nearest = animal;
      }
    } else if (animal.kind.temper === 'hunter' || animal.kind.legend) {
      const sense = breed.sense * (animal.kind.legend ? 1.4 : 1);
      if (distance < sense && (!alarmed || distance < Math.hypot(alarmed.x - player.x, alarmed.z - player.z))) alarmed = animal;
    }
  }
  if (nearest && (!mine.enemy || best < 6)) {
    if (!mine.enemy) sounds.bark(mine, breed.voice, 3);
    mine.enemy = nearest;
    if (mine.mood !== 'windup' && mine.mood !== 'lunge') mine.mood = 'hunt';
  }
  if (!mine.enemy && alarmed && clock.time - lastAlert > 25) {
    lastAlert = clock.time;
    sounds.bark(mine, breed.voice, 3);
    heroSays('dogAlert');
    showToast(`${breed.name} чует: ${alarmed.kind.name.toLowerCase()} ${whereIs(alarmed)}`, 'warn');
  }
}

/** «Справа, 30 м»: с какой стороны от взгляда зверь. */
function whereIs(animal: Animal): string {
  const look = lookDirection();
  const dx = animal.x - player.x;
  const dz = animal.z - player.z;
  const angle = Math.atan2(look.x * dz - look.z * dx, look.x * dx + look.z * dz);
  const side = Math.abs(angle) < 0.6 ? 'впереди' : Math.abs(angle) > 2.5 ? 'сзади' : angle > 0 ? 'справа' : 'слева';
  return `${side}, ${Math.round(Math.hypot(dx, dz))} м`;
}

function fight(mine: Dog, enemy: Animal, dt: number): void {
  const { breed } = mine;
  const distance = Math.hypot(enemy.x - mine.x, enemy.z - mine.z);
  const toEnemy = Math.atan2(mine.x - enemy.x, mine.z - enemy.z);
  const reach = enemy.kind.radius + breed.radius + 1.5;
  mine.sit = approach(mine.sit, 0, 10, dt);
  switch (mine.mood) {
    case 'windup':
      mine.speed = approach(mine.speed, 0, 14, dt);
      mine.targetYaw = toEnemy;
      if (mine.timer <= 0) {
        mine.mood = 'lunge';
        mine.timer = 0.34;
        mine.bitten = false;
      }
      break;
    case 'lunge':
      mine.speed = distance < enemy.kind.radius + 0.55 ? 0 : 10;
      if (!mine.bitten && distance < enemy.kind.radius + breed.radius + 0.75) bite(mine, enemy);
      if (mine.timer <= 0) {
        mine.mood = 'retreat';
        mine.timer = randomRange(0.55, 1.05);
      }
      break;
    case 'retreat':
      // Кружит вокруг и ищет момент.
      mine.targetYaw = toEnemy + Math.PI * 0.62 * (Math.floor(clock.time) % 2 ? 1 : -1);
      mine.speed = approach(mine.speed, breed.speed * 0.55, 8, dt);
      if (mine.timer <= 0) mine.mood = 'hunt';
      break;
    default:
      mine.mood = 'hunt';
      mine.targetYaw = toEnemy;
      mine.speed = approach(mine.speed, breed.speed, 6, dt);
      if (untilBark < 0) {
        untilBark = randomRange(1.4, 2.6);
        sounds.bark(mine, breed.voice, 2);
      }
      if (distance < reach) {
        mine.mood = 'windup';
        mine.timer = 0.2;
      }
  }
}

function bite(mine: Dog, enemy: Animal): void {
  const { breed } = mine;
  mine.bitten = true;
  hitAnimal(enemy, breed.damage, false, mine);
  sounds.growl(mine, breed.voice);
  if (enemy.mood === 'dead') return;
  if (breed.scares && !enemy.kind.legend && enemy.kind.temper === 'hunter' && Math.random() < breed.scares) startFleeing(enemy, mine.x, mine.z, 7);
  else if (Math.random() < breed.taunt) enemy.foe = mine;
}

/** Зверь достал собаку. */
export function hurtDog(mine: Dog, damage: number, from: Animal): void {
  const { breed } = mine;
  mine.health -= damage * (1 - breed.armor);
  mine.hitAt = clock.time;
  const distance = Math.hypot(mine.x - from.x, mine.z - from.z) || 1;
  mine.pushX += ((mine.x - from.x) / distance) * 5;
  mine.pushZ += ((mine.z - from.z) / distance) * 5;
  sounds.yelp(mine, breed.voice);
  burst(mine.x, mine.y + 0.5, mine.z, { count: 6, color: [0xe8dccb, 0xb79f86], size: 0.045, speed: 1.8, life: 0.7, gravity: 4, flat: true });
  if (mine.health > 0) return;
  mine.health = 0;
  mine.down = true;
  mine.timer = 55;
  mine.enemy = null;
  mine.mood = 'graze';
  for (const animal of animals) if (animal.foe === mine) animal.foe = null;
  heroSays('dogHurt');
  showToast(`${breed.name}: тяжёлая рана! Нужен бинт, или собака отлежится сама`, 'warn');
}

function lieWounded(mine: Dog, dt: number): void {
  mine.speed = 0;
  mine.sit = approach(mine.sit, 0, 6, dt);
  mine.y = approach(mine.y, standing(mine), 12, dt);
  if (untilBark < 0 && mine.timer > 2) {
    untilBark = randomRange(5, 9);
    sounds.yelp(mine, mine.breed.voice * 0.9);
  }
  untilBark -= dt;
  if (mine.timer <= 0) getUp(mine, 0.35);
}

function getUp(mine: Dog, share: number): void {
  mine.down = false;
  mine.health = mine.breed.health * share;
  mine.mood = 'watch';
  sounds.bark(mine, mine.breed.voice, 1);
}

/* ---------- Мирная жизнь ---------- */

function follow(mine: Dog, distance: number, dt: number): void {
  const still = player.speed < 0.4 && !quad.riding;
  idle = still ? idle + dt : 0;
  const scout = alarmed && !quad.riding ? alarmed : null;
  // Идёт сбоку и чуть впереди; учуяв зверя, встаёт между ним и хозяином.
  let goalX = player.x + Math.cos(player.yaw) * -1.7 - Math.sin(player.yaw) * (player.speed > 2 ? 1.4 : 0.3);
  let goalZ = player.z + Math.sin(player.yaw) * 1.7 - Math.cos(player.yaw) * (player.speed > 2 ? 1.4 : 0.3);
  if (scout) {
    const far = Math.hypot(scout.x - player.x, scout.z - player.z) || 1;
    goalX = player.x + ((scout.x - player.x) / far) * 3;
    goalZ = player.z + ((scout.z - player.z) / far) * 3;
  }
  if (idle > 7 && !scout && mine.timer <= 0) {
    // Заскучала: пошла понюхать вокруг.
    mine.timer = randomRange(4, 9);
    const angle = Math.random() * 6.28;
    mine.targetX = player.x + Math.cos(angle) * randomRange(2, 6);
    mine.targetZ = player.z + Math.sin(angle) * randomRange(2, 6);
  }
  const wandering = idle > 7 && !scout && mine.timer > 0 && mine.targetX !== 0;
  if (wandering) {
    goalX = mine.targetX;
    goalZ = mine.targetZ;
  }
  const left = Math.hypot(goalX - mine.x, goalZ - mine.z);
  const slack = wandering ? 0.7 : still ? 1.9 : 1;
  if (left > slack) {
    mine.mood = left > 5 || player.speed > 5 ? 'hunt' : 'walk';
    mine.targetYaw = Math.atan2(mine.x - goalX, mine.z - goalZ);
    const wanted = wandering ? 1.6 : clamp(left * 1.7, 1.8, mine.breed.speed * (quad.riding ? 1.5 : 1.05));
    mine.speed = approach(mine.speed, wanted, 5, dt);
  } else {
    mine.mood = wandering && mine.timer > 1 ? 'graze' : 'watch';
    mine.speed = approach(mine.speed, 0, 9, dt);
    mine.targetYaw = scout ? Math.atan2(mine.x - scout.x, mine.z - scout.z) : Math.atan2(mine.x - player.x, mine.z - player.z);
  }
  const sitting = idle > 2.2 && !scout && !wandering && left <= slack && !mine.swims;
  mine.sit = approach(mine.sit, sitting ? 1 : 0, 5, dt);
  const toPlayer = Math.atan2(mine.x - player.x, mine.z - player.z);
  const difference = Math.atan2(Math.sin(toPlayer - mine.yaw), Math.cos(toPlayer - mine.yaw));
  mine.gaze = approach(mine.gaze, distance < 6 && Math.abs(difference) < 1.7 && mine.mood === 'watch' ? clamp(difference, -1, 1) : 0, 4, dt);
}

const GIFTS: [id: SupplyId, count: number][] = [['berries', 3], ['mushrooms', 2], ['stick', 3], ['berries', 2], ['bread', 1], ['earthworm', 4]];

/** Ретривер приносит находки. */
function fetchThings(mine: Dog, distance: number, dt: number): void {
  const { fetch, name } = mine.breed;
  if (!fetch || mine.enemy || alarmed || cave.inside || quad.riding) return;
  untilFetch -= dt * (player.speed > 1 ? 1 : 0.4);
  if (untilFetch > 0 || distance > 5) return;
  untilFetch = randomRange(0.7, 1.3) * fetch;
  const [id, count] = pick(GIFTS);
  addSupply(id, count);
  sounds.bark(mine, mine.breed.voice, 1);
  showToast(`${name} принёс: ${supply(id).name.toLowerCase()}, ${count} шт.`, 'good');
  commit();
}

const standing = (mine: Dog): number => {
  if (cave.inside) return floorAt(mine.x, mine.y + 0.5, mine.z);
  const ground = groundHeight(mine.x, mine.z);
  return waterDepth(mine.x, mine.z) > 0.5 ? Math.max(ground, waterLevelAt(mine.x, mine.z) - 0.42 * (0.6 + mine.breed.radius)) : ground;
};

function move(mine: Dog, dt: number): void {
  const turn = Math.atan2(Math.sin(mine.targetYaw - mine.yaw), Math.cos(mine.targetYaw - mine.yaw));
  mine.yaw += clamp(turn, -1, 1) * (mine.mood === 'lunge' ? 2 : 8) * dt;
  mine.swims = !cave.inside && waterDepth(mine.x, mine.z) > 0.55;
  const pace = mine.speed * (mine.swims ? 0.5 : 1);
  const next = {
    x: mine.x - (Math.sin(mine.yaw) * pace - mine.pushX) * dt, y: mine.y,
    z: mine.z - (Math.cos(mine.yaw) * pace - mine.pushZ) * dt,
  };
  const fade = Math.exp(-dt * 7);
  mine.pushX *= fade;
  mine.pushZ *= fade;
  if (pace > 0.05) {
    if (cave.inside) pushFromRock(next, mine.breed.radius);
    else collide(next, mine.breed.radius);
    // Не толкает хозяина.
    const gap = Math.hypot(next.x - player.x, next.z - player.z);
    if (gap < 0.75 && gap > 0.01) {
      next.x = player.x + ((next.x - player.x) / gap) * 0.75;
      next.z = player.z + ((next.z - player.z) / gap) * 0.75;
    }
  }
  mine.x = next.x;
  mine.z = next.z;
  mine.y = approach(mine.y, standing(mine), 12, dt);
  mine.step += (Math.max(pace, mine.swims ? 2.2 : 0) / Math.max(0.2, mine.breed.radius)) * 1.05 * dt;
  if (mine.swims && Math.random() < dt * 5) burst(mine.x, waterLevelAt(mine.x, mine.z) + 0.04, mine.z, { count: 2, color: 0xe6f5f2, size: 0.03, speed: 0.9, life: 0.5, spread: 0.25 });
}

/* ---------- Забота ---------- */

/** Что можно сделать с собакой прямо сейчас. */
export function dogAction(): { label: string; distance: number; run: () => void } | null {
  const mine = dog();
  if (!mine?.active || mine.enemy) return null;
  const distance = Math.hypot(mine.x - player.x, mine.z - player.z);
  if (distance > 2.3) return null;
  const { name, health } = mine.breed;
  if (mine.down) {
    const cure = (['bandage', 'medkit'] as const).find((id) => countOf(id));
    return {
      label: cure ? `Перевязать: ${name}` : `${name}: нужен бинт`, distance: distance * 0.2,
      run() {
        if (!cure) return;
        addSupply(cure, -1);
        startGesture('heal', cure);
        getUp(mine, cure === 'medkit' ? 1 : 0.6);
        commit();
      },
    };
  }
  const look = lookDirection();
  const facing = ((mine.x - player.x) * look.x + (mine.z - player.z) * look.z) / (distance || 1);
  if (facing < 0.72 || look.y > 0.1) return null;
  const meat = (['friedMeat', 'rawMeat', 'rawFish'] as const).find((id) => countOf(id));
  if (mine.health < health * 0.75 && meat) {
    return {
      label: `Накормить: ${name}`, distance: distance + 0.5,
      run() {
        addSupply(meat, -1);
        mine.health = Math.min(health, mine.health + health * 0.5);
        sounds.eat();
        love(mine);
        commit();
      },
    };
  }
  return {
    label: `Погладить: ${name}`, distance: distance + 1.9,
    run() {
      love(mine);
      sounds.bark(mine, mine.breed.voice * 1.1, 1);
    },
  };
}

/** Сердечки над головой. */
function love(mine: Dog): void {
  burst(mine.x, mine.y + 0.9, mine.z, { count: 7, color: [0xff8f9c, 0xffc0c8], size: 0.06, speed: 0.6, direction: [0, 1.2, 0], gravity: -0.5, life: 1.3, drag: 0.8, spread: 0.22 });
}

/** Новая собака ждёт у лавки. */
export function adoptDog(id: DogId): void {
  session.save.dogs[id] = true;
  const mine = kennel.get(id)!;
  mine.health = dogKind(id).health;
  takeDog(id);
  if (Math.hypot(player.x - YARD.shop.x, player.z - YARD.shop.z) < 12) comeBeside(mine, 1.8);
}
