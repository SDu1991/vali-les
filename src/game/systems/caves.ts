import { Quaternion, Vector3 } from 'three';
import { CAVE_HALLS, CAVE_NODES } from '../../data/caves.ts';
import { FINDS } from '../../data/finds.ts';
import type { SupplyId } from '../../data/survival.ts';
import { worm } from '../../data/worms.ts';
import { showBanner, showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { clock, later } from '../core/clock.ts';
import { approach, randomRange } from '../core/math.ts';
import { makeWorm } from '../models/wormModels.ts';
import { caveWorms, type CaveWorm } from '../world/caveDecor.ts';
import { caveDistance, dayAt, distanceToMouth, floorAt, isNearCaves, isUnderground, solidDistance } from '../world/caves.ts';
import { groundHeight } from '../world/terrain.ts';
import { launch } from './logs.ts';
import { player } from './player.ts';
import { quad } from './quad.ts';
import { commit, session } from './session.ts';
import { addSupply, countOf } from './survival.ts';
import { releaseCart, cart } from './wheelbarrow.ts';
import { HALL_LINES } from './heroTalk.ts';
import { heroSays } from './voice.ts';

/** Игрок в пещере: стены, темнота, факел, залы и червяки. */

export const cave = {
  inside: false,
  /** Насколько вокруг темно, 0…1: у входа ещё день. */
  dark: 0,
  /** Так глубоко, что снаружи ничего не видно: лес можно не рисовать. */
  deep: false,
  /** Сколько ещё секунд горит факел. */
  torch: 0,
};

const TORCH_SECONDS = 170;
let toldAboutDark = false;
let untilDrip = 2;
let untilHall = 0;

/** Выталкивает тело из каменных стен. Пол и потолок в сторону не толкают. */
export function pushFromRock(body: { x: number; y: number; z: number }, radius: number): void {
  if (!isNearCaves(body.x, body.z)) return;
  const underground = body.y + 0.7 < groundHeight(body.x, body.z);
  if (!underground && caveDistance(body.x, body.y + 1, body.z) > 1.5) return;
  const e = 0.12;
  for (const level of [0.6, 1.15, 1.65]) {
    const y = body.y + level;
    const gap = -solidDistance(body.x, y, body.z);
    if (gap >= radius) continue;
    const gx = solidDistance(body.x + e, y, body.z) - solidDistance(body.x - e, y, body.z);
    const gz = solidDistance(body.x, y, body.z + e) - solidDistance(body.x, y, body.z - e);
    const gy = solidDistance(body.x, y + e, body.z) - solidDistance(body.x, y - e, body.z);
    const flat = Math.hypot(gx, gz);
    if (flat < Math.abs(gy) * 0.45 || flat < 1e-4) continue;
    const push = Math.min(0.25, radius - gap);
    body.x -= (gx / flat) * push;
    body.z -= (gz / flat) * push;
  }
}

/** Упёрся ли головой в свод. */
export const hitsCeiling = (x: number, y: number, z: number): boolean =>
  isNearCaves(x, z) && y + 1 < groundHeight(x, z) && caveDistance(x, y + 1.85, z) > 0;

export function updateCave(dt: number): void {
  const { x, y, z } = player;
  const wasInside = cave.inside;
  cave.inside = !quad.riding && isUnderground(x, y, z);
  const goal = cave.inside ? 1 - dayAt(x, y + 1.2, z) : 0;
  cave.dark = approach(cave.dark, goal, 3, dt);
  cave.deep = cave.inside && cave.dark > 0.9 && distanceToMouth(x, y, z) > 36;
  if (cave.torch > 0) {
    cave.torch -= dt;
    if (cave.torch <= 0) {
      showToast('Факел догорел', 'warn');
      if (cave.dark > 0.5) heroSays('torchOut');
    }
  }
  if (!cave.inside) return;

  if (!wasInside && cart.held) {
    releaseCart();
    showToast('С тачкой туда не пролезть');
  }
  if (!toldAboutDark && cave.dark > 0.6) {
    toldAboutDark = true;
    if (!session.save.gear.lamp) heroSays('caveDark');
    if (!session.save.gear.lamp) showToast('Темно! Зажги факел: нужны ветка и спичка. Ещё светит налобный фонарь', 'warn');
  }
  untilDrip -= dt;
  if (untilDrip < 0) {
    untilDrip = randomRange(1.4, 5);
    const angle = Math.random() * 7;
    const far = randomRange(3, 14);
    sounds.drip({ x: x + Math.cos(angle) * far, y: y + 1, z: z + Math.sin(angle) * far });
  }
  untilHall -= dt;
  if (untilHall < 0) {
    untilHall = 0.5;
    nameHall();
  }
}

function nameHall(): void {
  const { seenHalls } = session.save;
  for (const { node, name } of CAVE_HALLS) {
    const hall = CAVE_NODES[node]!;
    if (seenHalls[node] || Math.hypot(hall.x - player.x, hall.y - player.y, hall.z - player.z) > hall.r + 1) continue;
    seenHalls[node] = true;
    showBanner(name);
    const words = HALL_LINES[node];
    if (words) later(1, () => heroSays(words));
    sounds.find();
    commit();
  }
}

/* ---------- Факел ---------- */

export const canLightTorch = (): boolean =>
  cave.dark > 0.35 && cave.torch <= 0 && countOf('stick') > 0 && countOf('matches') > 0;

export function lightTorch(): void {
  addSupply('stick', -1);
  addSupply('matches', -1);
  cave.torch = TORCH_SECONDS;
  sounds.sizzle({ x: player.x, y: player.y + 1.4, z: player.z });
  heroSays('torchLit');
  showToast('Факел горит', 'good');
  commit();
}

/* ---------- Червяки ---------- */

/** Пойманные выползают снова через несколько минут. */
const RETURN_SECONDS = 420;
const caught = new Map<number, number>();
/** Растёт, когда кого-то поймали: сцена убирает его с пола. */
export const wormChanges = { version: 0 };

export function isCaught(key: number): boolean {
  const at = caught.get(key);
  if (at === undefined) return false;
  if (clock.time - at < RETURN_SECONDS) return true;
  caught.delete(key);
  return false;
}

export function nearestWorm(): { spot: CaveWorm; distance: number } | null {
  if (!cave.inside) return null;
  let best: { spot: CaveWorm; distance: number } | null = null;
  for (const spot of caveWorms) {
    const distance = Math.hypot(spot.x - player.x, spot.z - player.z);
    if (distance > 1.9 || Math.abs(spot.y - player.y) > 1.6 || isCaught(spot.key)) continue;
    if (distance < (best?.distance ?? 9)) best = { spot, distance };
  }
  return best;
}

const CRYSTAL_FIND = FINDS.findIndex((find) => find.place === 'cave');

export function catchWorm(spot: CaveWorm): void {
  const { save } = session;
  const kind = worm(spot.worm);
  caught.set(spot.key, clock.time);
  wormChanges.version++;
  const first = !save.worms[kind.id];
  save.worms[kind.id] = (save.worms[kind.id] ?? 0) + 1;
  sounds.squish();
  const goal = new Vector3();
  launch({
    geometry: makeWorm(kind.id), sharedGeometry: false, quaternion: new Quaternion(), from: new Vector3(spot.x, spot.y + 0.2, spot.z),
    target: () => goal.set(player.x, player.y + 1, player.z), delay: 0, duration: 0.4, onArrive: () => {},
  });
  if (kind.treasure) {
    save.pocketFinds.push(CRYSTAL_FIND);
    save.finds[CRYSTAL_FIND] = (save.finds[CRYSTAL_FIND] ?? 0) + 1;
    showToast(`${kind.name}! Не еда, зато на приёмке дадут ${FINDS[CRYSTAL_FIND]!.price} €`, 'good');
  } else {
    addSupply(kind.id as SupplyId, 1);
    showToast(first ? `Новый червяк: ${kind.name.toLowerCase()}. Съедобный ли?` : `${kind.name}: +1`, first ? 'good' : 'info');
  }
  if (first) heroSays('wormCaught');
  if (first) sounds.find();
  commit();
}

export function resetCave(): void {
  caught.clear();
  wormChanges.version++;
  Object.assign(cave, { inside: false, dark: 0, deep: false, torch: 0 });
  toldAboutDark = false;
}

/** Пол под точкой: в пещере её дно, снаружи земля. */
export { floorAt };
