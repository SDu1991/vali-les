import { GRANDPA_LINES } from '../../data/phrases.ts';
import { SP, SPECIES } from '../../data/species.ts';
import { AXES, SAWS } from '../../data/tools.ts';
import { showToast } from '../../store/gameStore.ts';
import type { Tool } from '../../store/save.ts';
import { addItem, touchList, world, type CuttingTree } from '../../store/worldStore.ts';
import { sounds } from '../core/audio.ts';
import { clock } from '../core/clock.ts';
import { input } from '../core/input.ts';
import { pick, randomRange } from '../core/math.ts';
import { carve, createTrunkCut } from '../models/trunkCut.ts';
import { touchForest } from '../world/forest.ts';
import { STAMINA } from '../../data/survival.ts';
import { findTarget, type Target } from './aim.ts';
import { currentSeason } from './calendar.ts';
import { BACK_CUT, NOTCH_READY, fallDirection, isPlayerInPath } from './fellPlan.ts';
import { noteDeed } from './neighbours.ts';
import { buckTrunk, fellTree } from './felling.ts';
import { damagePart } from './destruction.ts';
import { areHandsBusy, startGesture } from './gestures.ts';
import { hitAnimal } from './animals.ts';
import { burst } from './particles.ts';
import { addShake, eyePosition, player } from './player.ts';
import { isRodInHands, switchBait, updateFishing } from './fishing.ts';
import { climbing } from './buildings.ts';
import { reload, rifleTarget, updateRifle } from './rifle.ts';
import { quad } from './quad.ts';
import { swim } from './swimming.ts';
import { cart, releaseCart } from './wheelbarrow.ts';
import { spendStamina, swingPace } from './survival.ts';
import { commit, currentAxe, currentSaw, currentTool, hasArtifact, isRifleInHands, isSawInHands, session } from './session.ts';
import { heroSays, say } from './voice.ts';

/** Состояние рук. По нему scene/Hands.tsx двигает топор и пилу. */
export const hands = {
  target: null as Target | null,
  /** Замах от 0 до 1, −1 когда топор в покое. */
  swing: -1,
  /** idle: пила тарахтит, revving: газ вхолостую, cutting: режет. */
  saw: 'idle' as 'idle' | 'revving' | 'cutting',
  /** 1 сразу после смены инструмента, плавно падает до 0. */
  switching: 0,
  /** Каким из ударов бьём, см. SWINGS в scene/handPoses.ts. */
  variant: 0,
  /** Попал ли текущий удар: топор застревает, а не пролетает. */
  landed: false,
};

let hitDone = false;
let sawTime = 0;
const lastWarning = new Map<string, number>();

/** Показывает предупреждение не чаще раза в 2.6 секунды. */
function warn(key: string, text: string): void {
  if (clock.time - (lastWarning.get(key) ?? -10) < 2.6) return;
  lastWarning.set(key, clock.time);
  showToast(text, 'warn');
}

export function updateTool(dt: number): void {
  const isSaw = isSawInHands();
  const isRifle = isRifleInHands();
  hands.target = quad.riding || isRodInHands() ? null : isRifle ? rifleTarget() : findTarget(isSaw);
  const isRod = isRodInHands();
  updateFishing(dt, isRod && !quad.riding && !cart.held && !climbing.ladder && !swim.active && hands.switching < 0.2);
  updateRifle(dt, isRifle && !quad.riding && !cart.held && !swim.active && !climbing.ladder && hands.switching < 0.2);
  hands.switching = Math.max(0, hands.switching - dt * 3.2);
  hands.saw = 'idle';
  if (swim.active) {
    hands.target = null;
    hands.swing = -1;
    return;
  }
  if (quad.riding) return;
  if (cart.held) {
    // Замахнулся: тачка сама встаёт на ножки, руки свободны.
    hands.target = null;
    hands.swing = -1;
    if (input.attack) releaseCart();
    return;
  }
  if (climbing.ladder || isRifle || isRod) return;
  if (isSaw) useSaw(dt);
  else useAxe(dt);
}

