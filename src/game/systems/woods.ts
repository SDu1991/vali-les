import { SP, SPECIES } from '../../data/species.ts';
import {
  GROWN_PRICE, MOON_CHANCE, PRICE_LIMITS, RARE_CHANCE, RARE_SPECIES, REGROW_DAYS, SAPLING_DAYS, SEED_CHANCE, WASTE_PRICE,
} from '../../data/woods.ts';
import { showBanner, showToast } from '../../store/gameStore.ts';
import { emptyWoods } from '../../store/save.ts';
import { addItem, removeItem, world, type Stump } from '../../store/worldStore.ts';
import { sounds } from '../core/audio.ts';
import { clamp, pick } from '../core/math.ts';
import { createTrunkCut, slicePart } from '../models/trunkCut.ts';
import { changeSpecies, touchForest, trees, type Tree } from '../world/forest.ts';
import { countPlots, fadePlots, isWaste, wasteland } from '../world/plots.ts';
import { zoneAt } from '../world/terrain.ts';
import { currentSeason, today } from './calendar.ts';
import { noteDeed } from './neighbours.ts';
import { burst } from './particles.ts';
import { player } from './player.ts';
import { beforeCommit, commit, session } from './session.ts';
import { addSupply, countOf } from './survival.ts';
import { heroSays } from './voice.ts';

/** Живой лес: пни, саженцы, пустоши и цена древесины. Лес помнит всё, что с ним сделали. */

const distanceToPlayer = (tree: Tree): number => Math.hypot(tree.x - player.x, tree.z - player.z);

/** Лес изменился: пересчитываем участки и предупреждаем о новой пустоши. */
export function woodsChanged(tree: Tree): void {
  const before = isWaste(tree.x, tree.z);
  countPlots();
  touchForest();
  const after = isWaste(tree.x, tree.z);
  if (!before && after) {
    showBanner('Пустошь…');
    heroSays('wasteland');
    showToast('Ты вырубил это место подчистую. Звери ушли, цена на древесину упала. Посади саженцы на пнях', 'warn');
  } else if (before && !after) {
    showBanner('Лес возвращается!');
    showToast('Земля снова зеленеет, звери придут следом', 'good');
    sounds.find();
  }
}

/** Множитель цены: покупатели не любят дерево с пустошей и ценят тех, кто сажает. */
export function priceFactor(): number {
  const care = 1 - wasteland.count * WASTE_PRICE + session.save.skill.grown * GROWN_PRICE;
  return clamp(care, PRICE_LIMITS.min, PRICE_LIMITS.max) * currentSeason().price;
}

/** Под сваленным деревом иногда находится саженец. */
export function maybeFindSapling(): void {
  if (Math.random() > SEED_CHANCE) return;
  addSupply('sapling', 1);
  if (countOf('sapling') === 1) showToast('Под деревом нашёлся саженец! Подойди к любому пню и посади', 'good');
  else showToast('Саженец: +1');
}

/* ---------- Посадка и рост ---------- */

/** Ближайший пень, на который можно посадить дерево. */
export function nearestStump(): { stump: Stump; distance: number } | null {
  let best: { stump: Stump; distance: number } | null = null;
  for (const stump of world().stumps) {
    if (stump.tree.species === SP.grandpa) continue;
    const distance = distanceToPlayer(stump.tree) - stump.tree.radius;
    if (distance < 2.1 && distance < (best?.distance ?? Infinity)) best = { stump, distance };
  }
  return best;
}

function chooseSapling(tree: Tree): number {
  const roll = Math.random();
  if (roll < MOON_CHANCE) return SP.moonBirch;
  if (roll < MOON_CHANCE + RARE_CHANCE) return pick(RARE_SPECIES[zoneAt(tree.x, tree.z)] ?? [SP.oak]);
  return tree.native.species;
}

function dropStump(stump: Stump): void {
  removeItem('stumps', stump);
  if (!stump.shared) stump.geometry.dispose();
}

export function plantSapling(stump: Stump): void {
  if (!countOf('sapling')) return;
  const { tree } = stump;
  addSupply('sapling', -1);
  dropStump(stump);
  tree.state = 'sapling';
  addItem('saplings', { tree, species: chooseSapling(tree), growth: 0 });
  session.save.skill.planted++;
  sounds.rustle();
  burst(tree.x, tree.y + 0.2, tree.z, { count: 12, color: [0x6b4a35, 0x9fd06f, 0x8a6a4a], size: 0.06, speed: 1.6, life: 0.9, spread: 0.2 });
  const season = currentSeason();
  showToast(season.id === 'winter' ? 'Посажено. Зимой растёт медленно, зато весной наверстает' : 'Посажено! Загляни сюда через день-другой', 'good');
  noteDeed('plant', 1);
  woodsChanged(tree);
  commit();
}

