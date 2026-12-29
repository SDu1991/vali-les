/** Топоры и бензопилы. */

export interface Axe {
  name: string;
  price: number;
  /** На сколько метров лезвие входит в ствол твёрдостью 1 за удар. */
  power: number;
  /** Длительность одного замаха, с. */
  swingTime: number;
  /** Класс инструмента: сравнивается с Species.minTier. */
  tier: number;
  /** Сколько процентов остроты уходит за удар. */
  wear: number;
  description: string;
}

export interface Saw {
  name: string;
  price: number;
  /** Скорость реза, метров в секунду для твёрдости 1. */
  power: number;
  tier: number;
  /** Объём бака в секундах работы. */
  tank: number;
  /** Цена полного бака, €. */
  refillPrice: number;
  color: number;
  bladeLength: number;
  description: string;
}

export const AXES: Axe[] = [
  {
    name: 'Старый топор', price: 0, power: 0.026, swingTime: 0.6, tier: 0, wear: 1,
    description: 'Достался от деда. Рукоять помнит всё.',
  },
  {
    name: 'Стальной топор', price: 90, power: 0.042, swingTime: 0.55, tier: 1, wear: 0.8,
    description: 'Свежая сталь. Берёт ясень и лиственницу.',
  },
  {
    name: 'Топор лесоруба', price: 420, power: 0.066, swingTime: 0.52, tier: 2, wear: 0.65,
    description: 'Длинная рукоять, тяжёлый обух. Пора в дубраву.',
  },
  {
    name: 'Двулезвийный топор', price: 1500, power: 0.105, swingTime: 0.48, tier: 3, wear: 0.5,
    description: 'Два лезвия, вдвое меньше забот. Берёт морёный дуб.',
  },
];

/** Уровень пилы в сохранении считается с 1 (0 значит «пилы нет»), поэтому SAWS[уровень - 1]. */
export const SAWS: Saw[] = [
  {
    name: 'Бензопила «Соседка»', price: 950, power: 0.2, tier: 3, tank: 45, refillPrice: 9,
    color: 0xf08a7a, bladeLength: 0.62,
    description: 'Заводится с третьего раза, зато слышит вся деревня.',
  },
  {
    name: 'Бензопила «Вжик-50»', price: 4400, power: 0.43, tier: 5, tank: 75, refillPrice: 26,
    color: 0xffb873, bladeLength: 0.8,
    description: 'Лёгкая и злая. Режет секвойи.',
  },
  {
    name: 'Бензопила «Зверь-120»', price: 15000, power: 0.95, tier: 6, tank: 120, refillPrice: 60,
    color: 0x727d8a, bladeLength: 1.08,
    description: 'Единственная, которую уважает Дед-Дуб.',
  },
];
