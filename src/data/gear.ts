import { RIFLE } from './rifle.ts';

/** Рюкзаки, снаряжение и техника. */

export interface Bag {
  name: string;
  /** Сколько килограммов можно унести. */
  capacity: number;
  price: number;
}

export const BAGS: Bag[] = [
  { name: 'Верёвка', capacity: 42, price: 0 },
  { name: 'Плечевые ремни', capacity: 75, price: 70 },
  { name: 'Большой короб', capacity: 125, price: 290 },
  { name: 'Рама носильщика', capacity: 210, price: 1200 },
  { name: 'Экзоспина', capacity: 340, price: 3900 },
];

export type GearId =
  | 'boots1' | 'boots2' | 'stone' | 'lamp' | 'canister' | 'quad' | 'bigTrailer' | 'flask' | 'wheelbarrow' | 'rifle' | 'sleepingBag' | 'mask';

export interface Gear {
  id: GearId;
  name: string;
  price: number;
  description: string;
  /** Что нужно купить раньше. */
  requires?: { item: GearId | 'saw'; hint: string };
}

export const GEAR: Gear[] = [
  { id: 'boots1', name: 'Крепкие сапоги', price: 160, description: 'Ходишь и бегаешь на 15% быстрее.' },
  { id: 'stone', name: 'Точильный камень', price: 120, description: 'Точи топор прямо в лесу.' },
  { id: 'flask', name: 'Большая фляга', price: 85, description: 'Шесть глотков вместо трёх.' },
  { id: 'rifle', name: 'Охотничье ружьё', price: RIFLE.price, description: 'Двустволка: бьёт на 90 метров. В комплекте 8 патронов. Прицел: правая кнопка мыши.' },
  { id: 'sleepingBag', name: 'Спальник', price: 75, description: 'Спи прямо в лесу: у костра, на вышке или под любой крышей.' },
  { id: 'mask', name: 'Маска с трубкой', price: 130, description: 'Под водой видно вдвое дальше, а воздуха хватает на минуту с лишним.' },
  { id: 'lamp', name: 'Налобный фонарь', price: 60, description: 'Светит сам, как только стемнеет.' },
  {
    id: 'canister', name: 'Канистра', price: 480,
    description: 'Один запасной бак для пилы. Пополняется на колонке.',
    requires: { item: 'saw', hint: 'Сначала купи пилу' },
  },
  {
    id: 'boots2', name: 'Болотоходы', price: 950,
    description: 'Ещё на 15% быстрее, вода не тормозит.',
    requires: { item: 'boots1', hint: 'Сначала крепкие сапоги' },
  },
];

export const VEHICLES: Gear[] = [
  {
    id: 'wheelbarrow', name: 'Ручная тачка', price: 25,
    description: 'Катишь руками, зато увезёшь 120 кг: втрое больше, чем на верёвке. Брёвна рядом грузятся сами.',
  },
  {
    id: 'quad', name: 'Квадроцикл с прицепом', price: 2600,
    description: 'Быстрая езда и 600 кг в прицепе. Брёвна рядом с прицепом грузятся сами.',
  },
  {
    id: 'bigTrailer', name: 'Большой прицеп', price: 6800,
    description: 'Прицеп берёт 1500 кг.',
    requires: { item: 'quad', hint: 'Сначала квадроцикл' },
  },
];

/** Сколько килограммов влезает в ручную тачку. */
export const WHEELBARROW_CAPACITY = 120;

export const TRAILER_CAPACITY = { small: 600, big: 1500 };
