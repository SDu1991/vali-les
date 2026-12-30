import { Quaternion, Vector3 } from 'three';
import { FROST_CRACK_CHANCE } from '../../data/seasons.ts';
import { FINDS, FIND_CHANCE } from '../../data/finds.ts';
import { SP, SPECIES } from '../../data/species.ts';
import { showBanner, showToast } from '../../store/gameStore.ts';
import {
  addItem, newId, removeItem, touchList, world,
  type Chain, type CutMark, type FallingTree, type LyingTrunk, type TrunkLog,
} from '../../store/worldStore.ts';
import { crashSize, sounds } from '../core/audio.ts';
import { clock, later } from '../core/clock.ts';
import { clamp, lerp, pick, randomRange, smoothstep } from '../core/math.ts';
import { makeLog } from '../models/logModels.ts';
import { UP } from '../models/ModelBuilder.ts';
import { trunkRadius, trunkTop } from '../models/treeModels.ts';
import { slicePart, thinnestLevel } from '../models/trunkCut.ts';
import { WATER_LEVEL, groundHeight } from '../world/terrain.ts';
import type { Tree } from '../world/forest.ts';
import { euro } from '../../format.ts';
import { currentSeason, today } from './calendar.ts';
import { catcherInPath, cuttingOf, fallDirection, isPlayerInPath, treesInPath } from './fellPlan.ts';
import { grumble, noteDeed } from './neighbours.ts';
import { maybeFindSapling, regrowStumps, woodsChanged } from './woods.ts';
import { scareAnimals } from './animals.ts';
import { hurtPlayer } from './survival.ts';
import { crushAlong } from './destruction.ts';
import { dropAcorn, dropFind, dropLog } from './logs.ts';
import { burst } from './particles.ts';
import { addShake, player } from './player.ts';
import { quad } from './quad.ts';
import { commit, session } from './session.ts';
import { startCutting } from './toolUse.ts';
import { heroSays } from './voice.ts';

/** Через сколько пропадает брошенный ствол. */
const TRUNK_LIFETIME = 900;

/** Отделяет верх от пня и роняет его в сторону (dx, dz). chain есть у деревьев, которые свалило домино. */
export function fellTree(
  tree: Tree, dx: number, dz: number, chain: Chain = { count: 1, pending: 1, value: 0 },
): void {
  const cutting = startCutting(tree);
  const { cut } = cutting;
  const species = SPECIES[tree.species]!;
  const level = thinnestLevel(cut);
  const last = cut.levels.length - 1;
  const cutHeight = cut.levels[level]!;

  tree.state = 'down';
  addItem('stumps', { tree, geometry: slicePart(tree, cut, 0, level, true, false), shared: false, cutAt: today() });
  woodsChanged(tree);

  // Куда ляжет ствол: комель рядом с пнём, верхушка в сторону падения по рельефу.
  const length = trunkTop(species) * tree.scale * 0.88 - cutHeight;
  const radius = trunkRadius(species, 1.2) * tree.scale;
  const baseX = tree.x + dx * (tree.radius * 0.9 + 0.35);
  const baseZ = tree.z + dz * (tree.radius * 0.9 + 0.35);
  const startGround = groundHeight(baseX, baseZ);
  const endGround = groundHeight(baseX + dx * length, baseZ + dz * length);
  let bump = 0; // Самый высокий бугор под стволом.
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    const ground = groundHeight(baseX + dx * length * t, baseZ + dz * length * t);
    bump = Math.max(bump, ground - lerp(startGround, endGround, t));
  }
  const direction = new Vector3(
    dx * length, endGround - startGround - radius * 0.3, dz * length,
  ).normalize();
  const start = new Vector3(tree.x, tree.y + cutHeight, tree.z);

  addItem('falling', {
    id: newId(), chain, tree, cutHeight, length, radius, direction, start,
    geometry: slicePart(tree, cut, level, last, true, true),
    position: start.clone(),
    landing: new Vector3(
      baseX, Math.max(startGround, WATER_LEVEL - 0.4) + radius * 0.92 + bump * 0.8, baseZ,
    ),
    axis: new Vector3(dz, 0, -dx),
    directionX: dx, directionZ: dz,
    angle: 0.015, speed: 0.05, endAngle: Math.acos(clamp(direction.y, -1, 1)),
  });
  removeItem('cutting', cutting);
  cut.geometry.dispose();

  sounds.creak({ x: tree.x, y: tree.y + 2, z: tree.z });
  scareAnimals(tree.x, tree.z, 14 + tree.height);
  showBanner(tree.species === SP.grandpa ? 'ДЕД ПАДАЕТ!' : 'Берегись!');
  addShake(0.15);
}

