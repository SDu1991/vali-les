import { isOutOfReach } from './buildings.ts';
import { ANIMALS, type AnimalKind } from '../../data/animals.ts';
import { showToast } from '../../store/gameStore.ts';
import { TAU, approach, clamp, pick, randomRange, seededRandom } from '../core/math.ts';
import {
  PLAY_RADIUS, WATER_LEVEL, distanceToPath, groundHeight, slopeAt, waterDepth, zoneAt,
} from '../world/terrain.ts';
import { isWaste } from '../world/plots.ts';
import { clock } from '../core/clock.ts';
import { daylight } from './daylight.ts';
import { distanceToFire, nearestFire } from './fires.ts';
import { hurtDog, type Dog } from './dog.ts';
import { isLegendOut, legendFallen, legendFightStarted, usePower } from './legends.ts';
import { dropMeat, dropTrophy } from './logs.ts';
import { burst } from './particles.ts';
import { hurtPlayer, isSurvivalOn } from './survival.ts';
import { collide, eyePosition, lookDirection, player } from './player.ts';
import { quad } from './quad.ts';
import { commit, hasArtifact, isRifleInHands, isSawInHands, session, stealth } from './session.ts';
import { sounds } from '../core/audio.ts';
import { heroSays } from './voice.ts';
import { SEEING } from './heroTalk.ts';

/** Поведение зверей: гуляют, щиплют траву, убегают от шума, а хищники нападают. */

type Mood =
  | 'graze' | 'walk' | 'watch' | 'flee'
  /** Охота: бежит к игроку, приседает, прыгает и отскакивает. */
  | 'hunt' | 'windup' | 'lunge' | 'retreat' | 'dead';

export interface Animal {
  id: number;
  species: number;
  kind: AnimalKind;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetYaw: number;
  targetX: number;
  targetZ: number;
  speed: number;
  mood: Mood;
  /** Сколько ещё секунд быть в этом настроении. */
  timer: number;
  /** Фаза шага: по ней двигаются лапы. */
  step: number;
  /** Поворот головы к игроку, −1…1. */
  gaze: number;
  /** Откуда пришла опасность. */
  dangerX: number;
  dangerZ: number;
  /** Рядом ли игрок: далёких зверей не считаем и не рисуем. */
  active: boolean;
  /** Достаточно близко, чтобы бросать тень. */
  near: boolean;
  health: number;
  /** Сколько ещё секунд злится на игрока. */
  anger: number;
  /** Отброс после удара. */
  pushX: number;
  pushZ: number;
  /** Когда получил последний удар: зверь вздрагивает. */
  hitAt: number;
  /** Укусил ли уже в этом прыжке. */
  bitten: boolean;
  /** Собака, на которую зверь отвлёкся от игрока. */
  foe: Dog | null;
}

/** Дальше этого расстояния зверь замирает и не рисуется, м. */
const ACTIVE_DISTANCE = 80;
const HOME_RADIUS = 24;

/** Подходит ли место этому зверю. */
function suits(kind: AnimalKind, x: number, z: number): boolean {
  const r = Math.hypot(x, z);
  if (r < 27 || r > PLAY_RADIUS - 6) return false;
  const height = groundHeight(x, z);
  if (kind.ground === 'water') return height < WATER_LEVEL - 0.18;
  if (kind.ground === 'shore') return height > WATER_LEVEL - 0.35 && height < WATER_LEVEL + 1.4;
  return waterDepth(x, z) < -0.05 && slopeAt(x, z) < 1.3;
}

function findHome(random: () => number, kind: AnimalKind, zone: number): { x: number; z: number } | null {
  for (let attempt = 0; attempt < 1500; attempt++) {
    const angle = random() * TAU;
    const r = 30 + Math.sqrt(random()) * (PLAY_RADIUS - 45);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (zoneAt(x, z) !== zone || !suits(kind, x, z)) continue;
    // Чаще селимся недалеко от троп, чтобы зверей было легче встретить.
    if (kind.ground !== 'water' && distanceToPath(x, z) > 32 && random() < 0.75) continue;
    return { x, z };
  }
  return null;
}