/** Удары чередуются. По лежачему бьём сверху, по зверю с размаху. */
function chooseSwing(): number {
  const kind = hands.target?.kind;
  if (kind === 'mark') return 1;
  if (kind === 'animal') return pick([0, 2]);
  if (kind === 'part') return pick([0, 1, 2]);
  return hands.variant === 0 && Math.random() < 0.6 ? pick([1, 2]) : 0;
}

function useSaw(dt: number): void {
  if (!input.attack || hands.switching > 0.2 || areHandsBusy()) return;
  const { save } = session;
  if (save.fuel <= 0) {
    warn('fuel', 'Бак пуст: колонка во дворе или топор');
    return;
  }
  hands.saw = 'revving';
  if (!hands.target) return;

  hands.saw = 'cutting';
  save.fuel = Math.max(0, save.fuel - dt);
  spendStamina(STAMINA.saw * dt);
  addShake(0.05);
  if (Math.random() < dt * 14) sounds.sawBite();
  // Ствол перестраивается около 20 раз в секунду, чаще незачем.
  sawTime += dt;
  if (sawTime > 0.045) {
    strike(hands.target, currentSaw()!.power * sawTime, true);
    sawTime = 0;
  }
  if (save.fuel === 0) warn('fuel', 'Бензин кончился. Смени пилу на топор');
}

function useAxe(dt: number): void {
  const { save } = session;
  const axe = currentAxe();
  const wear = axe.wear * (hasArtifact('whetstone') ? 0.5 : 1);
  if (hands.swing < 0) {
    if (!input.attack || hands.switching > 0.2 || areHandsBusy()) return;
    hands.swing = 0;
    hands.landed = false;
    hands.variant = chooseSwing();
    hitDone = false;
  }
  hands.swing += dt / (axe.swingTime * swingPace());

  // Лезвие касается дерева чуть позже середины замаха.
  if (hands.swing > 0.52 && !hitDone) {
    hitDone = true;
    hands.landed = hands.target !== null;
    if (hands.landed) player.kick = 1;
    spendStamina(STAMINA.chop);
    if (hands.target?.kind === 'animal') {
      const { animal } = hands.target;
      hitAnimal(animal, (axe.power / AXES[0]!.power) * 22 * (0.6 + 0.4 * (save.sharpness / 100)));
      save.sharpness = Math.max(0, save.sharpness - wear * 0.5);
      addShake(0.12);
    } else if (hands.target?.kind === 'part') {
      damagePart(hands.target.part, (axe.power / AXES[0]!.power) * (0.7 + 0.3 * (save.sharpness / 100)), eyePosition());
      save.sharpness = Math.max(0, save.sharpness - wear * 0.4);
      addShake(0.1);
    } else if (hands.target) {
      const species = SPECIES[hands.target.species]!;
      const sharpness = 0.45 + 0.55 * (save.sharpness / 100);
      if (axe.tier >= species.minTier) sounds.chop(species.hardness);
      else sounds.clank();
      strike(hands.target, axe.power * sharpness, false);
      save.sharpness = Math.max(0, save.sharpness - wear);
      addShake(0.09);
      if (save.sharpness < 15) warn('dull', 'Топор затупился. Точило стоит во дворе');
    } else {
      sounds.miss();
    }
  }
  if (hands.swing >= 1) hands.swing = -1;
}

/** Слабый инструмент почти не берёт твёрдое дерево: возвращает множитель силы. */
function effectiveness(speciesIndex: number): number {
  const { minTier, name } = SPECIES[speciesIndex]!;
  if (currentTool().tier >= minTier) return 1;
  if (speciesIndex === SP.grandpa) {
    warn('weak', 'Дед-Дуб даже не почувствовал. Нужен «Зверь-120».');
  } else {
    const suitable = [...AXES, ...SAWS]
      .filter((tool) => tool.tier >= minTier)
      .sort((a, b) => a.price - b.price)[0]!;
    warn('weak', `${name} почти не поддаётся. Нужно: ${suitable.name.toLowerCase()}`);
  }
  return 0.22;
}

