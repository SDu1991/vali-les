import { BAGS } from '../../data/gear.ts';
import { CAVE_LAKE } from '../../data/caves.ts';
import { BREATH, SWIM } from '../../data/survival.ts';
import { showToast } from '../../store/gameStore.ts';
import { cargoWeight } from '../../store/save.ts';
import { setMuffled, sounds } from '../core/audio.ts';
import { clock } from '../core/clock.ts';
import { input } from '../core/input.ts';
import { approach, clamp, randomRange, smoothstep } from '../core/math.ts';
import { caveWaterDepth, floorAt } from '../world/caves.ts';
import { riverFlowAt } from '../world/rivers.ts';
import { waterDepth, waterLevelAt } from '../world/terrain.ts';
import { cave, hitsCeiling } from './caves.ts';
import { burst } from './particles.ts';
import { collide, lookDirection, moveIntent, player } from './player.ts';
import { session } from './session.ts';
import { change, hurtPlayer, isSurvivalOn, spendStamina } from './survival.ts';
import { heroSays } from './voice.ts';
import { cart, releaseCart } from './wheelbarrow.ts';

/** Плавание и ныряние: выталкивание воды, течение, дыхание и выход на берег. */

export const swim = {
  active: false,
  /** Насколько глаза под водой, 0…1. По нему меняются туман, звук и цвет. */
  under: 0,
  /** Сколько метров воды над глазами. */
  depth: 0,
  /** Запас воздуха, 0…1. */
  breath: 1,
  /** Фаза гребка: по ней двигаются руки. */
  stroke: 0,
  /** Насколько сильно гребёт, 0…1. */
  effort: 0,
};

const EYE = 1.68;
/** На столько ноги ниже поверхности, когда плывёшь: глаза чуть над водой. */
const FLOAT = 1.46;

/** Поверхность и дно в точке. В сухом месте level равен −∞. */
function column(x: number, y: number, z: number): { level: number; floor: number } {
  const floor = floorAt(x, y, z);
  if (cave.inside) return { level: caveWaterDepth(x, floor, z) > 0 ? CAVE_LAKE.level : -Infinity, floor };
  return { level: waterDepth(x, z) > 0 ? waterLevelAt(x, z) : -Infinity, floor };
}

export const breathSeconds = (): number => (session.save.gear.mask ? BREATH.mask : BREATH.plain);

export function resetSwimming(): void {
  Object.assign(swim, { active: false, under: 0, depth: 0, breath: 1, effort: 0 });
}

let flow: { x: number; z: number } | null = null;
let untilFlow = 0;
let untilBubble = 0;
let untilChoke = 0;
let warned = false;
let lastStroke = 0;

/** Двигает плывущего игрока. Возвращает false, если он на ногах: тогда работает обычная ходьба. */
export function updateSwimming(dt: number): boolean {
  const { level, floor } = column(player.x, player.y, player.z);
  const deep = floor < level - FLOAT - 0.04;
  if (!swim.active) {
    if (!deep || player.y > level - FLOAT + 0.12) return false;
    enter(level);
  } else if (!deep && player.y > level - FLOAT - 0.06) {
    // Ноги нащупали дно у берега.
    swim.active = false;
    player.airborne = false;
    player.velocityY = 0;
    return false;
  }

  const { inventory, bag } = session.save;
  const look = lookDirection();
  let { right, forward } = moveIntent();
  const length = Math.hypot(right, forward);
  if (length > 1) {
    right /= length;
    forward /= length;
  }
  const submerged = player.y < level - FLOAT - 0.25;
  const rise = Number(input.keys.has('Space')) - Number(input.keys.has('KeyC') || input.keys.has('ControlLeft'));
  // У поверхности плывём ровно, пока не посмотрим вниз. Под водой плывём туда, куда смотрим.
  const free = submerged || (look.y < -0.38 && forward > 0);
  const flat = Math.hypot(look.x, look.z) || 1;
  const ahead = free ? 1 : 1 / flat;
  const cos = Math.cos(player.yaw);
  const sin = Math.sin(player.yaw);
  player.sprinting = !player.exhausted && (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || Math.hypot(input.joystick.x, input.joystick.y) > 0.93);
  const load = cargoWeight(inventory) / BAGS[bag]!.capacity;
  const speed = (player.sprinting ? SWIM.fast : SWIM.slow) * (player.exhausted ? 0.6 : 1) * (1 - load * 0.3);
  const wishX = (look.x * forward * ahead + cos * right) * speed;
  const wishZ = (look.z * forward * ahead - sin * right) * speed;
  const wishY = ((free ? look.y * forward : 0) + rise * 0.85) * speed;

  untilFlow -= dt;
  if (untilFlow < 0) {
    untilFlow = 0.25;
    flow = cave.inside ? null : riverFlowAt(player.x, player.z);
  }
  // Вода вязкая: разгоняешься и останавливаешься плавно.
  player.velocityX = approach(player.velocityX, wishX + (flow?.x ?? 0) * SWIM.current, 2.4, dt);
  player.velocityZ = approach(player.velocityZ, wishZ + (flow?.z ?? 0) * SWIM.current, 2.4, dt);
  // Полные лёгкие тянут вверх, но чем глубже, тем слабее.
  const lift = submerged && !rise && !forward ? 0.55 * (1 - smoothstep(2, 9, level - player.y - EYE)) : 0;
  player.velocityY = approach(player.velocityY, wishY + lift, 2.6, dt);

  player.x += (player.velocityX + player.knockX) * dt;
  player.z += (player.velocityZ + player.knockZ) * dt;
  player.knockX *= Math.exp(-dt * 3);
  player.knockZ *= Math.exp(-dt * 3);
  collide(player, 0.34);
  player.y += player.velocityY * dt;

  const here = column(player.x, player.y, player.z);
  const top = here.level === -Infinity ? level : here.level;
  const surface = top - FLOAT + Math.sin(clock.time * 1.9) * 0.035;
  if (player.y > surface) {
    player.y = approach(player.y, surface, 9, dt);
    player.velocityY = Math.min(player.velocityY, 0);
    if (input.keys.has('Space') && climbOut(top)) return true;
  }
  if (cave.inside && player.velocityY > 0 && hitsCeiling(player.x, player.y, player.z)) player.velocityY = 0;
  player.y = Math.max(player.y, here.floor + 0.05);

  player.speed = Math.hypot(player.velocityX, player.velocityZ);
  player.airborne = false;
  const moving = clamp(Math.hypot(wishX, wishY, wishZ) / SWIM.slow, 0, 1);
  swim.effort = approach(swim.effort, moving, 4, dt);
  swim.stroke += dt * (1.5 + swim.effort * (player.sprinting ? 4.2 : 2.6));
  if (moving > 0.2) spendStamina((player.sprinting ? SWIM.costFast : SWIM.costSlow) * dt);
  const beat = Math.floor(swim.stroke / Math.PI);
  if (beat !== lastStroke) {
    lastStroke = beat;
    if (swim.effort > 0.3) {
      sounds.stroke(swim.under > 0.5);
      if (swim.under < 0.5) ripple(top, 5);
    }
  }
  return true;
}

