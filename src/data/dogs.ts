/** Собаки-помощники. Характер задают числа, внешний вид в game/models/beastModels.ts. */

export type DogId = 'laika' | 'retriever' | 'shepherd' | 'mastiff';

export interface DogKind {
  id: DogId;
  name: string;
  price: number;
  description: string;
  /** Чем отличается от других, одной фразой. */
  talent: string;
  health: number;
  damage: number;
  speed: number;
  /** С какого расстояния чует хищника, м. */
  sense: number;
  /** С какой вероятностью зверь после укуса бросает тебя и берётся за собаку. */
  taunt: number;
  /** Доля урона, которую гасит шкура. */
  armor: number;
  /** Раз в сколько секунд приносит находку. */
  fetch?: number;
  /** Волки и лисы рядом с ней иногда просто убегают. */
  scares?: number;
  radius: number;
  /** Голос: чем крупнее, тем ниже. */
  voice: number;
}

export const DOGS: DogKind[] = [
  {
    id: 'laika', name: 'Лайка', price: 280, health: 95, damage: 11, speed: 10.5, sense: 46, taunt: 0.45, armor: 0, radius: 0.32, voice: 1.25,
    talent: 'Чует зверя за 46 метров и первой поднимает шум', description: 'Уши торчком, хвост калачом. Спит вполглаза, лает в оба.',
  },
  {
    id: 'retriever', name: 'Ретривер', price: 420, health: 125, damage: 9, speed: 9.5, sense: 26, taunt: 0.5, armor: 0.05, radius: 0.35, voice: 1.05, fetch: 150,
    talent: 'Приносит из леса ягоды, грибы, ветки и прочее', description: 'Дружит со всеми, кого не кусает. Мокрый даже в засуху.',
  },
  {
    id: 'shepherd', name: 'Овчарка', price: 690, health: 165, damage: 18, speed: 10, sense: 34, taunt: 0.85, armor: 0.1, radius: 0.38, voice: 0.95,
    talent: 'Бросается между тобой и зверем и держит его на себе', description: 'Считает тебя своим стадом. Стадо не возражает.',
  },
  {
    id: 'mastiff', name: 'Волкодав', price: 1350, health: 300, damage: 30, speed: 8.6, sense: 28, taunt: 0.75, armor: 0.25, radius: 0.5, voice: 0.72, scares: 0.3,
    talent: 'Силён, крепок, а волки при нём теряют смелость', description: 'Размером с тумбочку, характером с банковский сейф.',
  },
];

export const dogKind = (id: DogId): DogKind => DOGS.find((d) => d.id === id)!;