function strike(target: Target, power: number, isSaw: boolean): void {
  if (target.kind === 'animal') {
    // Сюда попадает только пила: топор бьёт зверя в useAxe.
    hitAnimal(target.animal, (60 + 170 * currentSaw()!.power) * sawTime, true);
    return;
  }
  if (target.kind === 'part') {
    const { part } = target;
    damagePart(part, (3 + currentSaw()!.power * 9) * sawTime * (part.matter === 'wood' ? 1 : 0.35), eyePosition(), 0.6);
    if (Math.random() < 0.4) burst(part.home.x, part.home.y, part.home.z, { count: 2, color: [0xe8c997, 0xd9b184], size: 0.025, speed: 2.5, life: 0.6 });
    return;
  }
  const species = SPECIES[target.species]!;
  const depth = (power * effectiveness(target.species)) / (species.hardness * currentSeason().hardness);
  if (target.kind === 'tree') strikeTree(target, depth, isSaw);
  else strikeMark(target, depth, isSaw);
}

function strikeTree(target: Target & { kind: 'tree' }, depth: number, isSaw: boolean): void {
  const { tree, angle, height } = target;
  const cutting = startCutting(tree);
  const previous = cutting.cut.progress;
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const notch = fallDirection(cutting);
  const fromBehind = cutting.notched && dx * notch.x + dz * notch.z < -0.45;
  // Пропил сзади идёт легче: ствол уже держится на честном слове.
  carve(tree, cutting.cut, height, angle, depth * (fromBehind ? 1.4 : 1), isSaw);
  if (!isSaw) cutting.shake = 0.25;
  aimFall(cutting, dx, dz, fromBehind, cutting.cut.progress - previous);
  const edge = tree.radius * 0.95;
  chips(tree.x + dx * edge, tree.y + cutting.cut.cutHeight, tree.z + dz * edge, dx, dz, tree.species, isSaw);
  if (!isSaw && Math.random() < 0.6) {
    // С кроны сыплются листья.
    burst(tree.x, tree.y + tree.height * 0.55, tree.z, {
      count: 3, color: SPECIES[tree.species]!.leafColors, size: 0.09, speed: 0.5,
      direction: [0, -0.4, 0], gravity: 0.9, life: 3, flat: true, drag: 0.6,
      spread: SPECIES[tree.species]!.crownWidth * 0.5,
    });
  }

  if (tree.species === SP.grandpa) {
    for (const [index, [progress, text]] of GRANDPA_LINES.entries()) {
      const firstHit = progress === 0 && previous === 0;
      if (firstHit || (previous < progress && cutting.cut.progress >= progress)) {
        const place = { x: tree.x, y: tree.y + 3, z: tree.z };
        if (!say(`grandpa-line-${index}`, { place, echo: 0.5 })) showToast(`Дед-Дуб: «${text}»`, 'good');
      }
    }
  }
  if (cutting.cut.progress >= 1) {
    const clean = cutting.back >= BACK_CUT;
    const { x, z } = turned(fallDirection(cutting), clean ? 0.03 : 0.2);
    if (clean) {
      session.save.skill.clean++;
      noteDeed('clean', 1);
    }
    if (isPlayerInPath(tree, x, z)) {
      heroSays('runFromTree');
      showToast('Падает на тебя! В СТОРОНУ!', 'warn');
    }
    fellTree(tree, x, z);
  }
}

function strikeMark(target: Target & { kind: 'mark' }, depth: number, isSaw: boolean): void {
  const { trunk, mark } = target;
  mark.progress = Math.min(1, mark.progress + depth / (trunk.radius * 0.62));
  const { x, y, z } = mark.position;
  chips(
    x, y + trunk.radius * 0.7, z, randomRange(-0.4, 0.4), randomRange(-0.4, 0.4), trunk.species, isSaw,
  );
  if (mark.progress >= 1) buckTrunk(trunk, mark);
}

