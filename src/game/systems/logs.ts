import { Quaternion, Vector3, type BufferGeometry } from 'three';
import { BAGS } from '../../data/gear.ts';
import { FINDS } from '../../data/finds.ts';
import { euro } from '../../format.ts';
import { showToast } from '../../store/gameStore.ts';
import { addToCargo, cargoWeight } from '../../store/save.ts';
import {
  addItem, newId, removeItem, world, type FlyingItem, type LooseItem, type TrunkLog,
} from '../../store/worldStore.ts';
import { sounds } from '../core/audio.ts';
import { clock } from '../core/clock.ts';
import { lerp, smoothstep } from '../core/math.ts';
import { ANIMALS, type AnimalId, type LegendId } from '../../data/animals.ts';
import { makeTrophy } from '../models/trophyModels.ts';
import { makeAcorn, makeFind } from '../models/logModels.ts';
import { supplyModel } from '../models/supplyModels.ts';
import { RAFT_BONUS } from '../../data/seasons.ts';
import { riverFlowAt } from '../world/rivers.ts';
import { WATER_LEVEL, groundHeight } from '../world/terrain.ts';
import { currentSeason } from './calendar.ts';
import { finishGame } from './ending.ts';
import { noteDeed } from './neighbours.ts';
import { burst } from './particles.ts';
import { player } from './player.ts';
import { quad, trailerFreeSpace } from './quad.ts';
import { commit, session } from './session.ts';
import { priceFactor } from './woods.ts';
import { cart, cartFreeSpace, hasCart } from './wheelbarrow.ts';

/** Брёвна и находки на земле: физика, подбор, погрузка в прицеп. */

export function dropLog(
  log: TrunkLog, species: number, quaternion: Quaternion, velocity: Vector3,
): void {
  addItem('loose', {
    id: newId(),
    content: { kind: 'log', species, weight: log.weight, price: log.price },
    geometry: log.geometry,
    quaternion: quaternion.clone(),
    position: log.position.clone(),
    velocity,
    radius: log.radius,
    age: 0,
  });
}

function dropTreasure(content: LooseItem['content'], geometry: BufferGeometry, x: number, z: number): void {
  sounds.find();
  addItem('loose', {
    id: newId(), content, geometry,
    quaternion: new Quaternion(),
    position: new Vector3(x, groundHeight(x, z) + 2.5, z),
    velocity: new Vector3(0, 3, 0),
    radius: 0.35,
    age: 0,
  });
}

export const dropFind = (find: number, x: number, z: number): void =>
  dropTreasure({ kind: 'find', find }, makeFind(FINDS[find]!.color), x, z);

/** Мясо добытого зверя. */
export const dropMeat = (count: number, x: number, z: number): void =>
  dropTreasure({ kind: 'meat', count }, supplyModel('rawMeat').clone(), x, z);

/** Трофей легендарного зверя: его можно только продать. */
export const dropTrophy = (legend: AnimalId, x: number, z: number): void =>
  dropTreasure({ kind: 'trophy', legend }, makeTrophy(legend as LegendId), x, z);

export const dropAcorn = (x: number, z: number): void =>
  dropTreasure({ kind: 'acorn' }, makeAcorn(), x, z);

/** Сколько секунд бревно плывёт на глазах, прежде чем уйти за поворот. */
const RAFT_SECONDS = 16;
const RAFT_SPEED = 2.6;

