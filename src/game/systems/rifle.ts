import { Vector3 } from 'three';
import { RIFLE } from '../../data/rifle.ts';
import { SPECIES } from '../../data/species.ts';
import { showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { clock, later } from '../core/clock.ts';
import { input } from '../core/input.ts';
import { approach, lerp, randomRange } from '../core/math.ts';
import { trees, type Tree } from '../world/forest.ts';
import { groundHeight } from '../world/terrain.ts';
import type { Target } from './aim.ts';
import { alarmAnimals, animals, hitAnimal, type Animal } from './animals.ts';
import { aimAtPart, damagePart } from './destruction.ts';
import { areHandsBusy, startGesture } from './gestures.ts';
import { burst } from './particles.ts';
import { addShake, eyePosition, lookDirection, player } from './player.ts';
import { commit, session } from './session.ts';
import { addSupply, countOf } from './survival.ts';
import { heroSays } from './voice.ts';

/** Охотничье ружьё: прицел, выстрел, отдача и перезарядка. */

export const rifle = {
  /** Насколько ружьё прижато к плечу, 0…1. */
  aim: 0,
  /** Когда был последний выстрел. */
  firedAt: -9,
  /** Сколько ещё секунд перезаряжается. */
  reloading: 0,
};

let triggerReady = true;

const direction = new Vector3();
const point = new Vector3();

interface Hit {
  distance: number;
  animal?: Animal;
  tree?: Tree;
  part?: ReturnType<typeof aimAtPart>;
}

/** Первое, во что упрётся луч взгляда. help: на сколько метров прицел помогает попасть в зверя. */
function trace(eye: Vector3, dir: Vector3, help: number): Hit {
  let hit: Hit = { distance: RIFLE.range };
  for (const animal of animals) {
    if (!animal.active || animal.mood === 'dead' || !animal.kind.health) continue;
    const { radius } = animal.kind;
    const dx = animal.x - eye.x;
    const dy = animal.y + radius * 1.35 - eye.y;
    const dz = animal.z - eye.z;
    const along = dx * dir.x + dy * dir.y + dz * dir.z;
    if (along < 0 || along > hit.distance) continue;
    const gap = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
    if (gap < radius * 1.15 + help) hit = { distance: along, animal };
  }
  const flat = dir.x * dir.x + dir.z * dir.z;
  for (const tree of trees) {
    if (tree.state === 'down' || tree.state === 'sapling') continue;
    const ox = tree.x - eye.x;
    const oz = tree.z - eye.z;
    const along = (ox * dir.x + oz * dir.z) / flat;
    if (along < 0 || along > hit.distance) continue;
    const gap = Math.hypot(ox - dir.x * along, oz - dir.z * along);
    const y = eye.y + dir.y * along - tree.y;
    if (gap < tree.radius && y > -0.5 && y < tree.height * 0.7) hit = { distance: along - tree.radius, tree };
  }
  const part = aimAtPart(eye, dir, hit.distance);
  if (part) hit = { distance: part.distance, part };
  for (let t = 3; t < hit.distance; t += 1.4) {
    if (eye.y + dir.y * t < groundHeight(eye.x + dir.x * t, eye.z + dir.z * t)) return { distance: t };
  }
  return hit;
}

/** Что под прицелом: подписываем только зверей. */
export function rifleTarget(): Target | null {
  const { animal } = trace(eyePosition(), lookDirection(), 0.25);
  return animal ? { kind: 'animal', animal } : null;
}

export function updateRifle(dt: number, held: boolean): void {
  const aiming = held && input.aim && !rifle.reloading && !player.sprinting && !areHandsBusy();
  rifle.aim = approach(rifle.aim, aiming ? 1 : 0, 11, dt);
  if (!held) {
    rifle.reloading = 0;
    return;
  }
  if (rifle.reloading > 0) {
    rifle.reloading -= dt;
    if (rifle.reloading <= 0) finishReload();
    return;
  }
  if (!input.attack) triggerReady = true;
  else if (triggerReady && clock.time - rifle.firedAt > RIFLE.pause) {
    triggerReady = false;
    if (session.save.chambers > 0) fire();
    else reload();
  }
}

function fire(): void {
  const { save } = session;
  save.chambers--;
  rifle.firedAt = clock.time;
  const eye = eyePosition().clone();
  const spread = lerp(RIFLE.spread.hip, RIFLE.spread.aim, rifle.aim) * (1 + player.speed * 0.12);
  direction.copy(lookDirection());
  direction.x += randomRange(-spread, spread);
  direction.y += randomRange(-spread, spread);
  direction.z += randomRange(-spread, spread);
  direction.normalize();

  sounds.gunshot();
  addShake(0.45);
  player.pitch += 0.05 - rifle.aim * 0.018;
  player.kick = 1.6;
  // Дым и искры у ствола.
  point.copy(eye).addScaledVector(direction, 1.25);
  burst(point.x, point.y - 0.12, point.z, { count: 7, color: [0xf3efe8, 0xd9d4ca], size: 0.07, speed: 1.3, direction: [direction.x * 2, 0.5, direction.z * 2], gravity: -0.3, life: 1.1, drag: 2 });

  const hit = trace(eye, direction, 0.12 + rifle.aim * 0.1);
  point.copy(eye).addScaledVector(direction, hit.distance);
  if (hit.animal) {
    const { near, far } = RIFLE.damage;
    hitAnimal(hit.animal, lerp(near, far, hit.distance / RIFLE.range));
    if (hit.animal.mood === 'dead') heroSays('goodShot');
    if (hit.animal.mood === 'dead') showToast(`${hit.animal.kind.name}: точный выстрел с ${Math.round(hit.distance)} м`, 'good');
  } else if (hit.part) damagePart(hit.part.part, 1.4, eye, 0.8);
  else if (hit.tree) {
    const { woodColor, barkColor } = SPECIES[hit.tree.species]!;
    burst(point.x, point.y, point.z, { count: 9, color: [woodColor, barkColor], size: 0.05, speed: 2, direction: [-direction.x * 2, 0.6, -direction.z * 2], life: 0.9 });
  } else if (hit.distance < RIFLE.range - 1) {
    burst(point.x, point.y + 0.1, point.z, { count: 8, color: [0xa08c6c, 0x7d6b52], size: 0.06, speed: 2.2, direction: [0, 2, 0], life: 0.8 });
  }
  alarmAnimals(player.x, player.z, RIFLE.loud, hit.animal);
  if (!save.chambers) later(0.5, () => session.save.tool === 'rifle' && !session.save.chambers && reload());
  commit();
}

/** Достаёт патроны из рюкзака. */
export function reload(): void {
  const { save } = session;
  if (rifle.reloading > 0 || save.chambers >= RIFLE.barrels) return;
  if (!countOf('cartridges')) {
    if (clock.time - emptyAt > 2.5) {
      emptyAt = clock.time;
      sounds.clank();
      heroSays('noAmmo');
      showToast('Патронов нет. Купи в лавке или поищи в охотничьих засидках', 'warn');
    }
    return;
  }
  rifle.reloading = RIFLE.reload;
  startGesture('reload');
  sounds.reload();
}
let emptyAt = -9;

function finishReload(): void {
  const { save } = session;
  rifle.reloading = 0;
  const count = Math.min(RIFLE.barrels - save.chambers, countOf('cartridges'));
  save.chambers += count;
  addSupply('cartridges', -count);
  commit();
}