function enter(level: number): void {
  swim.active = true;
  const fall = Math.max(0, -player.velocityY);
  player.velocityY = -Math.min(5, fall * 0.55);
  player.airborne = false;
  player.landing = 0;
  if (cart.held) releaseCart();
  sounds.splash(0.5 + fall * 0.08, null);
  ripple(level, 10 + Math.round(fall * 4));
  heroSays('swim');
  if (!session.save.swum) {
    session.save.swum = true;
    showToast('Плывёшь! Посмотри вниз и плыви вперёд, чтобы нырнуть. Воздух виден на кольце прицела', 'good');
  }
}

function ripple(level: number, count: number): void {
  burst(player.x - Math.sin(player.yaw) * 0.5, level + 0.06, player.z - Math.cos(player.yaw) * 0.5, {
    count, color: [0xe6f5f2, 0xcfe6e2], size: 0.05, speed: 1.5, life: 0.6, spread: 0.35,
  });
}

/** Рывок из воды на высокий берег или мостки. */
function climbOut(level: number): boolean {
  const step = 1.1;
  const ahead = floorAt(player.x - Math.sin(player.yaw) * step, level + 0.6, player.z - Math.cos(player.yaw) * step);
  if (ahead < level - 0.9 || ahead > level + 1.2) return false;
  swim.active = false;
  player.airborne = true;
  player.velocityY = 5.4;
  player.velocityX -= Math.sin(player.yaw) * 2.4;
  player.velocityZ -= Math.cos(player.yaw) * 2.4;
  sounds.splash(0.5, null);
  ripple(level, 12);
  return true;
}

/** Воздух, пузырьки и то, что слышно под водой. Считается и на суше: там дыхание возвращается. */
export function updateBreath(dt: number): void {
  const eye = player.y + EYE;
  const level = swim.active ? column(player.x, player.y, player.z).level : -Infinity;
  swim.depth = Math.max(0, level - eye);
  const isUnder = swim.depth > 0.02;
  const before = swim.under;
  swim.under = approach(swim.under, isUnder ? 1 : 0, 14, dt);
  if (before < 0.5 !== swim.under < 0.5) {
    setMuffled(isUnder);
    if (isUnder) {
      warned = false;
      sounds.splash(0.35, null);
      if (Math.random() < 0.5) heroSays('dive');
    } else {
      sounds.splash(0.3, null);
      if (swim.breath < 0.35) {
        sounds.gasp();
        heroSays('surfaced');
      }
    }
  }
  if (!isUnder) {
    swim.breath = Math.min(1, swim.breath + dt / BREATH.recover);
    return;
  }

  swim.breath = Math.max(0, swim.breath - (dt / breathSeconds()) * (player.sprinting ? 1.5 : 1));
  untilBubble -= dt;
  if (untilBubble < 0) {
    untilBubble = randomRange(0.5, 1.5) * (0.4 + swim.breath);
    const look = lookDirection();
    burst(player.x + look.x * 0.5, eye - 0.25, player.z + look.z * 0.5, {
      count: 4, color: [0xe9fbff, 0xbfe6ef], size: 0.028, speed: 0.5, direction: [0, 1.2, 0], gravity: -1.6, life: Math.min(1.6, 0.5 + swim.depth * 0.5), drag: 1.2, spread: 0.1,
    });
  }
  if (swim.breath < 0.28 && !warned) {
    warned = true;
    showToast('Воздух кончается! Всплывай', 'warn');
    heroSays('noAir');
  }
  if (swim.breath > 0) return;
  untilChoke -= dt;
  if (untilChoke > 0) return;
  untilChoke = 1;
  if (isSurvivalOn()) {
    change('stamina', -12);
    hurtPlayer(11, null);
  } else player.velocityY = 3; // Без выживания вода просто выталкивает наверх.
}
