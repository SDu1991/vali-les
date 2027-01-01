import { BAGS } from '../../data/gear.ts';
import { RIFLE } from '../../data/rifle.ts';
import { SPECIES } from '../../data/species.ts';
import { ZONES } from '../../data/zones.ts';
import {
  useFrameStore, useGameStore, type HudState, type TargetInfo, type Vitals,
} from '../../store/gameStore.ts';
import { cargoWeight } from '../../store/save.ts';
import { world } from '../../store/worldStore.ts';
import { damageShare } from '../world/structures.ts';
import { findAction, type Action } from './actions.ts';
import type { Tree } from '../world/forest.ts';
import { currentSeason } from './calendar.ts';
import { guideline } from './fellPlan.ts';
import { questLine } from './neighbours.ts';
import { priceFactor } from './woods.ts';
import { currentGoal, type Goal } from './goals.ts';
import { cave } from './caves.ts';
import { player } from './player.ts';
import { baitLeft, currentBait, fishing, isRodInHands } from './fishing.ts';
import { breathSeconds, swim } from './swimming.ts';
import { quad } from './quad.ts';
import { currentSaw, isRifleInHands, isSawInHands, session } from './session.ts';
import { cart } from './wheelbarrow.ts';
import { hands } from './toolUse.ts';
import { currentZone } from './zones.ts';

/** Передаёт значения из движка на экран. Обновляем 12 раз в секунду: глазу этого хватает. */
const UPDATE_EVERY = 1 / 12;
let sinceUpdate = 0;

export const guide: { action: Action | null; goal: Goal } = { action: null, goal: { text: '' } };

export function updateHud(dt: number): void {
  useFrameStore.setState({ cutProgress: targetProgress() });
  sinceUpdate += dt;
  if (sinceUpdate >= UPDATE_EVERY) {
    sinceUpdate = 0;
    publishHud();
  }
}

function targetProgress(): number {
  if (swim.under > 0.5) return swim.breath;
  if (fishing.stage === 'charge') return fishing.power;
  if (fishing.stage === 'fight') return fishing.tension;
  const { target } = hands;
  if (!target) return 0;
  if (target.kind === 'mark') return target.mark.progress;
  if (target.kind === 'part') return damageShare(target.part);
  if (target.kind === 'animal') return 1 - target.animal.health / target.animal.kind.health!;
  return world().cutting.find((c) => c.tree === target.tree)?.cut.progress ?? 0;
}

export function publishHud(): void {
  guide.action = findAction();
  guide.goal = currentGoal();
  const state = useGameStore.getState();
  const hud = readHud();
  const target = readTarget();
  const vitals = readVitals();
  // Новый объект отдаём, только если что-то изменилось: иначе React рисовал бы впустую.
  useGameStore.setState({
    hud: isSame(state.hud, hud) ? state.hud : hud,
    target: isSame(state.target, target) ? state.target : target,
    vitals: isSame(state.vitals, vitals) ? state.vitals : vitals,
    goal: guide.goal.text,
    action: guide.action?.label ?? null,
  });
}

function readHud(): HudState {
  const { save } = session;
  const saw = isSawInHands() ? currentSaw() : null;
  const isRifle = isRifleInHands();
  const isRod = isRodInHands();
  const bait = currentBait();
  const left = baitLeft(bait);
  const canister = save.gear.canister ? (save.canisterFull ? ' +1' : ' +0') : '';
  return {
    money: save.money,
    tool: isRod ? 'rod' : isRifle ? 'rifle' : saw ? 'saw' : 'axe',
    toolName: isRod ? 'Наживка' : isRifle ? 'Патроны' : saw ? 'Бензин' : 'Острота',
    toolLevel: isRod ? (left === null ? 1 : Math.min(1, left / 10)) : isRifle ? save.chambers / RIFLE.barrels : saw ? save.fuel / saw.tank : save.sharpness / 100,
    toolLabel: isRod ? `${bait.name}${left === null ? '' : `: ${left}`}` : isRifle ? `${save.chambers} + ${save.supplies.cartridges ?? 0}` : saw ? `${Math.ceil(save.fuel)} с${canister}` : `${Math.ceil(save.sharpness)}%`,
    weight: cargoWeight(save.inventory),
    capacity: BAGS[save.bag]!.capacity,
    zone: cave.inside ? 'Пещеры' : ZONES[currentZone.index]!.name,
    riding: quad.riding,
    cartWeight: cart.held ? cargoWeight(save.barrow) : null,
    swimming: swim.active,
    canSwitch: save.saw > 0 || save.rod > 0 || Boolean(save.gear.rifle),
    season: currentSeason().name,
    quest: questLine(),
    canFix: isRod
      ? true
      : isRifle
      ? save.chambers < RIFLE.barrels && Boolean(save.supplies.cartridges)
      : saw
      ? save.canisterFull && save.fuel < saw.tank * 0.7
      : Boolean(save.gear.stone) && save.sharpness < 70,
  };
}

