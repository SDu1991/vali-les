import type { Diet } from './fish.ts';
import type { SupplyId } from './survival.ts';

/** Удочки и наживка. */

export interface Rod {
  name: string;
  price: number;
  description: string;
  /** Насколько крепкая леска, кг уверенного вываживания. */
  strength: number;
  /** Скорость подмотки, м/с. */
  reel: number;
  /** Дальность заброса, м. */
  reach: number;
  /** Сколько секунд на подсечку. */
  grace: number;
}

export const RODS: Rod[] = [
  { name: 'Ивовая удочка', price: 45, strength: 5, reel: 1.5, reach: 13, grace: 1.1, description: 'Палка, нитка и надежда. Для плотвы и карася хватит.' },
  { name: 'Спиннинг', price: 360, strength: 14, reel: 2.1, reach: 22, grace: 1.3, description: 'Крепкая леска и катушка. Щуке уже не до смеха.' },
  { name: 'Царь-удочка', price: 1650, strength: 40, reel: 2.7, reach: 30, grace: 1.6, description: 'На такую брали тайменя и соседский сарай.' },
];

export type BaitId = 'bread' | 'earthworm' | 'lure' | 'cave';

export interface Bait {
  id: BaitId;
  name: string;
  /** Что тратится из рюкзака. Блесна не тратится. */
  supply?: SupplyId;
  /** Во сколько раз охотнее клюёт каждая рыба. */
  likes: Record<Diet, number>;
  /** Во сколько раз чаще попадается редкая рыба. */
  luck: number;
  /** Насколько быстрее поклёвка. */
  pace: number;
}

export const BAITS: Bait[] = [
  { id: 'bread', name: 'Хлеб', supply: 'bread', likes: { calm: 1, hunter: 0.05 }, luck: 0.8, pace: 0.9 },
  { id: 'earthworm', name: 'Черви', supply: 'earthworm', likes: { calm: 1.2, hunter: 0.5 }, luck: 1, pace: 1.2 },
  { id: 'lure', name: 'Блесна', likes: { calm: 0.03, hunter: 1.6 }, luck: 1.1, pace: 1 },
  { id: 'cave', name: 'Пещерный червь', likes: { calm: 1.2, hunter: 1.2 }, luck: 3.2, pace: 1.4 },
];