export function updateFalling(dt: number): void {
  for (const fall of world().falling) {
    const { tree } = fall;
    const species = SPECIES[tree.species]!;
    // Перевёрнутый маятник: чем сильнее наклон, тем быстрее падает. Высокие падают медленнее.
    fall.speed += dt * (15 / (5 + tree.height * 0.62)) * (Math.sin(fall.angle) + 0.045);
    fall.angle = Math.min(fall.angle + fall.speed * dt, fall.endAngle);
    fall.position.lerpVectors(fall.start, fall.landing, smoothstep(0.75, 1, fall.angle / fall.endAngle));

    if (Math.random() < dt * 30) {
      const reach = Math.sin(fall.angle) * tree.height * 0.7;
      burst(
        fall.position.x + fall.directionX * reach,
        fall.position.y + Math.cos(fall.angle) * tree.height * 0.7,
        fall.position.z + fall.directionZ * reach,
        {
          count: 2, color: species.leafColors, size: 0.11, speed: 1, gravity: 1.2, life: 2.5,
          flat: true, spread: species.crownWidth, drag: 0.6,
        },
      );
    }
    if (fall.angle >= fall.endAngle) land(fall);
  }
}

function land(fall: FallingTree): void {
  const { tree, landing, directionX: dx, directionZ: dz, length } = fall;
  const species = SPECIES[tree.species]!;
  const size = crashSize(tree.radius);
  const distance = Math.hypot(player.x - tree.x, player.z - tree.z);
  sounds.crash(size, { x: landing.x + dx * length * 0.4, y: landing.y, z: landing.z + dz * length * 0.4 });
  addShake(clamp(size * 0.5 * (1 - distance / 60), 0.05, 1));
  const catcher = catcherInPath(tree, dx, dz);
  if (!catcher && fall.chain.count === 1) showBanner(size > 1.5 ? 'БАБАХ!' : 'Хрясь!');

  for (let i = 0; i < 7; i++) {
    const at = (length * (i + 0.5)) / 7;
    const x = landing.x + dx * at;
    const z = landing.z + dz * at;
    burst(x, groundHeight(x, z) + 0.2, z, {
      count: 3, color: [0xe0d0b0, 0xece1c6], size: 0.15 * size, speed: 1.6,
      direction: [0, 0.5, 0], gravity: 1, life: 1.4, spread: 0.5, drag: 1.5,
    });
  }
  for (let i = 0; i < 5; i++) {
    const at = length * (0.55 + i * 0.13);
    burst(landing.x + dx * at, landing.y + 0.8, landing.z + dz * at, {
      count: 14, color: species.leafColors, size: 0.13 * Math.sqrt(size), speed: 3,
      gravity: 2, life: 3, flat: true, spread: species.crownWidth * 0.7, drag: 1.1,
    });
  }

  knockNeighbours(fall);
  hitPlayer(fall);
  crushAlong(tree.x, tree.z, dx, dz, tree.height * 0.9, tree.radius);
  removeItem('falling', fall);
  fall.geometry.dispose();
  if (catcher) catchTrunk(fall, catcher);
  else layTrunk(fall);
  countTree(tree);
  settleChain(fall);
  maybeFindSapling();
  grumble();

  const middleX = landing.x + dx * length * 0.6;
  const middleZ = landing.z + dz * length * 0.6;
  if (tree.species === SP.grandpa) dropAcorn(middleX, middleZ);
  else if (session.save.stats.trees > 2 && Math.random() < FIND_CHANCE) {
    dropFind(chooseFind(tree.species), middleX, middleZ);
  }
  commit();
}

