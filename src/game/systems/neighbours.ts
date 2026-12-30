import { GRUMBLES, NEIGHBOURS, type Neighbour, type NeighbourId, type Quest, type Task } from '../../data/neighbours.ts';
import { SPECIES } from '../../data/species.ts';
import { euro } from '../../format.ts';
import { showBanner, showToast, useGameStore } from '../../store/gameStore.ts';
import { type Cargo, type Friendship, type SaveData } from '../../store/save.ts';
import { sounds } from '../core/audio.ts';
import { clock, later } from '../core/clock.ts';
import { player } from './player.ts';
import { quad } from './quad.ts';
import { commit, session } from './session.ts';
import { cart, hasCart } from './wheelbarrow.ts';
import { say } from './voice.ts';

/** Соседи: их просьбы, истории и то, что из них выходит. */

export const findNeighbour = (id: NeighbourId): Neighbour => NEIGHBOURS.find((n) => n.id === id)!;

const NEW_FRIEND: Friendship = { quest: 0, taken: false, progress: 0 };
export const friendship = (save: SaveData, id: NeighbourId): Friendship => save.neighbours[id] ?? NEW_FRIEND;

/** Просьба, до которой дошло дело, или undefined, если просьбы кончились. */
export const currentQuest = (save: SaveData, { id, quests }: Neighbour): Quest | undefined => quests[friendship(save, id).quest];

/** Сколько брёвен ковчега уже встало на место: по этому растёт стройка. */
export const arkStage = (save: SaveData): number => friendship(save, 'savely').quest;

const speciesName = (index: number): string => SPECIES[index]!.name.toLowerCase();

export function describeTask(task: Task): string {
  switch (task.kind) {
    case 'logs': return speciesName(task.species);
    case 'clean': return 'свалить по подпилу';
    case 'bullseye': return 'уронить в тачку';
    case 'domino': return 'домино за один раз';
    case 'plant': return 'посадить';
    case 'grow': return 'вырастить';
    case 'raft': return 'сплавить брёвен';
  }
}

/** Засчитывает дело во всех взятых просьбах. Для домино важна самая длинная цепочка, а не сумма. */
export function noteDeed(kind: Task['kind'], amount: number): void {
  const { save } = session;
  for (const neighbour of NEIGHBOURS) {
    const friend = save.neighbours[neighbour.id];
    const quest = currentQuest(save, neighbour);
    if (!friend?.taken || quest?.task.kind !== kind || friend.progress >= quest.task.count) continue;
    const total = kind === 'domino' ? Math.max(friend.progress, amount) : friend.progress + amount;
    friend.progress = Math.min(quest.task.count, total);
    if (friend.progress >= quest.task.count) showToast(`${neighbour.name} ждёт тебя: «${quest.title}» готово`, 'good');
  }
}

/** Все кузова, из которых можно отдать брёвна: руки и техника рядом. */
function cargosNearby(): Cargo[] {
  const { save } = session;
  const near = (x: number, z: number): boolean => Math.hypot(player.x - x, player.z - z) < 16;
  return [
    save.inventory,
    ...(hasCart() && near(cart.x, cart.z) ? [save.barrow] : []),
    ...(save.gear.quad && near(quad.trailer.x, quad.trailer.z) ? [save.trailer] : []),
  ];
}

export const logsNearby = (species: number): number =>
  cargosNearby().reduce((sum, cargo) => sum + (cargo[species]?.count ?? 0), 0);

export function takeQuest(id: NeighbourId): void {
  session.save.neighbours[id] = { ...friendship(session.save, id), taken: true, progress: 0 };
  const { saplings = 0 } = currentQuest(session.save, findNeighbour(id))!;
  // Лесник даёт саженцы вперёд: сажать-то надо чем-то.
  if (id === 'arkhip' && saplings) giveSaplings(saplings);
  sounds.log();
  commit();
}