/** Половодье: бревно в реке подхватывает течение. Возвращает true, если оно плывёт. */
function raft(item: LooseItem, dt: number): boolean {
  if (item.content.kind !== 'log' || !currentSeason().rafting) return false;
  const { position, velocity, radius } = item;
  if (position.y > WATER_LEVEL + radius + 0.35) return false;
  const flow = riverFlowAt(position.x, position.z);
  if (!flow && !item.afloat) return false;
  if (flow) {
    velocity.x += (flow.x * RAFT_SPEED - velocity.x) * Math.min(1, dt * 1.5);
    velocity.z += (flow.z * RAFT_SPEED - velocity.z) * Math.min(1, dt * 1.5);
  }
  if (!item.afloat) {
    item.afloat = 0.001;
    sounds.step('water', 1);
    burst(position.x, WATER_LEVEL + 0.1, position.z, { count: 16, color: 0xcfe6e2, speed: 2.4, life: 0.8, spread: 0.6 });
  }
  item.afloat += dt;
  position.x += velocity.x * dt;
  position.z += velocity.z * dt;
  position.y = WATER_LEVEL + radius * 0.25 + Math.sin(clock.time * 2 + item.id) * 0.05;
  if (item.afloat > RAFT_SECONDS) deliverRaft(item);
  return true;
}

/** Бревно доплыло: деньги приходят сами. */
function deliverRaft(item: LooseItem): void {
  if (item.content.kind !== 'log') return;
  const { save } = session;
  const value = Math.round(item.content.price * priceFactor() * RAFT_BONUS);
  removeItem('loose', item);
  item.geometry.dispose();
  save.money += value;
  save.stats.earned += value;
  save.stats.sold++;
  save.skill.rafted++;
  noteDeed('raft', 1);
  sounds.coin(save.skill.rafted % 10);
  showToast(`Сплав: бревно дошло до приёмки, +${euro(value)}`, 'good');
  commit();
}

export function updateLoose(dt: number): void {
  let bagFull = false;
  for (const item of world().loose) {
    item.age += dt;
    if (item.age > 0.4 && raft(item, dt)) continue;
    bounce(item, dt);
    if (item.age < 0.55) continue;
    const distance = Math.hypot(item.position.x - player.x, item.position.z - player.z);
    if (item.content.kind !== 'log') {
      if (distance < 2.4 && !quad.riding) pickTreasure(item);
    } else if (!loadIntoTrailer(item) && !loadIntoCart(item) && distance < 2.9 + item.radius && !quad.riding) {
      if (!pickLog(item)) bagFull = true;
    }
  }
  if (bagFull) warnBagFull();
}

function bounce(item: LooseItem, dt: number): void {
  const { position, velocity } = item;
  const ground = Math.max(groundHeight(position.x, position.z), WATER_LEVEL - 0.3) + item.radius * 0.95;
  if (position.y <= ground && velocity.y <= 0 && item.age > 1.6) return;
  velocity.y -= 12 * dt;
  position.addScaledVector(velocity, dt);
  if (position.y < ground) {
    position.y = ground;
    velocity.y = Math.abs(velocity.y) > 1 ? -velocity.y * 0.3 : 0;
    const friction = Math.exp(-3 * dt);
    velocity.x *= friction;
    velocity.z *= friction;
  }
}

function pickTreasure(item: LooseItem): void {
  removeItem('loose', item);
  item.geometry.dispose();
  if (item.content.kind === 'acorn') {
    finishGame();
    return;
  }
  if (item.content.kind === 'meat') {
    const { supplies } = session.save;
    supplies.rawMeat = (supplies.rawMeat ?? 0) + item.content.count;
    sounds.rustle();
    showToast(`Сырое мясо: +${item.content.count}. Пожарь его на костре`, 'good');
    commit();
    return;
  }
  if (item.content.kind === 'trophy') {
    const { legend } = item.content;
    session.save.trophies.push(legend);
    sounds.find();
    showToast(`Трофей: ${ANIMALS.find((a) => a.id === legend)!.legend!.trophy.toLowerCase()}. Продай на приёмке`, 'good');
    commit();
    return;
  }
  if (item.content.kind !== 'find') return;
  const { find } = item.content;
  const { finds, pocketFinds } = session.save;
  const isNew = !finds[find];
  finds[find] = (finds[find] ?? 0) + 1;
  pocketFinds.push(find);
  sounds.find();
  const { name, price, description } = FINDS[find]!;
  showToast(`Находка: ${name}, ${euro(price)}. ${isNew ? description : ''}`, 'good');
  commit();
}

