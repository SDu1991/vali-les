import { Quaternion, Vector3 } from 'three';
import { showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { clock, later } from '../core/clock.ts';
import { randomRange, smoothstep } from '../core/math.ts';
import { groundHeight } from '../world/terrain.ts';
import { parts, structures, type Matter, type Part, type Structure } from '../world/structures.ts';
import { burst } from './particles.ts';
import { player } from './player.ts';
import { YARD } from '../world/yard.ts';
import { session } from './session.ts';
import { STEPANYCH_GRUMBLES } from '../../data/phrases.ts';
import { say } from './voice.ts';

/**
 * Разрушение построек. Удар ломает деталь, она отлетает и падает по законам физики.
 * Потом проверяем, что держалось на ней: лишившись опоры, рушится и крыша, и стена.
 * Позже Степаныч всё чинит.
 */

/** Обломок: твёрдое тело с вращением. Длинная доска ломается на два обломка. */
export interface Debris {
  part: Part;
  /** 0: целая деталь или первая половина, 1: вторая половина. */
  piece: 0 | 1;
  position: Vector3;
  turn: Quaternion;
  half: Vector3;
  /** Во сколько раз сжата геометрия детали: у половины доски одна ось вдвое короче. */
  scale: Vector3;
  velocity: Vector3;
  spin: Vector3;
  asleep: boolean;
  /** Сколько секунд почти не движется. */
  calm: number;
  /** 0…1, пока деталь летит обратно на место. −1, если не чинится. */
  repair: number;
  fromPosition: Vector3;
  fromTurn: Quaternion;
}

export const debris: Debris[] = [];
/** Растёт, когда обломки появились, сдвинулись или исчезли: сцена обновляет их положение. */
export const rubble = { version: 0, moving: false };

const GRAVITY = 13;
/** Доля опор, без которой деталь ещё держится. */
const ENOUGH_SUPPORT = 0.45;
/** Через сколько секунд после последнего удара Степаныч берётся за молоток. */
const REPAIR_AFTER = 75;
/** Лесные постройки кто-то чинит, только когда игрок ушёл далеко. */
const WILD_REPAIR = { after: 240, distance: 90 };

const DUST: Record<Matter, number[]> = {
  wood: [0xd9b184, 0xb98a5e, 0xf0d9b4], metal: [0xc8d2d8, 0xffd98a], glass: [0xe6f8fc, 0xffffff], stone: [0xc9c9c4, 0xa9a9a4],
};

let lastGrumble = -60;

/** Бьёт по детали. Возвращает true, если она сломалась. */
export function damagePart(part: Part, amount: number, from: Vector3, force = 1): boolean {
  if (part.state !== 'whole') return false;
  part.structure.hitAt = clock.time;
  part.health -= amount;
  const { x, y, z } = part.home;
  if (part.health > 0) {
    if (part.matter === 'metal') sounds.breakMetal(part.home);
    else sounds.log();
    return false;
  }
  burst(x, y, z, { count: part.matter === 'glass' ? 16 : 9, color: DUST[part.matter], size: 0.06, speed: 2.6, life: 1, spread: Math.min(0.6, part.half.length() * 0.4) });
  const size = Math.min(1.6, part.half.length());
  if (part.matter === 'glass') sounds.breakGlass(part.home);
  else if (part.matter === 'metal') sounds.breakMetal(part.home);
  else sounds.breakWood(size, part.home);
  session.save.broken++;
  release(part, from, force);
  settle(part);
  if (!part.structure.wild && clock.time - lastGrumble > 40) {
    lastGrumble = clock.time;
    const index = Math.floor(Math.random() * STEPANYCH_GRUMBLES.length);
    const place = { x: YARD.shop.x, y: 2, z: YARD.shop.z };
    later(0.6, () => {
      if (!say(`stepanych-grumble-${index}`, { place, echo: 0.3 })) showToast(`Степаныч: «${STEPANYCH_GRUMBLES[index]}»`);
    });
  }
  return true;
}

/** Деталь срывается с места и летит от удара. */
function release(part: Part, from: Vector3 | null, force: number): void {
  part.state = 'loose';
  part.health = 0;
  const push = from
    ? part.home.clone().sub(from).setY(0).normalize().multiplyScalar(randomRange(1.4, 2.6) * force).setY(randomRange(0.8, 1.8) * force)
    : new Vector3(randomRange(-0.5, 0.5), 0, randomRange(-0.5, 0.5));
  const longest = Math.max(part.half.x, part.half.y, part.half.z);
  const axis = part.half.x === longest ? 'x' : part.half.y === longest ? 'y' : 'z';
  // Длинное ломается пополам, если по нему ударили.
  const pieces = from && longest > 1.1 && part.matter !== 'metal' ? 2 : 1;
  for (let i = 0; i < pieces; i++) {
    const half = part.half.clone();
    const scale = new Vector3(1, 1, 1);
    const position = part.home.clone();
    if (pieces === 2) {
      half[axis] /= 2;
      scale[axis] = 0.5;
      position.add(new Vector3().setComponent('xyz'.indexOf(axis), (i ? 1 : -1) * half[axis]).applyQuaternion(part.homeTurn));
    }
    debris.push({
      part, piece: i as 0 | 1, position, turn: part.homeTurn.clone(), half, scale,
      velocity: push.clone().add(new Vector3(randomRange(-0.4, 0.4), 0, randomRange(-0.4, 0.4))),
      spin: new Vector3(randomRange(-1, 1), randomRange(-1, 1), randomRange(-1, 1)).multiplyScalar(from ? 2.4 * force : 0.7),
      asleep: false, calm: 0, repair: -1, fromPosition: new Vector3(), fromTurn: new Quaternion(),
    });
  }
  rubble.version++;
}

/** После поломки проверяем соседей: устоят ли. Обвал идёт волной, а не весь сразу. */
function settle(broken: Part): void {
  const structure = broken.structure;
  const connected = new Set<Part>();
  const queue = structure.parts.filter((p) => p.state === 'whole' && p.grounded);
  queue.forEach((p) => connected.add(p));
  while (queue.length) {
    for (const next of queue.pop()!.touching) {
      if (next.state === 'whole' && !connected.has(next)) {
        connected.add(next);
        queue.push(next);
      }
    }
  }
  // Высокая вышка не устоит на половине ног, даже если они связаны перекладинами.
  const legs = structure.parts.filter((p) => p.name === 'Опора' && p.grounded);
  if (legs.length > 2 && legs.filter((p) => p.state === 'whole').length <= legs.length / 2) connected.clear();
  const affected = new Set([...structure.parts, ...broken.touching]);
  for (const part of affected) {
    if (part.state !== 'whole' || part.grounded) continue;
    const support = part.base.filter((p) => p.state === 'whole').length / Math.max(1, part.base.length);
    const hangs = part.structure === structure && !connected.has(part);
    if (!hangs && support >= ENOUGH_SUPPORT) continue;
    later(randomRange(0.05, 0.28), () => {
      if (part.state !== 'whole') return;
      release(part, null, 1);
      settle(part);
    });
  }
}

/* ---------- Физика обломков ---------- */

const corner = new Vector3();
const arm = new Vector3();
const pointSpeed = new Vector3();
const impulse = new Vector3();
const turnStep = new Quaternion();

export function updateDestruction(dt: number): void {
  rubble.moving = false;
  for (const body of debris) {
    if (body.repair >= 0) returnHome(body, dt);
    else if (!body.asleep) simulate(body, Math.min(dt, 1 / 30));
    else continue;
    rubble.moving = true;
  }
  if (rubble.moving) rubble.version++;
  for (let i = debris.length - 1; i >= 0; i--) if (debris[i]!.repair >= 1) debris.splice(i, 1);
  for (const structure of structures) considerRepair(structure);
}

function simulate(body: Debris, dt: number): void {
  const { position, turn, half, velocity, spin } = body;
  velocity.y -= GRAVITY * dt;
  position.addScaledVector(velocity, dt);
  const angle = spin.length() * dt;
  if (angle > 1e-6) turn.premultiply(turnStep.setFromAxisAngle(arm.copy(spin).normalize(), angle)).normalize();

  // Момент инерции считаем как у шара такого же размера: для обломков этого достаточно.
  const inertia = 0.45 * half.lengthSq() + 0.01;
  let deepest = 0;
  let landed = false;
  for (let i = 0; i < 8; i++) {
    arm.set(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, i & 4 ? half.z : -half.z).applyQuaternion(turn);
    corner.copy(position).add(arm);
    const depth = groundHeight(corner.x, corner.z) + 0.02 - corner.y;
    if (depth <= 0) continue;
    landed = true;
    deepest = Math.max(deepest, depth);
    pointSpeed.crossVectors(spin, arm).add(velocity);
    if (pointSpeed.y >= 0) continue;
    // Толчок от земли вверх и трение вбок, приложенные к углу.
    const hit = -pointSpeed.y;
    const bounce = hit > 1.6 ? 0.28 : 0;
    const lift = ((1 + bounce) * hit) / (1 + (arm.x * arm.x + arm.z * arm.z) / inertia);
    impulse.set(-pointSpeed.x, 0, -pointSpeed.z).multiplyScalar(0.45).clampLength(0, lift * 0.75).setY(lift).multiplyScalar(0.5);
    velocity.add(impulse);
    spin.addScaledVector(arm.cross(impulse), 1 / inertia);
    if (hit > 2.6 && body.calm === 0) knock(body, hit);
  }
  position.y += deepest * 0.6;
  if (landed) {
    const drag = Math.exp(-dt * 2.4);
    spin.multiplyScalar(drag);
    velocity.x *= drag;
    velocity.z *= drag;
  }
  spin.clampLength(0, 12);
  body.calm = landed && velocity.length() < 0.5 && spin.length() < 0.7 ? body.calm + dt : 0;
  if (body.calm > 0.5) body.asleep = true;
}

let lastKnock = 0;
/** Стук упавшей доски. Не чаще 12 раз в секунду, иначе обвал превращается в шум. */
function knock({ part, position }: Debris, hit: number): void {
  if (clock.time - lastKnock < 0.08) return;
  lastKnock = clock.time;
  if (part.matter === 'metal') sounds.breakMetal(position);
  else if (part.matter !== 'glass') sounds.breakWood(Math.min(1.2, hit * 0.15), position);
  burst(position.x, position.y, position.z, { count: 3, color: [0xe0d0b0, 0xece1c6], size: 0.1, speed: 0.9, gravity: 0.6, life: 0.9, drag: 1.5, spread: 0.3 });
}

/* ---------- Ремонт ---------- */

function considerRepair(structure: Structure): void {
  const { wild, hitAt } = structure;
  if (hitAt < 0 || clock.time - hitAt < (wild ? WILD_REPAIR.after : REPAIR_AFTER) || !structure.parts.some((p) => p.state === 'loose')) return;
  const distance = Math.hypot(player.x - structure.x, player.z - structure.z);
  // При игроке внутри не чиним, чтобы не замуровать его.
  if (distance < (wild ? WILD_REPAIR.distance : structure.radius + 1.5)) return;
  structure.hitAt = clock.time;
  const order = structure.parts.filter((p) => p.state === 'loose').sort((a, b) => a.home.y - b.home.y);
  const pace = Math.min(0.12, 5 / order.length);
  order.forEach((part, i) => {
    part.state = 'returning';
    later(i * pace, () => {
      for (const body of debris) {
        if (body.part !== part || body.repair >= 0) continue;
        body.repair = 0;
        body.fromPosition.copy(body.position);
        body.fromTurn.copy(body.turn);
      }
      if (i % 4 === 0 && distance < 60) sounds.hammer(part.home);
    });
  });
  if (distance < 60) showToast(`${structure.name}: Степаныч всё починил. И вздохнул`);
}

const goal = new Vector3();

/** Деталь летит обратно на место, как в кино задом наперёд. */
function returnHome(body: Debris, dt: number): void {
  const { part, piece, half, scale } = body;
  body.repair = Math.min(1, body.repair + dt / 0.55);
  const t = smoothstep(0, 1, body.repair);
  goal.copy(part.home);
  for (const axis of ['x', 'y', 'z'] as const) {
    if (scale[axis] === 1) continue;
    goal.add(arm.set(0, 0, 0).setComponent('xyz'.indexOf(axis), (piece ? 1 : -1) * half[axis]).applyQuaternion(part.homeTurn));
  }
  body.position.lerpVectors(body.fromPosition, goal, t);
  body.position.y += Math.sin(t * Math.PI) * 0.8;
  body.turn.slerpQuaternions(body.fromTurn, part.homeTurn, t);
  if (body.repair >= 1 && part.state === 'returning') {
    part.state = 'whole';
    part.health = part.maxHealth;
  }
}

/** Новая игра: всё целое. */
export function rebuildAll(): void {
  debris.length = 0;
  for (const part of parts) {
    part.state = 'whole';
    part.health = part.maxHealth;
  }
  rubble.version++;
}

/* ---------- Прицел, столкновения, удары стволом и квадроциклом ---------- */

const local = new Vector3();
const localRay = new Vector3();
const inverse = new Quaternion();

/** Ближайшая целая деталь на луче взгляда. */
export function aimAtPart(eye: Vector3, direction: Vector3, reach: number): { part: Part; distance: number } | null {
  let best: { part: Part; distance: number } | null = null;
  for (const structure of structures) {
    if (Math.hypot(structure.x - eye.x, structure.z - eye.z) > structure.radius + reach) continue;
    for (const part of structure.parts) {
      if (part.state !== 'whole') continue;
      inverse.copy(part.homeTurn).invert();
      local.copy(eye).sub(part.home).applyQuaternion(inverse);
      localRay.copy(direction).applyQuaternion(inverse);
      const distance = rayBox(part.half);
      if (distance < reach && distance < (best?.distance ?? Infinity)) best = { part, distance };
    }
  }
  return best;
}

/** Где луч local + localRay·t входит в коробку. */
function rayBox(half: Vector3): number {
  let near = 0;
  let far = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const speed = localRay[axis] || 1e-9;
    const a = (-half[axis] - local[axis]) / speed;
    const b = (half[axis] - local[axis]) / speed;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : Infinity;
}

const BODY_LEVELS = [0.55, 1, 1.5];

/** Выталкивает человека или квадроцикл из целых деталей. */
export function collideWithParts(body: { x: number; z: number; y?: number }, radius: number): boolean {
  let hit = false;
  for (const structure of structures) {
    if (Math.hypot(structure.x - body.x, structure.z - body.z) > structure.radius + radius) continue;
    for (const part of structure.parts) {
      if (part.state !== 'whole') continue;
      const { home, half } = part;
      const span = half.length() + radius;
      if (Math.abs(home.x - body.x) > span || Math.abs(home.z - body.z) > span) continue;
      const feet = body.y ?? groundHeight(body.x, body.z);
      inverse.copy(part.homeTurn).invert();
      for (const level of BODY_LEVELS) {
        local.set(body.x - home.x, feet + level - home.y, body.z - home.z).applyQuaternion(inverse);
        corner.set(
          Math.max(-half.x, Math.min(half.x, local.x)), Math.max(-half.y, Math.min(half.y, local.y)),
          Math.max(-half.z, Math.min(half.z, local.z)),
        );
        arm.copy(local).sub(corner);
        let gap = arm.length();
        if (gap >= radius) continue;
        if (gap < 1e-4) {
          // Середина тела уже внутри: выходим через ближайшую стенку.
          const axis = (['x', 'y', 'z'] as const).reduce((m, k) => (half[k] - Math.abs(local[k]) < half[m] - Math.abs(local[m]) ? k : m));
          arm.set(0, 0, 0)[axis] = Math.sign(local[axis]) || 1;
          gap = -(half[axis] - Math.abs(local[axis]));
        } else arm.divideScalar(gap);
        arm.applyQuaternion(part.homeTurn);
        const flat = Math.hypot(arm.x, arm.z);
        if (flat < 0.25) continue; // Пол и потолок в сторону не толкают.
        body.x += (arm.x / flat) * (radius - gap);
        body.z += (arm.z / flat) * (radius - gap);
        hit = true;
      }
    }
  }
  return hit;
}

/** Высота целой доски, пола или помоста под ногами, иначе −∞. */
export function floorUnder(x: number, y: number, z: number): number {
  let height = -Infinity;
  for (const structure of structures) {
    if (Math.hypot(structure.x - x, structure.z - z) > structure.radius) continue;
    for (const part of structure.parts) {
      if (!part.walk || part.state !== 'whole') continue;
      const top = part.home.y + part.half.y;
      if (top > y + 0.45 || top < height) continue;
      inverse.copy(part.homeTurn).invert();
      local.set(x - part.home.x, 0, z - part.home.z).applyQuaternion(inverse);
      if (Math.abs(local.x) < part.half.x + 0.12 && Math.abs(local.z) < part.half.z + 0.12) height = top;
    }
  }
  return height;
}

/** Быстрый квадроцикл таранит всё, что перед ним. Возвращает, сколько деталей сломал. */
export function ram(x: number, z: number, radius: number, speed: number): number {
  let count = 0;
  const from = new Vector3(x, 0, z);
  for (const structure of structures) {
    if (Math.hypot(structure.x - x, structure.z - z) > structure.radius + radius) continue;
    for (const part of structure.parts) {
      if (part.state !== 'whole' || part.home.y - groundHeight(x, z) > 1.7 || part.half.y < 0.06 && part.home.y < 0.12) continue;
      if (distanceTo(part, x, z) < radius && damagePart(part, speed * 0.4, from, 1.6)) count++;
    }
  }
  return count;
}

/** Расстояние от точки на высоте пояса до детали. */
function distanceTo(part: Part, x: number, z: number): number {
  inverse.copy(part.homeTurn).invert();
  local.set(x - part.home.x, 0, z - part.home.z).applyQuaternion(inverse);
  const { half } = part;
  return Math.hypot(
    Math.max(0, Math.abs(local.x) - half.x), Math.max(0, Math.abs(local.y) - half.y), Math.max(0, Math.abs(local.z) - half.z),
  );
}

/** Упавший ствол крушит всё вдоль своей длины. */
export function crushAlong(x: number, z: number, dx: number, dz: number, length: number, radius: number): void {
  for (const structure of structures) {
    for (const part of structure.parts) {
      const px = part.home.x - x;
      const pz = part.home.z - z;
      const along = px * dx + pz * dz;
      if (along < 0 || along > length) continue;
      const reach = Math.min(1.2, Math.max(part.half.x, part.half.z)) + radius + 0.3;
      if (Math.abs(px * dz - pz * dx) < reach) damagePart(part, 20, new Vector3(x, 0, z), 0.7);
    }
  }
}