function readVitals(): Vitals | null {
  const { survival, vitals, bleeding, poison } = session.save;
  if (!survival) return null;
  return {
    health: Math.ceil(vitals.health), food: Math.ceil(vitals.food), water: Math.ceil(vitals.water),
    // Силы меняются часто, поэтому показываем их шагами по 4.
    stamina: Math.ceil(vitals.stamina / 4) * 4, warmth: Math.ceil(vitals.warmth),
    sleep: Math.ceil(vitals.sleep),
    bleeding: bleeding > 0, poisoned: poison > 0,
  };
}

function readTarget(): TargetInfo | null {
  const water = waterInfo();
  if (water) return water;
  const { target } = hands;
  if (!target) return null;
  if (target.kind === 'animal') {
    const { name, temper, legend } = target.animal.kind;
    if (legend) return { title: name, hint: `${Math.ceil(target.animal.health)} из ${target.animal.kind.health}`, ...NO_FALL, mood: 'bad' };
    if (isRifleInHands()) {
      const distance = Math.hypot(target.animal.x - player.x, target.animal.z - player.z);
      return { title: name, hint: `${Math.round(distance)} м`, ...NO_FALL };
    }
    return { title: name, hint: temper ? 'бей и отступай от броска' : 'добыча', ...NO_FALL };
  }
  if (target.kind === 'part') {
    return { title: target.part.name, hint: 'можно сломать', ...NO_FALL };
  }
  const { name, hardness, logPrice } = SPECIES[target.species]!;
  return target.kind === 'mark'
    ? { title: `${name}: распил`, hint: 'режь по оранжевой метке', ...NO_FALL }
    : {
        title: name, hint: null, hardness: hardness * currentSeason().hardness,
        price: logPrice * target.tree.scale ** 2 * priceFactor(), ...fallInfo(target.tree),
      };
}

/** Под водой показываем воздух, с удочкой всё, что происходит с рыбой. Кольцо прицела показывает то же самое. */
function waterInfo(): TargetInfo | null {
  if (swim.under > 0.5) {
    const low = swim.breath < 0.28;
    return { title: `Воздух: ${Math.ceil(swim.breath * breathSeconds())} с`, hint: null, hardness: null, price: null, fall: low ? 'Всплывай!' : null, mood: low ? 'bad' : 'plain' };
  }
  const info = (title: string, hint: string | null, fall: string | null = null, mood: TargetInfo['mood'] = 'plain'): TargetInfo =>
    ({ title, hint, fall, mood, hardness: null, price: null });
  switch (fishing.stage) {
    case 'charge': return info('Заброс', 'отпусти, чтобы бросить');
    case 'wait': return fishing.nibbling ? info('Пробует…', 'рано, жди рывка') : info('Ждём поклёвку', 'ещё раз, чтобы смотать');
    case 'bite': return info('Клюёт!', null, 'Подсекай!', 'good');
    case 'fight': {
      const title = `На крючке: ${Math.round(fishing.distance)} м`;
      if (fishing.tension > 0.8) return info(title, null, 'Отпусти, леска лопнет!', 'bad');
      return fishing.rushing ? info(title, null, 'Рвётся! Не тяни', 'bad') : info(title, null, 'Держи кнопку, тяни!', 'good');
    }
    default: return null;
  }
}

const NO_FALL = { hardness: null, price: null, fall: null, mood: 'plain' } as const;

function fallInfo(tree: Tree): Pick<TargetInfo, 'fall' | 'mood'> {
  const { plan } = guideline;
  return plan?.tree === tree ? { fall: plan.text, mood: plan.mood } : { fall: null, mood: 'plain' };
}

function isSame(a: object | null, b: object | null): boolean {
  if (!a || !b) return a === b;
  return Object.entries(a).every(([key, value]) => value === b[key as keyof typeof b]);
}
