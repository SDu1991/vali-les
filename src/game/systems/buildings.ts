import { Quaternion, Vector3 } from 'three';
import { artifact, type ArtifactId } from '../../data/artifacts.ts';
import { clothes, clothesEffect, type Clothes, type ClothesId } from '../../data/clothes.ts';
import { LOOT, RESTOCK_DAYS, type LootTable } from '../../data/loot.ts';
import { PLACES } from '../../data/places.ts';
import { supply } from '../../data/survival.ts';
import { euro } from '../../format.ts';
import { showBanner, showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { later } from '../core/clock.ts';
import { approach, clamp, pick, randomRange } from '../core/math.ts';
import { beds, containers, ladders, rooms, type Bed, type Container, type Ladder, type Room } from '../world/forestBuildings.ts';
import { doors, structures, type Door } from '../world/structures.ts';
import { groundHeight } from '../world/terrain.ts';
import { YARD } from '../world/yard.ts';
import { artifactModel } from '../models/artifactModels.ts';
import { launch } from './logs.ts';
import { cave } from './caves.ts';
import { player } from './player.ts';
import { commit, session } from './session.ts';
import { addSupply, flyToBackpack } from './survival.ts';
import type { HeroEvent } from '../../data/voices.ts';
import { PLACE_LINES } from './heroTalk.ts';
import { heroSays } from './voice.ts';

/** Лесные постройки: двери, лестницы, сундуки, укрытие и отметки на карте. */

/* ---------- Укрытие ---------- */

const home = structures.find((s) => s.name === 'Изба лесоруба')!;
rooms.push({ structure: home, x: YARD.cabin.x, y: 0, z: YARD.cabin.z, sin: 0, cos: 1, halfX: 2.7, halfZ: 2.4 });

beds.push({ part: home.parts.find((p) => p.name === 'Кровать')!, structure: home });

export const shelter = {
  room: null as Room | null,
  /** Крыша над головой цела: тепло и не капает. */
  roofed: false,
  /** Дверь закрыта, стены стоят: звери не найдут. */
  hidden: false,
};
let toldAboutDoor = false;

function updateShelter(): void {
  shelter.room = rooms.find((room) => {
    const dx = player.x - room.x;
    const dz = player.z - room.z;
    return !cave.inside && Math.abs(dx) + Math.abs(dz) < 7 && player.y < room.y + 2 &&
      Math.abs(dx * room.cos - dz * room.sin) < room.halfX && Math.abs(dx * room.sin + dz * room.cos) < room.halfZ;
  }) ?? null;
  const wasHidden = shelter.hidden;
  shelter.roofed = shelter.hidden = false;
  if (!shelter.room) return;
  const { parts } = shelter.room.structure;
  const share = (name: string): number => {
    const all = parts.filter((p) => p.name === name);
    return all.filter((p) => p.state === 'whole').length / all.length;
  };
  shelter.roofed = share('Крыша') > 0.5;
  const door = doors.find((d) => d.part.structure === shelter.room!.structure)!;
  shelter.hidden = door.part.state === 'whole' && door.open < 0.3 && share('Бревно стены') > 0.85;
  if (shelter.hidden && !wasHidden && session.save.survival && !toldAboutDoor) {
    toldAboutDoor = true;
    showToast('Дверь закрыта. Здесь звери тебя не достанут', 'good');
  }
}

/** Игрок высоко над землёй: с вышки до него никому не допрыгнуть. */
export const isOutOfReach = (): boolean => cave.inside || shelter.hidden || player.y - groundHeight(player.x, player.z) > 2.2;

/* ---------- Двери ---------- */

/** Растёт, когда какая-то дверь повернулась: сцена обновляет её место. */
export const doorMotion = { version: 0 };

const UP = new Vector3(0, 1, 0);

function updateDoors(dt: number): void {
  for (const door of doors) {
    if (door.open === door.goal || door.part.state !== 'whole') continue;
    door.open = Math.abs(door.goal - door.open) < 0.01 ? door.goal : approach(door.open, door.goal, 9, dt);
    placeDoor(door);
  }
}

function placeDoor(door: Door): void {
  const { part, hinge, closedYaw, openYaw, open } = door;
  part.homeTurn.setFromAxisAngle(UP, closedYaw + (openYaw - closedYaw) * open);
  part.home.copy(part.geometry.userData.center as Vector3).applyQuaternion(part.homeTurn).add(hinge);
  doorMotion.version++;
}

export function nearestDoor(): { door: Door; distance: number } | null {
  let best: { door: Door; distance: number } | null = null;
  for (const door of doors) {
    if (door.part.state !== 'whole' || Math.abs(door.hinge.y - player.y) > 1.5) continue;
    // Считаем до середины проёма, а не до полотна.
    const x = door.hinge.x + Math.cos(door.closedYaw) * 0.56;
    const z = door.hinge.z - Math.sin(door.closedYaw) * 0.56;
    const distance = Math.hypot(x - player.x, z - player.z);
    if (distance < 1.9 && distance < (best?.distance ?? 9)) best = { door, distance };
  }
  return best;
}

export function toggleDoor(door: Door): void {
  door.goal = door.goal ? 0 : 1;
  sounds.door(door.goal === 1, door.hinge);
}

/* ---------- Лестницы ---------- */

export const climbing = { ladder: null as Ladder | null, up: true, along: 0 };
const CLIMB_SPEED = 3.1;
const spot = new Vector3();
let untilRung = 0;

export function nearestLadder(): { ladder: Ladder; up: boolean; distance: number } | null {
  for (const ladder of ladders) {
    const low = Math.hypot(ladder.bottom.x - player.x, ladder.bottom.z - player.z);
    if (low > 6) continue;
    if (ladder.part.state !== 'whole') return null;
    if (Math.abs(player.y - ladder.bottom.y) < 1 && low < 1.7) return { ladder, up: true, distance: low };
    const high = Math.hypot(ladder.exit.x - player.x, ladder.exit.z - player.z);
    if (Math.abs(player.y - ladder.top.y) < 0.8 && high < 1.5) return { ladder, up: false, distance: high };
  }
  return null;
}

export function startClimbing(ladder: Ladder, up: boolean): void {
  Object.assign(climbing, { ladder, up, along: up ? 0 : ladder.top.distanceTo(ladder.bottom) });
  Object.assign(player, { velocityX: 0, velocityZ: 0, velocityY: 0, knockX: 0, knockZ: 0, airborne: false, speed: 0 });
  untilRung = 0;
}

/** Лезет по лестнице. Прыжок отпускает руки. Возвращает false, если игрок не на лестнице. */
export function updateClimbing(dt: number, letGo: boolean): boolean {
  const { ladder } = climbing;
  if (!ladder) return false;
  if (letGo || ladder.part.state !== 'whole') {
    climbing.ladder = null;
    player.airborne = true;
    return true;
  }
  const length = ladder.top.distanceTo(ladder.bottom);
  climbing.along += (climbing.up ? 1 : -1.25) * CLIMB_SPEED * dt;
  const t = clamp(climbing.along / length, 0, 1);
  spot.lerpVectors(ladder.bottom, ladder.top, t);
  player.x = approach(player.x, spot.x, 12, dt);
  player.y = approach(player.y, spot.y, 14, dt);
  player.z = approach(player.z, spot.z, 12, dt);
  player.walked += CLIMB_SPEED * dt * 0.8;
  untilRung -= CLIMB_SPEED * dt;
  if (untilRung < 0) {
    untilRung = 0.84;
    sounds.step('wood', 0.4);
  }
  if (climbing.up ? climbing.along > length + 0.3 : climbing.along < -0.2) finishClimb(ladder);
  return true;
}

function finishClimb(ladder: Ladder): void {
  climbing.ladder = null;
  if (climbing.up) {
    Object.assign(player, { x: ladder.exit.x, y: ladder.exit.y, z: ladder.exit.z });
    lookAround(ladder.place);
  } else player.y = Math.max(player.y, groundHeight(player.x, player.z));
}

/** С высоты видно соседние места: они появляются на карте. */
const TOWER_SIGHT = 330;
function lookAround(index: number): void {
  const tower = PLACES[index]!;
  if (tower.kind !== 'tower') return;
  heroSays('towerTop');
  const { seenPlaces } = session.save;
  let count = 0;
  PLACES.forEach((place, i) => {
    if (seenPlaces[i] || Math.hypot(place.x - tower.x, place.z - tower.z) > TOWER_SIGHT) return;
    seenPlaces[i] = true;
    count++;
  });
  if (!count) return;
  showToast(`С вышки видно далеко. Новых мест на карте: ${count}`, 'good');
  sounds.find();
  commit();
}

/* ---------- Сундуки ---------- */

/** Пустой ящик через несколько дней снова пополняется. */
export function isStocked(container: Container): boolean {
  const { looted, days } = session.save;
  const day = looted[container.key];
  return day === undefined || days - day >= RESTOCK_DAYS;
}

export function nearestContainer(): { container: Container; distance: number } | null {
  let best: { container: Container; distance: number } | null = null;
  for (const container of containers) {
    const { home, state } = container.part;
    const distance = Math.hypot(home.x - player.x, home.z - player.z);
    if (distance > 1.75 || Math.abs(home.y - player.y) > 1.6 || state !== 'whole') continue;
    if (distance < (best?.distance ?? 9) && isStocked(container)) best = { container, distance };
  }
  return best;
}

export function search(container: Container): void {
  const { save } = session;
  save.looted[container.key] = save.days;
  sounds.chest(container.part.home);
  const from = container.part.home.clone().setY(container.part.home.y + 0.5);

  const table: LootTable = LOOT[container.kind];
  const found: string[] = [];
  if (Math.random() < table.moneyChance) {
    const money = Math.round(randomRange(...table.money));
    save.money += money;
    found.push(euro(money));
    sounds.coin(2);
  }
  const pool = [...table.items];
  for (let i = 0; i < table.rolls && pool.length; i++) {
    let roll = Math.random() * pool.reduce((sum, item) => sum + item.weight, 0);
    const index = Math.max(0, pool.findIndex((item) => (roll -= item.weight) <= 0));
    const [item] = pool.splice(index, 1);
    const count = Math.round(randomRange(...item!.count));
    addSupply(item!.id, count);
    flyToBackpack(item!.id, from);
    found.push(count > 1 ? `${supply(item!.id).name.toLowerCase()} ×${count}` : supply(item!.id).name.toLowerCase());
  }
  showToast(`${container.name}: ${found.join(', ')}`, 'good');
  let words: HeroEvent = 'chest';

  const garment = findClothes(container.place, table);
  if (garment) {
    save.clothes[garment.id] = true;
    save.worn[garment.slot] ??= garment.id;
    words = 'garment';
    showBanner(garment.name);
    showToast(`Одежда: ${clothesEffect(garment)}. Переодеться можно в рюкзаке`, 'good');
  }

  const hidden = container.artifact ?? PLACES[container.place]!.artifact;
  if (hidden && !save.artifacts[hidden]) {
    save.artifacts[hidden] = true;
    words = 'artifact';
    flyToHand(hidden, from);
    const { name, effect } = artifact(hidden);
    showBanner(name);
    showToast(`Артефакт! ${effect}`, 'good');
    sounds.find();
  }
  later(0.7, () => heroSays(words));
  commit();
}

/** Одежда, которой ещё нет. Плащ лешего ждёт только в скиту. */
function findClothes(place: number, table: LootTable): Clothes | null {
  const { save } = session;
  const missing = (id: ClothesId): boolean => !save.clothes[id];
  if (PLACES[place]!.name === 'Скит в чаще' && missing('leshy')) return clothes('leshy');
  const pool = table.clothes.filter(missing);
  return pool.length && Math.random() < table.clothesChance ? clothes(pick(pool)) : null;
}

/** Артефакт медленно подлетает к игроку: его стоит рассмотреть. */
export function flyToHand(id: ArtifactId, from: Vector3): void {
  const goal = new Vector3();
  launch({
    geometry: artifactModel(id), sharedGeometry: true, quaternion: new Quaternion(), from,
    target: () => goal.set(player.x - Math.sin(player.yaw) * 0.6, player.y + 1.4, player.z - Math.cos(player.yaw) * 0.6),
    delay: 0, duration: 1.1, onArrive: () => {},
  });
}

/* ---------- Кровати и места на карте ---------- */

export function nearestBed(): { bed: Bed; distance: number } | null {
  for (const bed of beds) {
    const { home, state } = bed.part;
    const distance = Math.hypot(home.x - player.x, home.z - player.z);
    if (distance < 1.9 && state === 'whole' && Math.abs(home.y - player.y) < 1.5) return { bed, distance };
  }
  return null;
}

function discover(): void {
  const { seenPlaces } = session.save;
  PLACES.forEach((place, i) => {
    if (seenPlaces[i] || cave.inside || Math.hypot(place.x - player.x, place.z - player.z) > 24) return;
    seenPlaces[i] = true;
    heroSays(PLACE_LINES[place.kind]);
    showBanner(place.name);
    sounds.find();
    commit();
  });
}

let untilCheck = 0;

export function updateBuildings(dt: number): void {
  updateDoors(dt);
  untilCheck -= dt;
  if (untilCheck > 0) return;
  untilCheck = 0.25;
  updateShelter();
  discover();
}

/** Новая игра: двери как были, никто не висит на лестнице. */
export function resetBuildings(): void {
  climbing.ladder = null;
  toldAboutDoor = false;
}

