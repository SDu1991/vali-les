import { Matrix4, Quaternion, Euler, Vector3 } from 'three';
import { WHEELBARROW_CAPACITY } from '../../data/gear.ts';
import { cargoWeight } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { approach } from '../core/math.ts';
import { CART_WHEEL } from '../models/vehicleModels.ts';
import { YARD } from '../world/yard.ts';
import { collide, player } from './player.ts';
import { newPose, placeOnGround } from './quad.ts';
import { commit, session } from './session.ts';

/** Ручная тачка: первая техника лесоруба. Катишь перед собой, брёвна рядом грузятся в неё сами. */

export const cart = {
  /** Держит ли её игрок за ручки. */
  held: false,
  x: 0, z: 0, yaw: 0,
  pose: newPose(),
  /** Насколько приподняты ручки: 0 стоит на ножках, 1 едет. */
  lift: 0,
  wheelAngle: 0,
};

/** Сколько метров от игрока до середины тачки, когда он её катит. */
const AHEAD = 1.72;
const RADIUS = 0.42;
const LIFT_ANGLE = 0.2;

export const hasCart = (): boolean => Boolean(session.save.gear.wheelbarrow);
export const cartFreeSpace = (): number => WHEELBARROW_CAPACITY - cargoWeight(session.save.barrow);
export const cartLoad = (): number => cargoWeight(session.save.barrow) / WHEELBARROW_CAPACITY;
export const isCartAtSawmill = (): boolean =>
  hasCart() && Math.hypot(cart.x - YARD.sawmill.x, cart.z - (YARD.sawmill.z + 3)) < 19;

export function parkCart(x: number, z: number, yaw: number): void {
  Object.assign(cart, { x, z, yaw, held: false, lift: 0 });
  placeOnGround(cart.pose, x, z, yaw);
}

export function takeCart(): void {
  cart.held = true;
  // Встаём за ручки, лицом вдоль тачки.
  player.x = cart.x + Math.sin(cart.yaw) * AHEAD;
  player.z = cart.z + Math.cos(cart.yaw) * AHEAD;
  player.yaw = cart.yaw;
  player.velocityX = player.velocityZ = 0;
  sounds.log();
}

export function releaseCart(): void {
  if (!cart.held) return;
  cart.held = false;
  session.save.cart = { x: cart.x, z: cart.z, yaw: cart.yaw };
  sounds.log();
  commit();
}

let untilSqueak = 0;

export function updateCart(dt: number): void {
  if (!hasCart()) return;
  cart.lift = approach(cart.lift, cart.held ? 1 : 0, 9, dt);
  if (!cart.held) {
    keepPlayerOut();
    return;
  }
  // Гружёная тачка поворачивает тяжелее.
  const turn = Math.atan2(Math.sin(player.yaw - cart.yaw), Math.cos(player.yaw - cart.yaw));
  cart.yaw += turn * Math.min(1, dt * (11 - cartLoad() * 4));
  const next = { x: player.x - Math.sin(cart.yaw) * AHEAD, z: player.z - Math.cos(cart.yaw) * AHEAD };
  const free = { ...next };
  if (collide(next, RADIUS)) {
    // Тачка упёрлась в дерево: вместе с ней останавливается и лесоруб.
    player.x += next.x - free.x;
    player.z += next.z - free.z;
  }
  const moved = (next.x - cart.x) * -Math.sin(cart.yaw) + (next.z - cart.z) * -Math.cos(cart.yaw);
  cart.x = next.x;
  cart.z = next.z;
  cart.wheelAngle -= moved / CART_WHEEL.radius;
  placeOnGround(cart.pose, cart.x, cart.z, cart.yaw);

  untilSqueak -= Math.abs(moved);
  if (untilSqueak < 0) {
    untilSqueak = 3.2;
    sounds.squeak();
  }
}

/** Сквозь стоящую тачку не пройти. */
function keepPlayerOut(): void {
  const dx = player.x - cart.x;
  const dz = player.z - cart.z;
  const distance = Math.hypot(dx, dz);
  if (distance > 0.85 || distance < 0.01) return;
  player.x = cart.x + (dx / distance) * 0.85;
  player.z = cart.z + (dz / distance) * 0.85;
}

const position = new Vector3();
const turn = new Quaternion();
const euler = new Euler();
const one = new Vector3(1, 1, 1);
const pivot = new Matrix4();
const back = new Matrix4();
const tilt = new Matrix4();

/** Где стоит тачка вместе с наклоном: нужно и модели, и ладоням на ручках. */
export function cartMatrix(out: Matrix4): Matrix4 {
  const { x, y, z, pitch, yaw, roll } = cart.pose;
  out.compose(position.set(x, y, z), turn.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ')), one);
  pivot.makeTranslation(0, CART_WHEEL.y, CART_WHEEL.z);
  back.makeTranslation(0, -CART_WHEEL.y, -CART_WHEEL.z);
  return out.multiply(pivot).multiply(tilt.makeRotationX(-LIFT_ANGLE * cart.lift)).multiply(back);
}
