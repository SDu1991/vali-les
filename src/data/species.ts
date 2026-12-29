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
    barkColor: 0xb9c2a6, woodColor: 0xfbeac6, leafColors: [0xf3d874, 0xe4dd80],
    shape: 'broad', crownWidth: 1.5,
    description: 'Мягкая и дешёвая. Самое то для разминки.',
  },
  {
    id: 'birch', name: 'Берёза', hardness: 1, radius: 0.21, height: 11,
    logCount: 3, logWeight: 10, logPrice: 7, minTier: 0,
    barkColor: 0xfbf7ef, woodColor: 0xfcebc8, leafColors: [0xb8da72, 0xd9e283],
    shape: 'broad', crownWidth: 1.6, birchBark: true,
    description: 'Белая кора, ровные дрова. Берут всегда.',
  },
  {
    id: 'alder', name: 'Ольха', hardness: 1.05, radius: 0.22, height: 8.5,
    logCount: 3, logWeight: 9, logPrice: 9, minTier: 0,
    barkColor: 0x94806f, woodColor: 0xf3bd8a, leafColors: [0x8cb873, 0xa4c684],
    shape: 'broad', crownWidth: 1.7,
    description: 'На срезе рыжеет. Растёт в топи по колено в воде.',
  },
  {
    id: 'pine', name: 'Сосна', hardness: 1.35, radius: 0.28, height: 15,
    logCount: 4, logWeight: 14, logPrice: 13, minTier: 0,
    barkColor: 0xcda58a, woodColor: 0xfadba0, leafColors: [0x72b283, 0x85c08f],
    shape: 'pine', crownWidth: 2,
    description: 'Высокая, на четыре бревна. Иногда прячет янтарь.',
  },
  {
    id: 'spruce', name: 'Ель', hardness: 1.25, radius: 0.28, height: 14,
    logCount: 4, logWeight: 13, logPrice: 12, minTier: 0,
    barkColor: 0x9f7b67, woodColor: 0xf9e6bd, leafColors: [0x5ba58c, 0x6db69a],
    shape: 'conifer', crownWidth: 2.3,
    description: 'Мягче сосны, но вся в лапах.',
  },
  {
    id: 'maple', name: 'Клён', hardness: 2, radius: 0.29, height: 10,
    logCount: 3, logWeight: 16, logPrice: 24, minTier: 0,
    barkColor: 0xb0927c, woodColor: 0xfbe1ba, leafColors: [0xff9f78, 0xffb98a],
    shape: 'broad', crownWidth: 2.3,
    description: 'Плотный и нарядный. Мебельщики платят хорошо.',
  },
  {
    id: 'ash', name: 'Ясень', hardness: 2.5, radius: 0.3, height: 12.5,
    logCount: 4, logWeight: 17, logPrice: 32, minTier: 1,
    barkColor: 0xbcb09b, woodColor: 0xfcefd4, leafColors: [0xead37a, 0xcfd084],
    shape: 'broad', crownWidth: 2,
    description: 'Упругий: из него делают топорища. Старый топор вязнет.',
  },
  {
    id: 'larch', name: 'Лиственница', hardness: 3, radius: 0.34, height: 17,
    logCount: 4, logWeight: 20, logPrice: 46, minTier: 1,
    barkColor: 0xb58d78, woodColor: 0xeeb083, leafColors: [0xf7cb72, 0xfcda90],
    shape: 'larch', crownWidth: 1.9,
    description: 'Смолистая и тяжёлая, в воде не гниёт.',
  },
  {
    id: 'oak', name: 'Дуб', hardness: 3.9, radius: 0.44, height: 12,
    logCount: 4, logWeight: 24, logPrice: 68, minTier: 2,
    barkColor: 0x98806b, woodColor: 0xe8c08c, leafColors: [0xadc26e, 0xc6b974],
    shape: 'broad', crownWidth: 3.5,
    description: 'Твёрдый как характер. Нужен топор лесоруба или пила.',
  },
  {
    id: 'cedar', name: 'Кедр', hardness: 3.4, radius: 0.46, height: 18,
    logCount: 5, logWeight: 22, logPrice: 82, minTier: 2,
    barkColor: 0xad8c7b, woodColor: 0xf3c19c, leafColors: [0x72b0aa, 0x86c0b6],
    shape: 'conifer', crownWidth: 2.9, snowy: true,
    description: 'Душистый северный гигант в снегу.',
  },
  {
    id: 'bogOak', name: 'Морёный дуб', hardness: 7, radius: 0.38, height: 7.5,
    logCount: 3, logWeight: 30, logPrice: 190, minTier: 3,
    barkColor: 0x665851, woodColor: 0x8a7466, leafColors: [0x665851],
    shape: 'dead', crownWidth: 2,
    description: 'Столетия в болоте. Чёрный, редкий, очень дорогой.',
  },
  {
    id: 'sequoia', name: 'Секвойя', hardness: 5.6, radius: 1.15, height: 32,
    logCount: 8, logWeight: 46, logPrice: 210, minTier: 4,
    barkColor: 0xc6927d, woodColor: 0xf0a27a, leafColors: [0x74b27c, 0x8ac28a],
    shape: 'sequoia', crownWidth: 4,
    description: 'Великан. Падает долго, подминает всё вокруг.',
  },
  {
    id: 'grandpa', name: 'Дед-Дуб', hardness: 30, radius: 2.1, height: 25,
    logCount: 6, logWeight: 60, logPrice: 600, minTier: 6,
    barkColor: 0xa3866b, woodColor: 0xf3c886, leafColors: [0xf3c066, 0xcfc074],
    shape: 'grandpa', crownWidth: 9,
    description: 'Ему тысяча лет, и он разговаривает.',
  },
  {
    id: 'moonBirch', name: 'Лунная берёза', hardness: 1.5, radius: 0.24, height: 12,
    logCount: 4, logWeight: 9, logPrice: 95, minTier: 0,
    barkColor: 0xeaf0ff, woodColor: 0xdfe6ff, leafColors: [0xa9c8ff, 0xc9b8ff],
    shape: 'broad', crownWidth: 1.9, birchBark: true,
    description: 'В диком лесу её нет. Вырастает только из саженца, и то если повезёт.',
  },
];

/** Номера пород в массиве SPECIES, чтобы не писать в коде «магические» числа. */
export const SP = {
  aspen: 0, birch: 1, alder: 2, pine: 3, spruce: 4, maple: 5, ash: 6,
  larch: 7, oak: 8, cedar: 9, bogOak: 10, sequoia: 11, grandpa: 12, moonBirch: 13,
} as const;