function settle(): Animal[] {
  const random = seededRandom(909);
  const list: Animal[] = [];
  ANIMALS.forEach((kind, species) => {
    for (const [zone, count] of kind.homes) {
      for (let i = 0; i < count; i++) {
        const home = findHome(random, kind, zone);
        if (!home) continue;
        const { x, z } = home;
        const yaw = random() * TAU;
        list.push({
          id: list.length, species, kind, homeX: x, homeZ: z, x, z, y: groundHeight(x, z),
          yaw, targetYaw: yaw, targetX: x, targetZ: z, speed: 0, mood: 'graze', timer: random() * 6,
          step: random() * TAU, gaze: 0, dangerX: 0, dangerZ: 0, active: false, near: false,
          health: kind.health ?? 0, anger: 0, pushX: 0, pushZ: 0, hitAt: -9, bitten: false, foe: null,
        });
      }
    }
  });
  return list;
}

export const animals: Animal[] = settle();

/** Все звери ближе radius от точки убегают: рядом упало дерево или загремело. */
export function scareAnimals(x: number, z: number, radius: number): void {
  for (const animal of animals) {
    if (animal.mood !== 'dead' && Math.hypot(animal.x - x, animal.z - z) < radius) flee(animal, x, z, randomRange(3, 5));
  }
}

/** Выстрел: мирные звери бегут, часть хищников тоже. В кого попали, тот решает сам. */
export function alarmAnimals(x: number, z: number, radius: number, hit?: Animal): void {
  for (const animal of animals) {
    if (animal === hit || animal.mood === 'dead' || Math.hypot(animal.x - x, animal.z - z) > radius) continue;
    const { temper } = animal.kind;
    if (!temper || (temper === 'hunter' && Math.random() < 0.45)) flee(animal, x, z, randomRange(3, 6));
  }
}

function flee(animal: Animal, x: number, z: number, seconds: number): void {
  if (animal.mood !== 'flee') sounds.animal(animal.kind.id, animal.x, animal.y, animal.z);
  animal.mood = 'flee';
  animal.timer = Math.max(animal.timer, seconds);
  animal.dangerX = x;
  animal.dangerZ = z;
}

/** Игрок потерял сознание или начал заново: звери успокаиваются. */
export function returnAnimalsHome(): void {
  for (const animal of animals) {
    animal.foe = null;
    Object.assign(animal, {
      x: animal.homeX, z: animal.homeZ, y: groundHeight(animal.homeX, animal.homeZ),
      mood: 'graze', speed: 0, timer: randomRange(1, 6), health: animal.kind.health ?? 0, anger: 0, pushX: 0, pushZ: 0,
    });
  }
}

export function updateAnimals(dt: number): void {
  for (const animal of animals) {
    const distance = Math.hypot(animal.x - player.x, animal.z - player.z);
    // С пустоши звери уходят, но не исчезают на глазах.
    const gone = (animal.kind.legend && animal.mood !== 'dead' && !isLegendOut(animal)) || isWaste(animal.homeX, animal.homeZ) && animal.mood !== 'dead' && (!animal.active || distance > 42);
    animal.active = distance < ACTIVE_DISTANCE && !gone;
    animal.near = animal.active && distance < 35;
    if (animal.mood === 'dead') {
      lieDead(animal, distance, dt);
      continue;
    }
    if (!animal.active) continue;
    think(animal, distance, dt);
    move(animal, dt);
    noticeAnimal(animal, distance);
  }
}

/** Насколько громко ведёт себя игрок: бег, пила и мотор пугают издалека. */
function playerNoise(): number {
  if (quad.riding) return 1.7;
  if (isSawInHands() && session.save.fuel > 0) return 1.35;
  return player.sprinting && player.speed > 4 ? 1.3 : 1;
}

