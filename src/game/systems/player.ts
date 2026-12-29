import { Vector3 } from 'three';
import { BAGS } from '../../data/gear.ts';
import { CAVE_LAKE } from '../../data/caves.ts';
import { ZONE } from '../../data/zones.ts';
import { cargoWeight } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { input } from '../core/input.ts';
import { approach, clamp } from '../core/math.ts';
import { PLAY_RADIUS, groundHeight, slopeAt, waterDepth, waterLevelAt, zoneAt } from '../world/terrain.ts';
import { seasonLook } from '../models/materials.ts';
import { forEachTreeNear } from '../world/forest.ts';
import { YARD } from '../world/yard.ts';
import { forEachObstacleNear, standingHeight } from '../world/obstacles.ts';
import { SP } from '../../data/species.ts';
import { caveWaterDepth, floorAt, isUnderground } from '../world/caves.ts';
import { cave, hitsCeiling, pushFromRock } from './caves.ts';
import { climbing, updateClimbing } from './buildings.ts';
import { collideWithParts, floorUnder } from './destruction.ts';
import { burst } from './particles.ts';
import { quad } from './quad.ts';
import { rifle } from './rifle.ts';
import { hasArtifact, session } from './session.ts';
import { cart, cartLoad } from './wheelbarrow.ts';

const EYE_HEIGHT = 1.68;
const BODY_RADIUS = 0.34;

export const player = {
  x: 0.6, y: 0, z: 9,
  /** Поворот головы: 0 смотрит на север (−z). */
  yaw: 0,
  pitch: -0.03,
  velocityX: 0, velocityY: 0, velocityZ: 0,
  airborne: false,
  /** Отброс от упавшего дерева. */
  knockX: 0, knockZ: 0,
  speed: 0,
  sprinting: false,
  /** Выдохся: бежать нельзя, пока не отдохнёт. */
  exhausted: false,
  /** Пройденный путь: по нему качаются камера и руки. */
  walked: 0,
  /** Тряска и наклон камеры, затухают сами. */
  shake: 0,
  roll: 0,
  /** Толчок от удара топором, 1 в момент касания. */
  kick: 0,
  /** Наклон головы при шаге вбок. */
  lean: 0,
  /** Скорость последнего приземления, м/с: survival.ts решает, больно ли это. */
  landing: 0,
  /** Просадка при приземлении, м. */
  dip: 0,
};

let untilStep = 0;

/** y нужен, если игрок сохранился в пещере: тогда пол ищем там, а не на вершине горы. */
export function resetPlayer(x = 0.6, z = 9, yaw = 0, y?: number): void {
  Object.assign(player, {
    x, z, yaw, y: y === undefined ? groundHeight(x, z) : floorAt(x, y, z), pitch: -0.03, velocityX: 0, velocityY: 0, velocityZ: 0,
    knockX: 0, knockZ: 0, airborne: false, shake: 0, roll: 0,
  });
}

export function addShake(amount: number): void {
  player.shake = Math.max(player.shake, amount);
}

const eye = new Vector3();
const look = new Vector3();

export function eyePosition(): Vector3 {
  return eye.set(player.x, player.y + EYE_HEIGHT, player.z);
}

/** Куда смотрит игрок. Единичный вектор. */
export function lookDirection(): Vector3 {
  const flat = Math.cos(player.pitch);
  return look.set(
    -Math.sin(player.yaw) * flat, Math.sin(player.pitch), -Math.cos(player.yaw) * flat,
  );
}

