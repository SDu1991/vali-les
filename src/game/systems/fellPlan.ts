import { SP } from '../../data/species.ts';
import { world, type CuttingTree } from '../../store/worldStore.ts';
import { structures } from '../world/structures.ts';
import { forEachTreeNear, isStanding, type Tree } from '../world/forest.ts';
import { currentSeason } from './calendar.ts';
import { player } from './player.ts';
import { quad } from './quad.ts';
import { session } from './session.ts';
import { cart, hasCart } from './wheelbarrow.ts';

/** Куда упадёт дерево и что окажется под ним. По этому же расчёту рисуется дорожка на земле. */

/** Доля пропила, при которой подпил готов и направление больше не меняется. */
export const NOTCH_READY = 0.3;
/** Сколько ещё нужно подрубить сзади, чтобы дерево упало точно в сторону подпила. */
export const BACK_CUT = 0.2;

export const cuttingOf = (tree: Tree): CuttingTree | undefined => world().cutting.find((c) => c.tree === tree);

/** Направление падения: в сторону подпила. */
export function fallDirection({ notchX, notchZ }: CuttingTree): { x: number; z: number } {
  const length = Math.hypot(notchX, notchZ) || 1;
  return { x: notchX / length, z: notchZ / length };
}

/** Где точка относительно падающего ствола: along вдоль, aside вбок. */
function place(tree: Tree, dx: number, dz: number, x: number, z: number): { along: number; aside: number } {
  const px = x - tree.x;
  const pz = z - tree.z;
  return { along: px * dx + pz * dz, aside: Math.abs(px * dz - pz * dx) };
}

export interface Hit {
  tree: Tree;
  along: number;
}

/** Кого заденет падающий ствол: falls упадут следом, остальные только тряхнут кроной. */
export function treesInPath(tree: Tree, dx: number, dz: number): { falls: Hit[]; shaken: Tree[] } {
  const falls: Hit[] = [];
  const shaken: Tree[] = [];
  const ratio = currentSeason().dominoRatio;
  const middle = tree.height * 0.45;
  forEachTreeNear(tree.x + dx * middle, tree.z + dz * middle, tree.height * 0.6, (other) => {
    if (!isStanding(other) || other === tree || other.species === SP.grandpa) return;
    const { along, aside } = place(tree, dx, dz, other.x, other.z);
    if (along < 1 || along > tree.height * 0.85 || aside > tree.radius + other.radius + 0.55) return;
    if (cuttingOf(other)?.notched || tree.radius > other.radius * ratio) falls.push({ tree: other, along });
    else shaken.push(other);
  });
  falls.sort((a, b) => a.along - b.along);
  return { falls: falls.slice(0, 4), shaken };
}

/** Ляжет ли ствол на стоящую тачку или прицеп. */
export function catcherInPath(tree: Tree, dx: number, dz: number): 'cart' | 'trailer' | null {
  const caught = (x: number, z: number, width: number): boolean => {
    const { along, aside } = place(tree, dx, dz, x, z);
    return along > tree.height * 0.14 && along < tree.height * 0.72 && aside < width + tree.radius;
  };
  if (session.save.gear.quad && !quad.riding && caught(quad.trailer.x, quad.trailer.z, 1)) return 'trailer';
  if (hasCart() && !cart.held && caught(cart.x, cart.z, 0.75)) return 'cart';
  return null;
}

export const isPlayerInPath = (tree: Tree, dx: number, dz: number): boolean => {
  const { along, aside } = place(tree, dx, dz, player.x, player.z);
  return along > 0 && along < tree.height * 0.8 && aside < tree.radius + 0.8;
};

function structureInPath(tree: Tree, dx: number, dz: number): string | null {
  for (const structure of structures) {
    if (Math.hypot(structure.x - tree.x, structure.z - tree.z) > tree.height + structure.radius) continue;
    for (const part of structure.parts) {
      if (part.state !== 'whole') continue;
      const { along, aside } = place(tree, dx, dz, part.home.x, part.home.z);
      if (along > 0 && along < tree.height * 0.9 && aside < tree.radius + 0.9) return structure.name;
    }
  }
  return null;
}

export interface FellPlan {
  tree: Tree;
  x: number;
  z: number;
  ready: boolean;
  /** good: точно в тачку или домино; bad: на игрока или постройку; plain: просто на землю. */
  mood: 'good' | 'bad' | 'plain';
  text: string;
}

/** Прогноз для дерева под прицелом или последнего подрубленного рядом. */
export const guideline: { plan: FellPlan | null; version: number } = { plan: null, version: 0 };

let since = 0;

export function updateFellPlan(dt: number, aimed: Tree | null): void {
  since += dt;
  if (since < 0.08) return;
  since = 0;
  const cutting = (aimed && cuttingOf(aimed)) ?? nearestCut();
  const plan = cutting ? makePlan(cutting) : null;
  const old = guideline.plan;
  const same = plan && old
    ? plan.tree === old.tree && plan.mood === old.mood && plan.ready === old.ready && plan.text === old.text &&
      Math.hypot(plan.x - old.x, plan.z - old.z) < 0.01
    : plan === old;
  if (same) return;
  guideline.plan = plan;
  guideline.version++;
}

function nearestCut(): CuttingTree | undefined {
  let best: CuttingTree | undefined;
  let nearest = 7;
  for (const cutting of world().cutting) {
    const distance = Math.hypot(cutting.tree.x - player.x, cutting.tree.z - player.z);
    if (distance < nearest) {
      nearest = distance;
      best = cutting;
    }
  }
  return best;
}

function makePlan(cutting: CuttingTree): FellPlan {
  const { tree, notched, back } = cutting;
  const { x, z } = fallDirection(cutting);
  const describe = (): Pick<FellPlan, 'mood' | 'text'> => {
    if (!notched) return { mood: 'plain', text: 'подпил: упадёт в эту сторону' };
    if (isPlayerInPath(tree, x, z)) return { mood: 'bad', text: 'упадёт на тебя, обойди!' };
    const catcher = catcherInPath(tree, x, z);
    if (catcher) return { mood: 'good', text: catcher === 'cart' ? 'точно в тачку' : 'точно в прицеп' };
    const building = structureInPath(tree, x, z);
    if (building) return { mood: 'bad', text: `заденет: ${building.toLowerCase()}` };
    const { falls } = treesInPath(tree, x, z);
    if (falls.length) return { mood: 'good', text: `домино: свалит ещё ${falls.length}` };
    return { mood: 'plain', text: back < BACK_CUT ? 'подпил готов, дорубай сзади' : 'упадёт точно по подпилу' };
  };
  return { tree, x, z, ready: notched, ...describe() };
}