function think(animal: Animal, distance: number, dt: number): void {
  const { kind } = animal;
  animal.timer -= dt;
  const alarm = kind.shyDistance * playerNoise() * stealth();
  if (kind.temper && isSurvivalOn()) fight(animal, distance, dt);
  else if (kind.shyDistance > 0 && distance < alarm) flee(animal, player.x, player.z, 2);
  const toPlayer = Math.atan2(animal.x - player.x, animal.z - player.z);
  if (animal.foe && (animal.foe.down || !animal.foe.active)) animal.foe = null;
  const { foe } = animal;
  if (kind.legend && isHunting(animal)) usePower(animal, distance, dt);

  switch (animal.mood) {
    case 'hunt':
    case 'windup':
    case 'lunge':
    case 'retreat':
      // Если собака вцепилась, зверь разбирается с ней.
      if (foe) attack(animal, Math.hypot(animal.x - foe.x, animal.z - foe.z), Math.atan2(animal.x - foe.x, animal.z - foe.z), dt);
      else attack(animal, distance, toPlayer, dt);
      break;
    case 'flee': {
      const away = Math.atan2(animal.dangerX - animal.x, animal.dangerZ - animal.z);
      animal.targetYaw = away + Math.sin(animal.step * 0.13 + animal.id) * 0.4;
      // Раненый хромает, его можно догнать.
      animal.speed = approach(animal.speed, kind.runSpeed * (kind.health && animal.health < kind.health * 0.4 ? 0.5 : 1), 6, dt);
      if (animal.timer <= 0 && distance > kind.shyDistance * 1.6) startGrazing(animal);
      break;
    }
    case 'watch':
      animal.speed = approach(animal.speed, 0, 6, dt);
      animal.targetYaw = toPlayer;
      if (distance > 14 || animal.timer < -14) startWalking(animal);
      break;
    case 'walk': {
      const dx = animal.targetX - animal.x;
      const dz = animal.targetZ - animal.z;
      animal.targetYaw = Math.atan2(-dx, -dz);
      animal.speed = approach(animal.speed, kind.walkSpeed, 3, dt);
      if (Math.hypot(dx, dz) < 1 || animal.timer <= 0) startGrazing(animal);
      break;
    }
    case 'graze':
      animal.speed = approach(animal.speed, 0, 5, dt);
      if (animal.timer <= 0) startWalking(animal);
      break;
  }
  // Смелые звери останавливаются и смотрят на лесоруба.
  if (kind.shyDistance === 0 && distance < 10 && (animal.mood === 'graze' || animal.mood === 'walk') && animal.timer < 1) {
    animal.mood = 'watch';
    animal.timer = 0;
  }

  const curious = distance < 18 && animal.mood !== 'flee';
  const difference = Math.atan2(Math.sin(toPlayer - animal.yaw), Math.cos(toPlayer - animal.yaw));
  animal.gaze = approach(animal.gaze, curious && Math.abs(difference) < 1.9 ? clamp(difference, -1, 1) : 0, 4, dt);
}

/* ---------- Хищники и сердитые звери ---------- */

/** Как быстро поворачивается. В прыжке почти не может: от него можно отскочить. */
const TURN_SPEED: Record<Mood, number> = {
  graze: 3, walk: 3, watch: 3, flee: 7, hunt: 6, windup: 5, lunge: 0.6, retreat: 6, dead: 0,
};
/** Сколько зверей нападает сразу. Остальные кружат рядом. */
const MAX_ATTACKERS = 2;
/** Двор и огонь: сюда хищники не подходят, м. */
const SAFE_YARD = 30;
const FIRE_FEAR = 7;

let lastHowl = -60;
let lastLegend = -60;