/** Выталкивает круг радиуса radius из деревьев и построек. Возвращает true при столкновении. */
export function collide(body: { x: number; z: number }, radius: number): boolean {
  let hit = false;
  // Под землёй деревья и камни остались высоко над головой.
  if (body === player && cave.inside) {
    pushFromRock(player, radius);
    return collideWithParts(player, radius);
  }
  if (body === player) pushFromRock(player, radius);
  forEachTreeNear(body.x, body.z, 5, (tree) => {
    if (tree.state === 'sapling') return;
    const dx = body.x - tree.x;
    const dz = body.z - tree.z;
    const distance = Math.hypot(dx, dz);
    const min = tree.radius * (tree.species === SP.grandpa ? 1.15 : 1.05) + radius;
    if (distance < min && distance > 1e-4) {
      body.x = tree.x + (dx / distance) * min;
      body.z = tree.z + (dz / distance) * min;
      hit = true;
    }
  });
  forEachObstacleNear(body.x, body.z, (obstacle) => {
    // На низкие препятствия можно запрыгнуть и пройти поверху.
    if (body === player && player.y > obstacle.top - 0.25) return;
    const dx = body.x - obstacle.x;
    const dz = body.z - obstacle.z;
    const distance = Math.hypot(dx, dz);
    const min = obstacle.radius + radius;
    if (distance < min && distance > 1e-4) {
      body.x = obstacle.x + (dx / distance) * min;
      body.z = obstacle.z + (dz / distance) * min;
      hit = true;
    }
  });
  if (collideWithParts(body, radius)) hit = true;
  const r = Math.hypot(body.x, body.z);
  if (r > PLAY_RADIUS) {
    body.x *= PLAY_RADIUS / r;
    body.z *= PLAY_RADIUS / r;
  }
  return hit;
}

/** Сколько воды над ногами: и в озере, и в пещере. */
export function waterUnder(x: number, y: number, z: number): number {
  if (isUnderground(x, y, z)) return caveWaterDepth(x, y, z);
  return Math.min(waterDepth(x, z), waterLevelAt(x, z) - y + 0.05);
}
export const isWet = (): boolean => waterUnder(player.x, player.y, player.z) > 0.05;

/** В глубокой воде ноги не достают до дна: держимся на полметра ниже поверхности. */
const swimHeight = (): number =>
  (cave.inside ? (caveWaterDepth(player.x, player.y, player.z) > 0 ? CAVE_LAKE.level : -Infinity) : waterLevelAt(player.x, player.z)) - 0.55;

/** Куда игрок хочет идти: клавиши плюс джойстик, каждая ось от −1 до 1. */
export function moveIntent(): { right: number; forward: number } {
  const { keys, joystick } = input;
  const axis = (plus: string[], minus: string[]): number =>
    Number(plus.some((k) => keys.has(k))) - Number(minus.some((k) => keys.has(k)));
  return {
    right: clamp(axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) + joystick.x, -1, 1),
    forward: clamp(axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) - joystick.y, -1, 1),
  };
}

/** Применяет накопленный поворот мыши или пальца. */
export function updateLook(): void {
  // Через прицел взгляд движется спокойнее.
  const calm = 1 - rifle.aim * 0.5;
  player.yaw -= input.lookX * calm;
  player.pitch = clamp(player.pitch - input.lookY * calm, -1.45, 1.4);
  input.lookX = 0;
  input.lookY = 0;
}

export function updateWalking(dt: number): void {
  if (climbing.ladder) {
    player.sprinting = false;
    updateClimbing(dt, input.keys.has('Space'));
    return;
  }
  const { gear, bag, inventory } = session.save;
  let { right, forward } = moveIntent();
  const length = Math.hypot(right, forward);
  if (length > 1) {
    right /= length;
    forward /= length;
  }

  const depth = waterUnder(player.x, player.y, player.z);
  const inWater = isWet();
  const load = cargoWeight(inventory) / BAGS[bag]!.capacity;
  const joystickFull = Math.hypot(input.joystick.x, input.joystick.y) > 0.93;
  player.sprinting =
    !player.exhausted && (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || joystickFull);
  const speed =
    (player.sprinting ? 9.4 : 6.3) *
    (gear.boots2 ? 1.3 : gear.boots1 ? 1.15 : 1) *
    (hasArtifact('swiftBoots') ? 1.1 : 1) *
    (1 - load * 0.12) *
    (1 - rifle.aim * 0.5) *
    (cart.held ? 0.94 - cartLoad() * 0.2 : 1) *
    (inWater && !gear.boots2 ? (depth > 0.35 ? 0.6 : 0.82) : 1);

  // Разворачиваем желание «вперёд и вправо» по направлению взгляда.
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  const grip = player.airborne ? 3 : 11;
  const wishX = right * cos - forward * sin;
  const wishZ = -right * sin - forward * cos;
  const climb = player.airborne ? 1 : climbFactor(wishX, wishZ);
  player.velocityX = approach(player.velocityX, wishX * speed * climb, grip, dt);
  player.velocityZ = approach(player.velocityZ, wishZ * speed * climb, grip, dt);
  player.x += (player.velocityX + player.knockX) * dt;
  player.z += (player.velocityZ + player.knockZ) * dt;
  player.knockX *= Math.exp(-dt * 5);
  player.knockZ *= Math.exp(-dt * 5);
  collide(player, BODY_RADIUS);
  avoidQuad();

  const ground = Math.max(
    floorAt(player.x, player.y, player.z), swimHeight(), cave.inside ? -Infinity : standingHeight(player.x, player.y, player.z),
    floorUnder(player.x, player.y, player.z),
  );
  if (input.keys.has('Space') && !player.airborne && !cart.held) {
    player.velocityY = 5;
    player.airborne = true;
  }
  if (player.airborne) {
    player.velocityY -= 14 * dt;
    if (player.velocityY > 0 && hitsCeiling(player.x, player.y, player.z)) player.velocityY = 0;
    player.y += player.velocityY * dt;
    if (player.y <= ground) {
      player.y = ground;
      player.airborne = false;
      player.dip = clamp(-player.velocityY * 0.018, 0, 0.16);
      player.landing = -player.velocityY;
      footstep();
    }
  } else if (player.y - ground > 0.55) {
    player.airborne = true; // Шагнули с камня или края ямы.
    player.velocityY = 0;
  } else {
    player.y = approach(player.y, ground, 16, dt);
  }

  player.speed = Math.hypot(player.velocityX, player.velocityZ);
  player.walked += player.speed * dt;
  untilStep += player.speed * dt;
  if (untilStep > (player.sprinting ? 2.9 : 2.2) && !player.airborne) {
    untilStep = 0;
    footstep();
  }
}

