import { BAGS } from '../../data/gear.ts';
import { SPECIES } from '../../data/species.ts';
import { ZONES } from '../../data/zones.ts';
import {
  useFrameStore, useGameStore, type HudState, type TargetInfo,
} from '../../store/gameStore.ts';
import { cargoWeight } from '../../store/save.ts';
import { world } from '../../store/worldStore.ts';
import { findAction, type Action } from './actions.ts';
import { currentGoal, type Goal } from './goals.ts';
import { quad } from './quad.ts';
import { currentSaw, isSawInHands, session } from './session.ts';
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
  const { target } = hands;
  if (!target) return 0;
  if (target.kind === 'mark') return target.mark.progress;
  return world().cutting.find((c) => c.tree === target.tree)?.cut.progress ?? 0;
}

export function publishHud(): void {
  guide.action = findAction();
  guide.goal = currentGoal();
  const state = useGameStore.getState();
  const hud = readHud();
  const target = readTarget();
  // Новый объект отдаём, только если что-то изменилось: иначе React рисовал бы впустую.
  useGameStore.setState({
    hud: isSame(state.hud, hud) ? state.hud : hud,
    target: isSame(state.target, target) ? state.target : target,
    goal: guide.goal.text,
    action: guide.action?.label ?? null,
  });
}

function readHud(): HudState {
  const { save } = session;
  const saw = isSawInHands() ? currentSaw() : null;
  const canister = save.gear.canister ? (save.canisterFull ? ' +1' : ' +0') : '';
  return {
    money: save.money,
    isSaw: saw !== null,
    toolLevel: saw ? save.fuel / saw.tank : save.sharpness / 100,
    toolLabel: saw ? `${Math.ceil(save.fuel)} с${canister}` : `${Math.ceil(save.sharpness)}%`,
    weight: cargoWeight(save.inventory),
    capacity: BAGS[save.bag]!.capacity,
    zone: ZONES[currentZone.index]!.name,
    riding: quad.riding,
    hasSaw: save.saw > 0,
    canFix: saw
      ? save.canisterFull && save.fuel < saw.tank * 0.7
      : Boolean(save.gear.stone) && save.sharpness < 70,
  };
}

function readTarget(): TargetInfo | null {
  const { target } = hands;
  if (!target) return null;
  const { name, hardness, logPrice } = SPECIES[target.species]!;
  return target.kind === 'mark'
    ? { title: `${name}: распил`, hardness: null, price: null }
    : { title: name, hardness, price: logPrice * target.tree.scale ** 2 };
}

function isSame(a: object | null, b: object | null): boolean {
  if (!a || !b) return a === b;
  return Object.entries(a).every(([key, value]) => value === b[key as keyof typeof b]);
}