/** Решает, пора ли нападать или отступить. */
function fight(animal: Animal, distance: number, dt: number): void {
  const { kind } = animal;
  const wasAngry = animal.anger > 0;
  animal.anger = Math.max(0, animal.anger - dt);
  const hunting = isHunting(animal);
  const fire = nearestFire(animal.x, animal.z);
  const safe =
    quad.riding || Math.hypot(player.x, player.z) < SAFE_YARD || (!kind.legend?.fearless && distanceToFire() < FIRE_FEAR - 1.5) ||
    waterDepth(player.x, player.z) > 0.6 || isOutOfReach();
  // Раненый хищник спасается, а кабан и медведь дерутся до конца.
  const scared = kind.temper === 'hunter' && !kind.legend && animal.health < kind.health! * 0.28;

  if (!kind.legend?.fearless && fire.fire.fuel > 0 && fire.distance < FIRE_FEAR) {
    flee(animal, fire.fire.x, fire.fire.z, 2);
    return;
  }
  if (animal.mood === 'flee') return;
  if (hunting && (safe || scared)) {
    animal.anger = 0;
    animal.foe = null;
    flee(animal, player.x, player.z, scared ? 8 : 3);
    return;
  }
  if (hunting || safe || scared) return;

  const sight = (kind.sight ?? 0) * (1 + daylight.night * 0.5) * (hasArtifact('wolfCharm') ? 0.5 : 1) * stealth();
  // Кабан и медведь терпят, пока к ним не подойдут вплотную.
  const crowded = kind.temper === 'guard' && distance < kind.radius + 2.2 && animal.mood === 'watch' && animal.timer < -1.6;
  if (crowded) animal.anger = 9;
  if (wasAngry || crowded || (kind.temper === 'hunter' && distance < sight)) startHunt(animal);
}

export const isHunting = (animal: Animal): boolean =>
  animal.mood === 'hunt' || animal.mood === 'windup' || animal.mood === 'lunge' || animal.mood === 'retreat';

/** Хищник или сердитый зверь: на таких собака лает. */
export const isScary = (animal: Animal): boolean => animal.kind.temper !== undefined;
export const startFleeing = (animal: Animal, x: number, z: number, seconds: number): void => flee(animal, x, z, seconds);

export function startHunt(animal: Animal): void {
  animal.mood = 'hunt';
  animal.timer = 0;
  sounds.animal(animal.kind.id, animal.x, animal.y, animal.z);
  if (animal.kind.legend) {
    if (clock.time - lastLegend > 40) legendFightStarted();
    lastLegend = clock.time;
  } else if (animal.kind.id === 'wolf' && clock.time - lastHowl > 45) {
    lastHowl = clock.time;
    sounds.howl({ x: animal.x, y: animal.y + 1, z: animal.z });
    heroSays('wolfAttack');
    showToast('Волк взял твой след! Бей топором или беги к огню', 'warn');
  } else if (animal.kind.temper === 'guard') {
    heroSays('guardAngry');
    showToast(`${animal.kind.name} сердится! Отойди`, 'warn');
  }
}

function attack(animal: Animal, distance: number, toPlayer: number, dt: number): void {
  const { kind } = animal;
  const charge = kind.legend?.charge;
  const reach = charge?.from ?? kind.radius + 2.3;
  switch (animal.mood) {
    case 'hunt': {
      const busy = animals.filter((other) => other !== animal && other.active && (other.mood === 'windup' || other.mood === 'lunge')).length;
      const wait = busy >= MAX_ATTACKERS;
      // Заходит сбоку, а не по прямой: у каждого зверя свой край.
      const side = (animal.id % 2 ? 1 : -1) * (wait ? 1.25 : clamp((distance - 5) * 0.05, 0, 0.5));
      animal.targetYaw = toPlayer + side;
      animal.speed = approach(animal.speed, kind.runSpeed * (wait ? 0.5 : 0.86), 4, dt);
      const lost = (kind.sight ?? 9) * 2.4;
      if (distance > lost) startWalking(animal);
      else if (distance < reach && !wait) {
        animal.mood = 'windup';
        animal.timer = kind.radius > 0.6 ? 0.75 : 0.5;
        sounds.animal(kind.id, animal.x, animal.y, animal.z);
      }
      break;
    }
    case 'windup':
      animal.speed = approach(animal.speed, 0, 12, dt);
      animal.targetYaw = toPlayer;
      if (animal.timer <= 0) {
        animal.mood = 'lunge';
        animal.timer = charge?.seconds ?? 0.42;
        animal.bitten = false;
      }
      break;
    case 'lunge':
      // Вплотную тормозит, чтобы не пролететь сквозь игрока.
      animal.speed = distance < kind.radius + 0.8 ? 0 : charge?.speed ?? 9.5;
      if (!animal.bitten && distance < kind.radius + 0.95 && (animal.foe ?? player).y - animal.y < 1.1) {
        animal.bitten = true;
        if (animal.foe) hurtDog(animal.foe, kind.damage!, animal);
        else hurtPlayer(kind.damage!, animal, kind.temper === 'hunter' ? 0.35 : 0.15);
      }
      if (animal.timer <= 0) {
        animal.mood = 'retreat';
        animal.timer = kind.id === 'fox' ? randomRange(2.6, 4) : randomRange(1.1, 2);
      }
      break;
    case 'retreat':
      // Отбегает по дуге и готовится к новому прыжку.
      animal.targetYaw = toPlayer + Math.PI + (animal.id % 2 ? 0.9 : -0.9);
      animal.speed = approach(animal.speed, kind.runSpeed * 0.6, 5, dt);
      if (animal.timer <= 0) {
        if (kind.temper === 'guard' && animal.anger <= 0) startWalking(animal);
        else animal.mood = 'hunt';
        // Через раз вспоминает, что главный тут человек.
        if (Math.random() < 0.3) animal.foe = null;
      }
      break;
  }
}