function pickLog(item: LooseItem): boolean {
  if (item.content.kind !== 'log') return false;
  const { species, weight, price } = item.content;
  const { inventory, bag } = session.save;
  if (cargoWeight(inventory) + weight > BAGS[bag]!.capacity) return false;
  addToCargo(inventory, species, weight, price);
  const backpack = new Vector3();
  flyLoose(item, () => backpack.set(player.x, player.y + 1, player.z), () => {
    sounds.log();
    commit();
  });
  return true;
}

/** Брёвна рядом с прицепом грузятся в него сами. */
function loadIntoTrailer(item: LooseItem): boolean {
  if (item.content.kind !== 'log' || !session.save.gear.quad) return false;
  const { species, weight, price } = item.content;
  const near = Math.min(
    Math.hypot(item.position.x - quad.trailer.x, item.position.z - quad.trailer.z),
    Math.hypot(item.position.x - quad.x, item.position.z - quad.z),
  );
  if (near > 9 || weight > trailerFreeSpace()) return false;
  addToCargo(session.save.trailer, species, weight, price);
  const trailer = new Vector3();
  const target = (): Vector3 => trailer.set(quad.trailer.x, quad.trailer.y + 1.3, quad.trailer.z);
  flyLoose(item, target, () => {
    sounds.log();
    commit();
  });
  return true;
}

/** Тачка поменьше, но правило то же: бревно упало рядом, значит оно уже в ней. */
function loadIntoCart(item: LooseItem): boolean {
  if (item.content.kind !== 'log' || !hasCart()) return false;
  const { species, weight, price } = item.content;
  if (Math.hypot(item.position.x - cart.x, item.position.z - cart.z) > 7 || weight > cartFreeSpace()) return false;
  addToCargo(session.save.barrow, species, weight, price);
  const tub = new Vector3();
  flyLoose(item, () => tub.set(cart.pose.x, cart.pose.y + 0.8, cart.pose.z), () => {
    sounds.log();
    commit();
  });
  return true;
}

let lastFullWarning = -10;
function warnBagFull(): void {
  if (clock.time - lastFullWarning < 2.6) return;
  lastFullWarning = clock.time;
  showToast('Больше не унести. Продай груз на приёмке', 'warn');
}

function flyLoose(item: LooseItem, target: () => Vector3, onArrive: () => void): void {
  removeItem('loose', item);
  launch({
    geometry: item.geometry, sharedGeometry: false, quaternion: item.quaternion,
    from: item.position, target, onArrive, delay: 0, duration: 0.38,
  });
}

/** Отправляет предмет в полёт по дуге. */
export function launch(options: {
  geometry: BufferGeometry; sharedGeometry: boolean; quaternion: Quaternion; from: Vector3;
  target: () => Vector3; onArrive: () => void; delay: number; duration: number;
}): void {
  const { delay, from, ...rest } = options;
  addItem('flying', {
    ...rest, id: newId(), from, position: from.clone(), elapsed: -delay, scale: 1,
  });
}

export function updateFlying(dt: number): void {
  const arrived: FlyingItem[] = [];
  for (const item of world().flying) {
    item.elapsed += dt;
    if (item.elapsed < 0) continue;
    const t = Math.min(1, item.elapsed / item.duration);
    const eased = smoothstep(0, 1, t);
    const target = item.target();
    item.position.set(
      lerp(item.from.x, target.x, eased),
      lerp(item.from.y, target.y, eased) + Math.sin(t * Math.PI) * 0.9,
      lerp(item.from.z, target.z, eased),
    );
    item.scale = 1 - eased * 0.75;
    if (t >= 1) arrived.push(item);
  }
  for (const item of arrived) {
    removeItem('flying', item);
    if (!item.sharedGeometry) item.geometry.dispose();
    item.onArrive();
  }
}