/** В гору идёшь медленнее, а на отвесную стену не забраться вовсе. */
function climbFactor(x: number, z: number): number {
  const length = Math.hypot(x, z);
  if (length < 0.05) return 1;
  const step = 1.1;
  const rise = (floorAt(player.x + (x / length) * step, player.y + 0.4, player.z + (z / length) * step) - floorAt(player.x, player.y, player.z)) / step;
  if (rise <= 0.15) return 1;
  // В пещере всегда есть за что ухватиться рукой.
  if (cave.inside) return Math.max(0.5, 1 - (rise - 0.15) * 0.4);
  return rise > 1.55 ? 0.12 : 1 - (rise - 0.15) * 0.46;
}

function avoidQuad(): void {
  if (!session.save.gear.quad) return;
  const dx = player.x - quad.x;
  const dz = player.z - quad.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1.15 && distance > 0.01) {
    player.x = quad.x + (dx / distance) * 1.15;
    player.z = quad.z + (dz / distance) * 1.15;
  }
}

/** В избе под ногами доски. */
const isOnFloor = (): boolean => Math.abs(player.x - YARD.cabin.x) < 2.6 && Math.abs(player.z - YARD.cabin.z) < 2.2;

function footstep(): void {
  const effort = Math.min(1, player.speed / 9);
  if (isWet()) {
    sounds.step('water', effort);
    burst(player.x, player.y + waterUnder(player.x, player.y, player.z) + 0.05, player.z, { count: 5, color: 0xcfe6e2, speed: 1.5, life: 0.5 });
  } else if (cave.inside) sounds.step('stone', effort);
  else if (player.y > groundHeight(player.x, player.z) + 0.2 || isOnFloor()) {
    sounds.step('wood', effort); // Идём по бревну или камню.
  } else {
    const zone = zoneAt(player.x, player.z);
    const stony = slopeAt(player.x, player.z) > 0.7 || (zone === ZONE.rocks && Math.random() < 0.5);
    const snowy = zone === ZONE.north || player.y > 42 || seasonLook.uSnow.value > 0.6;
    sounds.step(stony ? 'stone' : snowy ? 'snow' : 'ground', effort);
  }
}

/** Тряска и наклон камеры плавно проходят. */
export function settleCamera(dt: number): void {
  player.shake *= Math.exp(-dt * 5.5);
  player.roll *= Math.exp(-dt * 3);
  player.kick *= Math.exp(-dt * 13);
  player.dip *= Math.exp(-dt * 9);
  const aside = player.velocityX * Math.cos(player.yaw) - player.velocityZ * Math.sin(player.yaw);
  player.lean = approach(player.lean, quad.riding ? 0 : clamp(-aside * 0.0032, -0.026, 0.026), 7, dt);
}