/** Удар по зверю: топор, пила, пуля или укус собаки. from: кто ударил. */
export function hitAnimal(animal: Animal, damage: number, isSaw = false, from: { x: number; z: number } = player): void {
  if (animal.mood === 'dead') return;
  const { kind } = animal;
  const byDog = from !== player;
  animal.health -= damage * (hasArtifact('bearClaw') && !byDog ? 1.33 : 1) * (kind.legend?.hide ?? 1);
  const fresh = clock.time - animal.hitAt > 0.25;
  animal.hitAt = clock.time;
  const distance = Math.hypot(animal.x - from.x, animal.z - from.z) || 1;
  const push = (isSaw ? 0.6 : byDog ? 2.5 : 5.5) / (0.6 + kind.radius);
  animal.pushX += ((animal.x - from.x) / distance) * push;
  animal.pushZ += ((animal.z - from.z) / distance) * push;
  if (fresh) {
    sounds.hit(animal);
    sounds.animal(kind.id, animal.x, animal.y, animal.z);
    // Клочья шерсти, без крови.
    burst(animal.x, animal.y + kind.radius * 1.4, animal.z, { count: 7, color: [0xd8c7b0, 0xb79f86], size: 0.05, speed: 2, life: 0.8, gravity: 4, flat: true });
  }
  if (animal.health <= 0) {
    die(animal);
    return;
  }
  if (!kind.temper || !isSurvivalOn()) {
    flee(animal, from.x, from.z, 6);
    return;
  }
  // Хозяин бьёт больнее собаки: зверь оборачивается к нему.
  if (!byDog && Math.random() < 0.5) animal.foe = null;
  animal.anger = 14;
  // Удар сбивает прыжок, но не медведю и не лосю.
  if (!isHunting(animal)) startHunt(animal);
  else if (animal.mood === 'windup' && kind.radius < 0.6 && !kind.legend && !isSaw) {
    animal.mood = 'retreat';
    animal.timer = 0.7;
  }
}

/** Через сколько секунд зверь поселится снова. */
const RESPAWN = 240;
/** Сколько лежит, прежде чем превратиться в мясо. */
const LIE = 1.3;

function die(animal: Animal): void {
  const { hunted } = session.save;
  animal.mood = 'dead';
  animal.timer = 0;
  animal.speed = 0;
  hunted[animal.species] = (hunted[animal.species] ?? 0) + 1;
  animal.foe = null;
  if (animal.kind.legend) {
    legendFallen(animal);
    commit();
    return;
  }
  // О метком выстреле герой скажет сам, см. rifle.ts.
  if (animal.kind.temper && !isRifleInHands()) heroSays('beastDown');
  commit();
}

function lieDead(animal: Animal, distance: number, dt: number): void {
  const before = animal.timer;
  animal.timer += dt;
  if (before < LIE && animal.timer >= LIE) {
    burst(animal.x, animal.y + 0.4, animal.z, {
      count: 22, color: [0xffffff, 0xf0e6d6], size: 0.16, speed: 1.8, gravity: -0.4, life: 0.9, drag: 2, spread: animal.kind.radius,
    });
    if (animal.kind.legend) dropTrophy(animal.kind.id, animal.x, animal.z);
    if (animal.kind.meat) dropMeat(animal.kind.meat, animal.x, animal.z);
  }
  if (animal.timer >= LIE) {
    animal.active = animal.near = false;
    const homeFar = Math.hypot(player.x - animal.homeX, player.z - animal.homeZ) > 60;
    if (!animal.kind.legend && animal.timer > RESPAWN && homeFar && distance > 60) revive(animal);
  }
}