/** Первый удар: заменяем дерево из общей сетки на отдельное, которое можно вырубать. */
export function startCutting(tree: CuttingTree['tree']): CuttingTree {
  const existing = world().cutting.find((c) => c.tree === tree);
  if (existing) return existing;
  const cutting: CuttingTree = {
    tree, cut: createTrunkCut(tree), shake: 0, notchX: 0, notchZ: 0, notched: false, back: 0,
  };
  tree.state = 'cutting';
  touchForest();
  addItem('cutting', cutting);
  return cutting;
}

/** Запоминает, с какой стороны рубят. Первые удары это подпил: в ту сторону дерево и упадёт. */
function aimFall(cutting: CuttingTree, dx: number, dz: number, fromBehind: boolean, gained: number): void {
  if (cutting.notched) {
    if (fromBehind) cutting.back += gained;
    return;
  }
  const weight = Math.max(gained, 0.01);
  cutting.notchX += dx * weight;
  cutting.notchZ += dz * weight;
  if (cutting.cut.progress < NOTCH_READY) return;
  cutting.notched = true;
  sounds.creak({ x: cutting.tree.x, y: cutting.tree.y + 2, z: cutting.tree.z });
  if (session.save.skill.clean < 4) showToast('Подпил готов! Дерево упадёт в эту сторону. Обойди и дорубай сзади', 'good');
}

/** Небольшая случайность: чем чище работа, тем точнее падение. */
function turned({ x, z }: { x: number; z: number }, spread: number): { x: number; z: number } {
  const angle = Math.atan2(z, x) + randomRange(-spread, spread);
  return { x: Math.cos(angle), z: Math.sin(angle) };
}

function chips(
  x: number, y: number, z: number, dx: number, dz: number, species: number, isSaw: boolean,
): void {
  const { woodColor, barkColor } = SPECIES[species]!;
  burst(x, y, z, {
    color: [woodColor, woodColor, barkColor],
    ...(isSaw
      ? { count: 3, size: 0.022, speed: 3, direction: [dx, 0.1, dz], life: 0.7 }
      : { count: 9, size: 0.05, speed: 2.2, direction: [dx, 0.8, dz], life: 1.1 }),
  });
}

export function switchTool(): void {
  const { save } = session;
  const mine: Tool[] = ['axe', ...(save.saw ? ['saw' as const] : []), ...(save.gear.rifle ? ['rifle' as const] : []), ...(save.rod ? ['rod' as const] : [])];
  if (mine.length < 2) {
    showToast('Бензопилу, ружьё и удочку можно купить в лавке');
    return;
  }
  save.tool = mine[(mine.indexOf(save.tool) + 1) % mine.length]!;
  hands.switching = 1;
  hands.swing = -1;
  if (save.tool === 'saw') sounds.engineStart();
  if (save.tool === 'rifle' || save.tool === 'rod') sounds.rustle();
  commit();
}

/** Точит топор камнем или заправляет пилу из канистры прямо в лесу. */
export function fixTool(): void {
  const { save } = session;
  if (isRodInHands()) {
    switchBait();
    return;
  }
  if (isRifleInHands()) {
    reload();
    return;
  }
  const saw = isSawInHands() ? currentSaw() : null;
  if (saw) {
    if (save.fuel > saw.tank * 0.9) return;
    if (save.canisterFull) {
      save.canisterFull = false;
      save.fuel = saw.tank;
      sounds.pour();
      startGesture('pour');
      showToast('Залил бак из канистры');
    } else {
      warn('refill', save.gear.canister
        ? 'Канистра пуста, заправься на колонке'
        : 'Нужна канистра или колонка во дворе');
    }
  } else if (save.gear.stone) {
    if (save.sharpness > 97) return;
    save.sharpness = 100;
    startGesture('sharpen');
    sounds.grind();
    showToast('Топор острый');
  } else {
    warn('stone', 'Точило стоит во дворе. Камень продаётся в лавке');
  }
  commit();
}

/** Дрожание подрубленных деревьев после удара. */
export function updateCuttingTrees(dt: number): void {
  for (const c of world().cutting) c.shake = Math.max(0, c.shake - dt);
}

/** Меняет вид инструмента в руках после покупки. */
export function refreshHands(): void {
  hands.swing = -1;
  hands.switching = 1;
  touchList('cutting');
}