/** Домино: тяжёлый ствол валит деревья потоньше и любые, у которых готов подпил. */
function knockNeighbours({ tree, chain, directionX: dx, directionZ: dz }: FallingTree): void {
  const { falls, shaken } = treesInPath(tree, dx, dz);
  for (const other of shaken) {
    burst(other.x, other.y + other.height * 0.6, other.z, {
      count: 6, color: SPECIES[other.species]!.leafColors, size: 0.1, speed: 1, gravity: 1,
      life: 3, flat: true, spread: 1.4, drag: 0.6,
    });
  }
  chain.pending += falls.length;
  falls.forEach((hit, i) => {
    later(0.15 + i * 0.16, () => {
      if (hit.tree.state === 'down') {
        chain.pending--; // Его успело свалить другое дерево.
        closeChain(chain);
        return;
      }
      // С подпилом дерево падает в свою сторону, поэтому домино умеет поворачивать.
      const cutting = cuttingOf(hit.tree);
      const turn = 0.2;
      const { x, z } = cutting?.notched
        ? fallDirection(cutting)
        : { x: dx * Math.cos(turn) - dz * Math.sin(turn), z: dx * Math.sin(turn) + dz * Math.cos(turn) };
      chain.count++;
      showBanner(`Домино ×${chain.count}!`);
      heroSays('domino');
      fellTree(hit.tree, x, z, chain);
    });
  });
}

/** Доля цены всех брёвен, которую домино добавляет за каждое дерево после первого. */
const DOMINO_BONUS = 0.08;

function settleChain({ chain, tree }: FallingTree): void {
  const { logPrice, logCount } = SPECIES[tree.species]!;
  chain.value += logPrice * logCount * tree.scale ** 2;
  chain.pending--;
  closeChain(chain);
}

/** Последнее дерево цепочки легло: считаем премию. */
function closeChain(chain: Chain): void {
  if (chain.pending > 0 || chain.count < 2) return;
  const { save } = session;
  const bonus = Math.max(3, Math.round(chain.value * DOMINO_BONUS * Math.min(10, chain.count - 1)));
  const record = chain.count > save.skill.domino;
  if (record) save.skill.domino = chain.count;
  save.money += bonus;
  save.stats.earned += bonus;
  sounds.buy();
  noteDeed('domino', chain.count);
  showToast(`Домино ×${chain.count}: премия ${euro(bonus)}${record && chain.count > 2 ? '. Новый рекорд!' : ''}`, 'good');
}

function hitPlayer({ tree, directionX: dx, directionZ: dz }: FallingTree): void {
  if (quad.riding || !isPlayerInPath(tree, dx, dz)) return;
  const side = (player.z - tree.z) * dx - (player.x - tree.x) * dz < 0 ? -1 : 1;
  player.knockX = -dz * side * 9;
  player.knockZ = dx * side * 9;
  player.roll = 0.5 * side;
  addShake(1);
  sounds.bonk();
  heroSays('treeOnHead');
  hurtPlayer(32, null);
  showToast('Бревном по шапке! Дерево падает в сторону подпила: сделай его и обойди', 'warn');
}

/** Во сколько раз дороже бревно, которое легло точно в тачку. */
const BULLSEYE_PRICE = 1.5;

/** Ствол лёг на тачку или прицеп: сам разваливается на брёвна, и они сразу грузятся. */
function catchTrunk(fall: FallingTree, catcher: 'cart' | 'trailer'): void {
  const trunk = layTrunk(fall, true);
  for (const log of trunk.logs) log.price *= BULLSEYE_PRICE;
  trunk.marks.forEach((mark) => buckTrunk(trunk, mark));
  if (!trunk.marks.length) removeItem('trunks', trunk);
  session.save.skill.bullseye++;
  noteDeed('bullseye', 1);
  heroSays('bullseye');
  showBanner(catcher === 'cart' ? 'В ТАЧКУ!' : 'В ПРИЦЕП!');
  showToast('Точное попадание! Эти брёвна стоят в полтора раза дороже', 'good');
  sounds.find();
}