/** Ставит зверя в точку живым и здоровым. */
export function placeAnimal(animal: Animal, x: number, z: number): void {
  animal.foe = null;
  Object.assign(animal, {
    x, z, y: groundHeight(x, z), mood: 'graze', timer: 2, speed: 0,
    health: animal.kind.health ?? 0, anger: 0,
  });
}

const revive = (animal: Animal): void => placeAnimal(animal, animal.homeX, animal.homeZ);

function startGrazing(animal: Animal): void {
  animal.mood = 'graze';
  animal.timer = randomRange(2, 7);
}

function startWalking(animal: Animal): void {
  animal.mood = 'walk';
  animal.timer = randomRange(5, 12);
  for (let attempt = 0; attempt < 8; attempt++) {
    const angle = Math.random() * TAU;
    const r = randomRange(4, animal.kind.legend ? 46 : HOME_RADIUS);
    animal.targetX = animal.homeX + Math.cos(angle) * r;
    animal.targetZ = animal.homeZ + Math.sin(angle) * r;
    if (suits(animal.kind, animal.targetX, animal.targetZ)) return;
  }
  startGrazing(animal);
}

function move(animal: Animal, dt: number): void {
  const { kind } = animal;
  const turn = Math.atan2(Math.sin(animal.targetYaw - animal.yaw), Math.cos(animal.targetYaw - animal.yaw));
  animal.yaw += clamp(turn, -1, 1) * TURN_SPEED[animal.mood] * dt;

  const next = {
    x: animal.x - (Math.sin(animal.yaw) * animal.speed - animal.pushX) * dt,
    z: animal.z - (Math.cos(animal.yaw) * animal.speed - animal.pushZ) * dt,
  };
  const fade = Math.exp(-dt * 7);
  animal.pushX *= fade;
  animal.pushZ *= fade;
  const bumped = animal.speed > 0.05 && collide(next, kind.radius);
  if (suits(kind, next.x, next.z)) {
    animal.x = next.x;
    animal.z = next.z;
  } else if (animal.speed > 0.05) {
    // Дальше нельзя: разворачиваемся к дому.
    animal.targetX = animal.homeX;
    animal.targetZ = animal.homeZ;
    animal.dangerX = animal.x + (animal.x - animal.homeX);
    animal.dangerZ = animal.z + (animal.z - animal.homeZ);
    if (animal.mood === 'walk') startGrazing(animal);
  }
  if (bumped) animal.yaw += pick([-1, 1]) * dt * 4;

  const ground = kind.ground === 'water' ? WATER_LEVEL - 0.05 : Math.max(groundHeight(animal.x, animal.z), WATER_LEVEL - 0.12);
  animal.y = approach(animal.y, ground, 12, dt);
  // Мелкие звери перебирают лапами чаще.
  animal.step += (animal.speed / Math.max(0.16, kind.radius)) * 1.15 * dt;
}

/** Зверь попал на глаза: записываем в журнал. */
function noticeAnimal(animal: Animal, distance: number): void {
  const { seenAnimals } = session.save;
  const known = seenAnimals[animal.species];
  if (distance > (known ? 13 : 16) || isHunting(animal)) return;
  const eye = eyePosition();
  const look = lookDirection();
  const dx = animal.x - eye.x;
  const dz = animal.z - eye.z;
  const length = Math.hypot(dx, dz) || 1;
  if ((dx * look.x + dz * look.z) / length < (known ? 0.88 : 0.75)) return;
  if (!animal.kind.legend) heroSays(SEEING[animal.kind.id]);
  if (known) return;
  seenAnimals[animal.species] = true;
  sounds.find();
  showToast(`Встретил зверя: ${animal.kind.name.toLowerCase()}`, 'good');
  commit();
}
