/** Породы деревьев. Меняй числа здесь, чтобы настроить баланс рубки. */

/** Форма кроны: по ней строится 3D-модель (см. game/world/treeModels.ts). */
export type CrownShape =
  | 'broad'
  | 'pine'
  | 'conifer'
  | 'larch'
  | 'dead'
  | 'sequoia'
  | 'grandpa';

export interface Species {
  id: string;
  name: string;
  /** Твёрдость: чем больше, тем дольше рубить. */
  hardness: number;
  /** Радиус ствола у земли, м. */
  radius: number;
  /** Высота дерева, м. */
  height: number;
  /** На сколько брёвен распиливается ствол. */
  logCount: number;
  /** Вес одного бревна, кг. */
  logWeight: number;
  /** Цена одного бревна, €. */
  logPrice: number;
  /** Минимальный класс инструмента. Слабее него дерево почти не поддаётся. */
  minTier: number;
  barkColor: number;
  woodColor: number;
  leafColors: number[];
  shape: CrownShape;
  /** Ширина кроны, м. */
  crownWidth: number;
  /** Чёрные отметины на коре, как у берёзы. */
  birchBark?: boolean;
  /** Снег на ветках. */
  snowy?: boolean;
  description: string;
}

export const SPECIES: Species[] = [
  {
    id: 'aspen', name: 'Осина', hardness: 0.85, radius: 0.19, height: 9,
    logCount: 3, logWeight: 8, logPrice: 4, minTier: 0,
    barkColor: 0x9aa38a, woodColor: 0xf0dcae, leafColors: [0xd9b93a, 0xc9c84a],
    shape: 'broad', crownWidth: 1.5,
    description: 'Мягкая и дешёвая. Самое то для разминки.',
  },
  {
    id: 'birch', name: 'Берёза', hardness: 1, radius: 0.21, height: 11,
    logCount: 3, logWeight: 10, logPrice: 7, minTier: 0,
    barkColor: 0xf1eee6, woodColor: 0xf3dfb4, leafColors: [0x9dbb3e, 0xc6c93c],
    shape: 'broad', crownWidth: 1.6, birchBark: true,
    description: 'Белая кора, ровные дрова. Берут всегда.',
  },
  {
    id: 'alder', name: 'Ольха', hardness: 1.05, radius: 0.22, height: 8.5,
    logCount: 3, logWeight: 9, logPrice: 9, minTier: 0,
    barkColor: 0x5d5146, woodColor: 0xe39a5c, leafColors: [0x55703a, 0x6b7f3f],
    shape: 'broad', crownWidth: 1.7,
    description: 'На срезе рыжеет. Растёт в топи по колено в воде.',
  },
  {
    id: 'pine', name: 'Сосна', hardness: 1.35, radius: 0.28, height: 15,
    logCount: 4, logWeight: 14, logPrice: 13, minTier: 0,
    barkColor: 0xb5703a, woodColor: 0xf0c77e, leafColors: [0x3f6b3a, 0x4d7a40],
    shape: 'pine', crownWidth: 2,
    description: 'Высокая, на четыре бревна. Иногда прячет янтарь.',
  },
  {
    id: 'spruce', name: 'Ель', hardness: 1.25, radius: 0.28, height: 14,
    logCount: 4, logWeight: 13, logPrice: 12, minTier: 0,
    barkColor: 0x6a4a38, woodColor: 0xf1d9a2, leafColors: [0x24503a, 0x2d5c40],
    shape: 'conifer', crownWidth: 2.3,
    description: 'Мягче сосны, но вся в лапах.',
  },
  {
    id: 'maple', name: 'Клён', hardness: 2, radius: 0.29, height: 10,
    logCount: 3, logWeight: 16, logPrice: 24, minTier: 0,
    barkColor: 0x7a6250, woodColor: 0xf2d3a0, leafColors: [0xd9481c, 0xf07a1e],
    shape: 'broad', crownWidth: 2.3,
    description: 'Плотный и нарядный. Мебельщики платят хорошо.',
  },
  {
    id: 'ash', name: 'Ясень', hardness: 2.5, radius: 0.3, height: 12.5,
    logCount: 4, logWeight: 17, logPrice: 32, minTier: 1,
    barkColor: 0x8b8171, woodColor: 0xf4e2be, leafColors: [0xc7a92c, 0xa9a03a],
    shape: 'broad', crownWidth: 2,
    description: 'Упругий: из него делают топорища. Старый топор вязнет.',
  },
  {
    id: 'larch', name: 'Лиственница', hardness: 3, radius: 0.34, height: 17,
    logCount: 4, logWeight: 20, logPrice: 46, minTier: 1,
    barkColor: 0x84503a, woodColor: 0xd98d53, leafColors: [0xe0a020, 0xeeb93a],
    shape: 'larch', crownWidth: 1.9,
    description: 'Смолистая и тяжёлая, в воде не гниёт.',
  },
  {
    id: 'oak', name: 'Дуб', hardness: 3.9, radius: 0.44, height: 12,
    logCount: 4, logWeight: 24, logPrice: 68, minTier: 2,
    barkColor: 0x58483a, woodColor: 0xc99a5f, leafColors: [0x6f7a2c, 0x94772a],
    shape: 'broad', crownWidth: 3.5,
    description: 'Твёрдый как характер. Нужен топор лесоруба или пила.',
  },
  {
    id: 'cedar', name: 'Кедр', hardness: 3.4, radius: 0.46, height: 18,
    logCount: 5, logWeight: 22, logPrice: 82, minTier: 2,
    barkColor: 0x71564a, woodColor: 0xe0a274, leafColors: [0x2f5f5c, 0x3a6f68],
    shape: 'conifer', crownWidth: 2.9, snowy: true,
    description: 'Душистый северный гигант в снегу.',
  },
  {
    id: 'bogOak', name: 'Морёный дуб', hardness: 7, radius: 0.38, height: 7.5,
    logCount: 3, logWeight: 30, logPrice: 190, minTier: 3,
    barkColor: 0x2b2522, woodColor: 0x4a3a30, leafColors: [0x2b2522],
    shape: 'dead', crownWidth: 2,
    description: 'Столетия в болоте. Чёрный, редкий, очень дорогой.',
  },
  {
    id: 'sequoia', name: 'Секвойя', hardness: 5.6, radius: 1.15, height: 32,
    logCount: 8, logWeight: 46, logPrice: 210, minTier: 4,
    barkColor: 0x9b4a2b, woodColor: 0xcf7748, leafColors: [0x3a6a3c, 0x4a7d44],
    shape: 'sequoia', crownWidth: 4,
    description: 'Великан. Падает долго, подминает всё вокруг.',
  },
  {
    id: 'grandpa', name: 'Дед-Дуб', hardness: 30, radius: 2.1, height: 25,
    logCount: 6, logWeight: 60, logPrice: 600, minTier: 6,
    barkColor: 0x5a4634, woodColor: 0xd9a55e, leafColors: [0xc98a1c, 0x8f7a24],
    shape: 'grandpa', crownWidth: 9,
    description: 'Ему тысяча лет, и он разговаривает.',
  },
];

/** Номера пород в массиве SPECIES, чтобы не писать в коде «магические» числа. */
export const SP = {
  aspen: 0, birch: 1, alder: 2, pine: 3, spruce: 4, maple: 5, ash: 6,
  larch: 7, oak: 8, cedar: 9, bogOak: 10, sequoia: 11, grandpa: 12,
} as const;