/** Превращает упавшее дерево в лежащий ствол с метками для распила. */
function layTrunk(fall: FallingTree, soft = false): LyingTrunk {
  const { tree, landing, direction, length, radius, cutHeight } = fall;
  const { scale } = tree;
  const species = SPECIES[tree.species]!;
  const count = species.logCount;
  const segment = length / count;
  const pointAt = (at: number): Vector3 => landing.clone().addScaledVector(direction, at);
  const radiusAt = (height: number): number =>
    trunkRadius(species, Math.max(height / scale, 0.9)) * scale;

  const logs: TrunkLog[] = [];
  const marks: CutMark[] = [];
  for (let i = 0; i < count; i++) {
    const bottom = Math.min(radiusAt(cutHeight + segment * i), radius * 1.1);
    const top = radiusAt(cutHeight + segment * (i + 1));
    logs.push({
      geometry: makeLog(tree.species, bottom, top, segment - 0.1, i * 9 + 5),
      position: pointAt(segment * (i + 0.5)),
      radius: (bottom + top) / 2,
      weight: Math.round(species.logWeight * scale * scale),
      price: species.logPrice * scale * scale,
      released: false,
    });
    if (i < count - 1) {
      const at = segment * (i + 1);
      marks.push({ at, position: pointAt(at), radius: top, progress: 0, done: false });
    }
  }
  // Мороз делает древесину хрупкой: от удара о землю бревно может треснуть.
  if (!soft && currentSeason().id === 'winter' && Math.random() < FROST_CRACK_CHANCE) {
    const cracked = pick(logs);
    cracked.price *= 0.5;
    sounds.breakWood(1, cracked.position);
    showToast('Хрусть! Мороз: одно бревно треснуло и подешевело вдвое. В тачке не трескаются', 'warn');
  }
  const trunk: LyingTrunk = {
    id: newId(), tree, species: tree.species, origin: landing, direction, length, radius, logs, marks,
    quaternion: new Quaternion().setFromUnitVectors(UP, direction), landedAt: clock.time,
  };
  addItem('trunks', trunk);
  return trunk;
}

function countTree(tree: Tree): void {
  const { felled, stats } = session.save;
  stats.trees++;
  if (stats.trees === 1) heroSays('firstTree');
  else if (crashSize(tree.radius) > 1.5 && tree.species !== SP.grandpa) heroSays('bigTree');
  felled[tree.species] = (felled[tree.species] ?? 0) + 1;
  if (felled[tree.species] === 1 && tree.species !== SP.grandpa) {
    showToast(`Новая порода в журнале: ${SPECIES[tree.species]!.name}`, 'good');
  }
}

function chooseFind(species: number): number {
  const all = FINDS.map((_, i) => i);
  const special = all.filter((i) => FINDS[i]!.species === species);
  const common = all.filter((i) => FINDS[i]!.species === undefined && !FINDS[i]!.place);
  return special.length && Math.random() < 0.6 ? special[0]! : pick(common);
}

/** Метка допилена: брёвна, свободные с обеих сторон, отваливаются. */
export function buckTrunk(trunk: LyingTrunk, mark: CutMark): void {
  mark.done = true;
  session.save.stats.cuts++;
  sounds.log();
  trunk.logs.forEach((log, i) => {
    const freeBefore = i === 0 || trunk.marks[i - 1]!.done;
    const freeAfter = i === trunk.logs.length - 1 || trunk.marks[i]!.done;
    if (log.released || !freeBefore || !freeAfter) return;
    log.released = true;
    const { x, z } = trunk.direction;
    const velocity = new Vector3(
      randomRange(-0.8, 0.8) + z * randomRange(-1, 1), 2, randomRange(-0.8, 0.8) - x * randomRange(-1, 1),
    );
    dropLog(log, trunk.species, trunk.quaternion, velocity);
  });
  if (trunk.marks.every((m) => m.done)) removeItem('trunks', trunk);
  else touchList('trunks');
}

/** Раз в несколько секунд: отращивает деревья и убирает забытые стволы. */
export function updateRegrowth(): void {
  for (const trunk of world().trunks) {
    const far = Math.hypot(trunk.origin.x - player.x, trunk.origin.z - player.z) > 60;
    if (!far || clock.time - trunk.landedAt < TRUNK_LIFETIME) continue;
    trunk.logs.forEach((log) => log.released || log.geometry.dispose());
    removeItem('trunks', trunk);
  }
  regrowStumps();
}