const giveSaplings = (count: number): void => {
  const { supplies } = session.save;
  supplies.sapling = (supplies.sapling ?? 0) + count;
};

/** Отдаёт нужные брёвна соседу, сколько есть и сколько надо. */
export function giveLogs(id: NeighbourId): void {
  const friend = session.save.neighbours[id];
  const quest = currentQuest(session.save, findNeighbour(id));
  if (!friend || quest?.task.kind !== 'logs') return;
  const { species, count } = quest.task;
  for (const cargo of cargosNearby()) {
    const stack = cargo[species];
    if (!stack) continue;
    const given = Math.min(stack.count, count - friend.progress);
    friend.progress += given;
    stack.weight -= (stack.weight / stack.count) * given;
    stack.price -= (stack.price / stack.count) * given;
    stack.count -= given;
    if (!stack.count) delete cargo[species];
  }
  sounds.log();
  commit();
}

export const isQuestDone = (save: SaveData, neighbour: Neighbour): boolean => {
  const quest = currentQuest(save, neighbour);
  const { taken, progress } = friendship(save, neighbour.id);
  return Boolean(quest && taken && progress >= quest.task.count);
};

/** Награда. Возвращает слова благодарности. */
export function finishQuest(id: NeighbourId): string {
  const { save } = session;
  const neighbour = findNeighbour(id);
  const quest = currentQuest(save, neighbour)!;
  save.money += quest.money;
  save.stats.earned += quest.money;
  if (id !== 'arkhip' && quest.saplings) giveSaplings(quest.saplings);
  save.neighbours[id] = { quest: friendship(save, id).quest + 1, taken: false, progress: 0 };
  sounds.buy();
  if (id === 'savely' && !currentQuest(save, neighbour)) showBanner('Это же КОВЧЕГ!');
  showToast(`${neighbour.name}: +${euro(quest.money)}`, 'good');
  commit();
  return quest.thanks;
}

/** Строка в углу экрана: самая близкая к завершению взятая просьба. */
export function questLine(): string {
  const { save } = session;
  let best = '';
  let share = -1;
  for (const neighbour of NEIGHBOURS) {
    const quest = currentQuest(save, neighbour);
    const { taken, progress } = friendship(save, neighbour.id);
    if (!quest || !taken || progress / quest.task.count <= share) continue;
    share = progress / quest.task.count;
    best = share >= 1
      ? `${neighbour.name}: готово, загляни за наградой`
      : `${neighbour.name}: ${describeTask(quest.task)}, ${progress} из ${quest.task.count}`;
  }
  return best;
}

export function nearestNeighbour(): { neighbour: Neighbour; distance: number } | null {
  for (const neighbour of NEIGHBOURS) {
    const distance = Math.hypot(player.x - neighbour.x, player.z - neighbour.z);
    if (distance < 3) return { neighbour, distance };
  }
  return null;
}

export function talkTo(id: NeighbourId, open: () => void): void {
  useGameStore.setState({ talk: id });
  open();
}

let lastGrumble = -40;

/** Лесник слышит каждое упавшее дерево. */
export function grumble(): void {
  if (clock.time - lastGrumble < 75 || session.save.stats.trees < 3 || Math.random() > 0.4) return;
  // Когда просьбы лесника выполнены, он больше не ворчит.
  if (!currentQuest(session.save, findNeighbour('arkhip'))) return;
  lastGrumble = clock.time;
  const index = Math.floor(Math.random() * GRUMBLES.length);
  const { x, z } = findNeighbour('arkhip');
  // Голос слышно с его стороны, но не так тихо, как по-настоящему.
  const far = Math.max(1, Math.hypot(x - player.x, z - player.z) / 14);
  const place = { x: player.x + (x - player.x) / far, y: player.y + 3, z: player.z + (z - player.z) / far };
  later(2.2, () => {
    if (!say(`arkhip-grumble-${index}`, { place, echo: 0.9 })) showToast(`Лесник Архип издалека: «${GRUMBLES[index]}»`);
  });
}