let lastDay = -1;

/** Растит саженцы и пни. Сон тоже считается: ночь прошла, лес подрос. */
export function updateWoods(dt: number): void {
  fadePlots(dt);
  const now = today();
  const passed = lastDay < 0 ? 0 : Math.max(0, now - lastDay);
  lastDay = now;
  if (!passed) return;
  const speed = currentSeason().growth / SAPLING_DAYS;
  for (const sapling of world().saplings) {
    sapling.growth = Math.min(1, sapling.growth + passed * speed);
    // Взрослое дерево не вырастает прямо на игроке.
    if (sapling.growth < 1 || distanceToPlayer(sapling.tree) < sapling.tree.radius + 1.2) continue;
    const { tree, species } = sapling;
    removeItem('saplings', sapling);
    if (species !== tree.species) changeSpecies(tree, species);
    tree.state = 'standing';
    session.save.skill.grown++;
    const { name } = SPECIES[species]!;
    if (species === SP.moonBirch) {
      showBanner('Лунная берёза!');
      showToast('Из твоего саженца выросла лунная берёза. Такой нет больше нигде', 'good');
      sounds.find();
    } else if (species !== tree.native.species) showToast(`Из саженца выросла редкость: ${name.toLowerCase()}`, 'good');
    noteDeed('grow', 1);
    woodsChanged(tree);
  }
}

/** Пень сам прорастает, пока игрок далеко. На пустоши это долго. */
export function regrowStumps(): void {
  const now = today();
  let changed = false;
  for (const stump of world().stumps) {
    const { tree, cutAt } = stump;
    const days = isWaste(tree.x, tree.z) ? REGROW_DAYS.waste : REGROW_DAYS.forest;
    if (tree.species === SP.grandpa || distanceToPlayer(tree) < 45 || now - cutAt < days) continue;
    tree.state = 'standing';
    dropStump(stump);
    changed = true;
  }
  if (!changed) return;
  countPlots();
  touchForest();
}

/* ---------- Сохранение ---------- */

/** Пень для старых вырубок: один на породу, размером с дерево масштаба 1. */
const stumpModels = new Map<number, Stump['geometry']>();
function stumpModel(species: number): Stump['geometry'] {
  let geometry = stumpModels.get(species);
  if (!geometry) {
    const { radius, height } = SPECIES[species]!;
    const sample = { species, radius, height, scale: 1 } as Tree;
    const cut = createTrunkCut(sample);
    geometry = slicePart(sample, cut, 0, cut.levels.findIndex((y) => y > 0.75), true, false);
    cut.geometry.dispose();
    stumpModels.set(species, geometry);
  }
  return geometry;
}

beforeCommit.push(() => {
  const woods = emptyWoods();
  woods.treeCount = trees.length;
  const { stumps, trunks, saplings } = world();
  // Нераспиленный ствол не сохраняется, поэтому его дерево после загрузки снова стоит.
  const lying = new Set(trunks.map((trunk) => trunk.tree));
  for (const { tree, cutAt } of stumps) {
    if (tree.species !== SP.grandpa && !lying.has(tree)) woods.down[tree.id] = Math.round(cutAt * 100) / 100;
  }
  for (const { tree, species, growth } of saplings) woods.saplings[tree.id] = { species, growth: Math.round(growth * 1000) / 1000 };
  for (const tree of trees) if (tree.species !== tree.native.species) woods.species[tree.id] = tree.species;
  session.save.woods = woods;
});

/** Восстанавливает лес таким, каким его оставили. */
export function restoreWoods(): void {
  const { woods } = session.save;
  lastDay = -1;
  if (woods.treeCount === trees.length) {
    for (const [id, species] of Object.entries(woods.species)) changeSpecies(trees[Number(id)]!, species);
    for (const [id, cutAt] of Object.entries(woods.down)) {
      const tree = trees[Number(id)]!;
      tree.state = 'down';
      addItem('stumps', { tree, geometry: stumpModel(tree.species), shared: true, cutAt });
    }
    for (const [id, { species, growth }] of Object.entries(woods.saplings)) {
      const tree = trees[Number(id)]!;
      tree.state = 'sapling';
      addItem('saplings', { tree, species, growth });
    }
  }
  countPlots();
  fadePlots(0, true);
  touchForest();
}
