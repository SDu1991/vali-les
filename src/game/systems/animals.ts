import { ANIMALS, type AnimalKind } from '../../data/animals.ts';
import { showToast } from '../../store/gameStore.ts';
import { TAU, approach, clamp, pick, randomRange, seededRandom } from '../core/math.ts';
import {
  PLAY_RADIUS, WATER_LEVEL, distanceToPath, groundHeight, zoneAt,
} from '../world/terrain.ts';
import { collide, eyePosition, lookDirection, player } from './player.ts';
import { quad } from './quad.ts';
import { commit, isSawInHands, session } from './session.ts';
import { sounds } from '../core/audio.ts';

/** Поведение зверей: гуляют, щиплют траву, разглядывают игрока и убегают от шума. */

type Mood = 'graze' | 'walk' | 'watch' | 'flee';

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
  return height > WATER_LEVEL + 0.05;
}

function findHome(random: () => number, kind: AnimalKind, zone: number): { x: number; z: number } | null {
  for (let attempt = 0; attempt < 600; attempt++) {
    const angle = random() * TAU;
    const r = 30 + random() * 230;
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
    if (Math.hypot(animal.x - x, animal.z - z) < radius) flee(animal, x, z, randomRange(3, 5));
  }
}

function flee(animal: Animal, x: number, z: number, seconds: number): void {
  if (animal.mood !== 'flee') sounds.animal(animal.kind.id, animal.x, animal.y, animal.z);
  animal.mood = 'flee';
  animal.timer = Math.max(animal.timer, seconds);
  animal.dangerX = x;
  animal.dangerZ = z;
}

export function returnAnimalsHome(): void {
  for (const animal of animals) {
    Object.assign(animal, {
      x: animal.homeX, z: animal.homeZ, y: groundHeight(animal.homeX, animal.homeZ),
      mood: 'graze', speed: 0, timer: randomRange(1, 6),
    });
  }
}

export function updateAnimals(dt: number): void {
  for (const animal of animals) {
    const distance = Math.hypot(animal.x - player.x, animal.z - player.z);
    animal.active = distance < ACTIVE_DISTANCE;
    animal.near = distance < 35;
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
  const alarm = kind.shyDistance * playerNoise();
  if (kind.shyDistance > 0 && distance < alarm) flee(animal, player.x, player.z, 2);
  const toPlayer = Math.atan2(animal.x - player.x, animal.z - player.z);

  switch (animal.mood) {
    case 'flee': {
      const away = Math.atan2(animal.dangerX - animal.x, animal.dangerZ - animal.z);
      animal.targetYaw = away + Math.sin(animal.step * 0.13 + animal.id) * 0.4;
      animal.speed = approach(animal.speed, kind.runSpeed, 6, dt);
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
  if (kind.shyDistance === 0 && distance < 10 && animal.mood !== 'flee' && animal.mood !== 'watch' && animal.timer < 1) {
    animal.mood = 'watch';
    animal.timer = 0;
  }

  const curious = distance < 18 && animal.mood !== 'flee';
  const difference = Math.atan2(Math.sin(toPlayer - animal.yaw), Math.cos(toPlayer - animal.yaw));
  animal.gaze = approach(animal.gaze, curious && Math.abs(difference) < 1.9 ? clamp(difference, -1, 1) : 0, 4, dt);
}

function startGrazing(animal: Animal): void {
  animal.mood = 'graze';
  animal.timer = randomRange(2, 7);
}

function startWalking(animal: Animal): void {
  animal.mood = 'walk';
  animal.timer = randomRange(5, 12);
  for (let attempt = 0; attempt < 8; attempt++) {
    const angle = Math.random() * TAU;
    const r = randomRange(4, HOME_RADIUS);
    animal.targetX = animal.homeX + Math.cos(angle) * r;
    animal.targetZ = animal.homeZ + Math.sin(angle) * r;
    if (suits(animal.kind, animal.targetX, animal.targetZ)) return;
  }
  startGrazing(animal);
}

function move(animal: Animal, dt: number): void {
  const { kind } = animal;
  const turn = Math.atan2(Math.sin(animal.targetYaw - animal.yaw), Math.cos(animal.targetYaw - animal.yaw));
  animal.yaw += clamp(turn, -1, 1) * (animal.mood === 'flee' ? 7 : 3) * dt;

  const next = {
    x: animal.x - Math.sin(animal.yaw) * animal.speed * dt,
    z: animal.z - Math.cos(animal.yaw) * animal.speed * dt,
  };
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
  if (seenAnimals[animal.species] || distance > 16) return;
  const eye = eyePosition();
  const look = lookDirection();
  const dx = animal.x - eye.x;
  const dz = animal.z - eye.z;
  const length = Math.hypot(dx, dz) || 1;
  if ((dx * look.x + dz * look.z) / length < 0.75) return;
  seenAnimals[animal.species] = true;
  sounds.find();
  showToast(`Встретил зверя: ${animal.kind.name.toLowerCase()}`, 'good');
  commit();
}
