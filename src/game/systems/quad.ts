import { ZONE } from '../../data/zones.ts';
import { TRAILER_CAPACITY } from '../../data/gear.ts';
import { cargoWeight } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { input } from '../core/input.ts';
import { approach, clamp } from '../core/math.ts';
import { groundHeight, waterDepth, waterLevelAt, zoneAt } from '../world/terrain.ts';
import { YARD } from '../world/yard.ts';
import { burst } from './particles.ts';
import { ram } from './destruction.ts';
import { addShake, collide, moveIntent, player } from './player.ts';
import { commit, session } from './session.ts';

/** Положение модели на неровной земле. */
export interface Pose {
  x: number; y: number; z: number;
  pitch: number; yaw: number; roll: number;
}

export const newPose = (): Pose => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 });

export const quad = {
  riding: false,
  x: 13, z: 12,
  yaw: Math.PI,
  speed: 0,
  wheelAngle: 0,
  trailerYaw: Math.PI,
  body: newPose(),
  trailer: newPose(),
};

const TOP_SPEED = 13.5;

export const trailerCapacity = (): number =>
  session.save.gear.bigTrailer ? TRAILER_CAPACITY.big : TRAILER_CAPACITY.small;

export const trailerFreeSpace = (): number =>
  trailerCapacity() - cargoWeight(session.save.trailer);

export const isTrailerAtSawmill = (): boolean =>
  Boolean(session.save.gear.quad) &&
  Math.hypot(quad.trailer.x - YARD.sawmill.x, quad.trailer.z - (YARD.sawmill.z + 3)) < 19;

/** Наклоняет модель по земле: смотрим высоту спереди, сзади и по бокам. */
export function placeOnGround(pose: Pose, x: number, z: number, yaw: number): void {
  const step = 0.8;
  const forwardX = -Math.sin(yaw) * step;
  const forwardZ = -Math.cos(yaw) * step;
  pose.x = x;
  pose.z = z;
  pose.y = Math.max(groundHeight(x, z), waterLevelAt(x, z) - 0.35) + 0.02;
  pose.yaw = yaw;
  pose.pitch = Math.atan2(
    groundHeight(x + forwardX, z + forwardZ) - groundHeight(x - forwardX, z - forwardZ), 2 * step,
  );
  pose.roll = Math.atan2(
    groundHeight(x - forwardZ, z + forwardX) - groundHeight(x + forwardZ, z - forwardX), 2 * step,
  );
}

/** Точка, где прицеп цепляется к квадроциклу. */
const hitch = (): { x: number; z: number } => ({
  x: quad.x + Math.sin(quad.yaw),
  z: quad.z + Math.cos(quad.yaw),
});

function placeModels(): void {
  placeOnGround(quad.body, quad.x, quad.z, quad.yaw);
  const { x, z } = hitch();
  const length = session.save.gear.bigTrailer ? 2.6 : 2.1;
  placeOnGround(
    quad.trailer,
    x + Math.sin(quad.trailerYaw) * length, z + Math.cos(quad.trailerYaw) * length,
    quad.trailerYaw,
  );
}

export function parkQuad(x: number, z: number, yaw: number): void {
  Object.assign(quad, { x, z, yaw, trailerYaw: yaw, speed: 0, riding: false });
  placeModels();
}

export function mountQuad(): void {
  quad.riding = true;
  quad.speed = 0;
  player.yaw = quad.yaw;
  player.pitch = -0.2;
  sounds.engineStart();
}

export function dismountQuad(): void {
  quad.riding = false;
  quad.speed = 0;
  player.x = quad.x + Math.cos(quad.yaw) * 1.6;
  player.z = quad.z - Math.sin(quad.yaw) * 1.6;
  player.velocityX = player.velocityZ = 0;
  session.save.quad = { x: quad.x, z: quad.z, yaw: quad.yaw };
  commit();
}

let hornPressed = false;

export function updateDriving(dt: number): void {
  const { right, forward } = moveIntent();
  const goal = forward > 0 ? TOP_SPEED * forward : 5 * forward;
  quad.speed = approach(quad.speed, goal, forward ? 0.9 : 1.6, dt);
  const inWater = waterDepth(quad.x, quad.z) > 0;
  // В крутую гору мотор не тянет.
  const rise = Math.sin(quad.body.pitch) * Math.sign(quad.speed);
  if (rise > 0.3) quad.speed *= Math.exp(-dt * (rise - 0.3) * 7);
  if (inWater) quad.speed *= Math.exp(-dt * 1.6);

  // Руль работает только на ходу, а задним ходом наоборот.
  const turn = -right * 1.7 * clamp(quad.speed / 5, -1, 1) * dt;
  quad.yaw += turn;
  player.yaw += turn;
  quad.x -= Math.sin(quad.yaw) * quad.speed * dt;
  quad.z -= Math.cos(quad.yaw) * quad.speed * dt;
  if (Math.abs(quad.speed) > 7 && Math.hypot(quad.x, quad.z) < 40) {
    // На скорости квадроцикл проламывает забор и мебель, но теряет ход.
    const broken = ram(quad.x, quad.z, 1.15, Math.abs(quad.speed));
    if (broken) {
      quad.speed *= 0.86 ** Math.min(4, broken);
      addShake(0.35);
    }
  }
  if (collide(quad, 0.85)) {
    if (Math.abs(quad.speed) > 6) {
      sounds.bonk();
      addShake(0.4);
    }
    quad.speed *= Math.exp(-dt * 12);
  }

  // Прицеп тянется за сцепкой, но не складывается сильнее 1.2 радиана.
  const { x, z } = hitch();
  quad.trailerYaw = Math.atan2(quad.trailer.x - x, quad.trailer.z - z);
  const difference = quad.trailerYaw - quad.yaw;
  const bend = Math.atan2(Math.sin(difference), Math.cos(difference));
  if (Math.abs(bend) > 1.2) quad.trailerYaw = quad.yaw + Math.sign(bend) * 1.2;
  placeModels();
  quad.wheelAngle -= (quad.speed * dt) / 0.34;

  if (Math.abs(quad.speed) > 5 && Math.random() < dt * 14) {
    const snow = zoneAt(quad.x, quad.z) === ZONE.north;
    burst(x, groundHeight(x, z) + 0.15, z, {
      count: 1, color: snow ? 0xffffff : inWater ? 0x9fb0a0 : 0xb59f7a,
      size: 0.12, speed: 1, gravity: 1, life: 0.8, spread: 0.4,
    });
  }

  player.x = quad.x;
  player.z = quad.z;
  player.y = quad.body.y + 0.55;
  if (input.attack && !hornPressed) sounds.horn();
  hornPressed = input.attack;
}
