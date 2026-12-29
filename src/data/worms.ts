import type { VitalId } from './survival.ts';

/** Червяки из пещер. Съедобен ли каждый, узнаешь, только когда попробуешь. */

export type WormId =
  | 'rainGiant' | 'honeyGrub' | 'glowGrub' | 'kindLeech' | 'cheeseMaggot' | 'perkyWorm'
  | 'fireworm' | 'stinkSlug' | 'violetWorm' | 'blindCentipede' | 'crystalWorm';

export interface Worm {
  id: WormId;
  name: string;
  /** Что видно до пробы. */
  description: string;
  /** Что выяснилось после. */
  verdict: string;
  edible: boolean;
  gives?: Partial<Record<VitalId, number>>;
  /** Вероятность отравиться, 0…1. */
  poison?: number;
  stopsBleeding?: boolean;
  /** Насколько часто встречается. */
  weight: number;
  /** Длина и толщина, м. */
  length: number;
  girth: number;
  colors: [main: number, second: number];
  /** Светится в темноте. */
  glows?: boolean;
  /** Не еда, а драгоценность: продаётся на приёмке. */
  treasure?: boolean;
}

export const WORMS: Worm[] = [
  {
    id: 'rainGiant', name: 'Дождевой великан', edible: true, gives: { food: 14, water: 4 }, weight: 5, length: 0.62, girth: 0.034,
    colors: [0xd88f86, 0xb96a68], description: 'Розовый, длинный и очень спокойный.', verdict: 'Съедобный. Сытно, если не разглядывать.',
  },
  {
    id: 'honeyGrub', name: 'Медовая личинка', edible: true, gives: { food: 20, stamina: 40 }, weight: 3, length: 0.26, girth: 0.062,
    colors: [0xf3cf7a, 0xdda544], description: 'Толстенькая, пахнет мёдом.', verdict: 'Съедобная и сладкая. Силы сразу возвращаются.',
  },
  {
    id: 'glowGrub', name: 'Личинка-светляк', edible: true, gives: { food: 7, sleep: 14 }, weight: 4, length: 0.3, girth: 0.04, glows: true,
    colors: [0x8ff0c0, 0x4fbf9a], description: 'Светится зелёным. Спать при ней невозможно.', verdict: 'Съедобная. Бодрит, как утренний свет.',
  },
  {
    id: 'kindLeech', name: 'Добрая пиявка', edible: true, gives: { health: 24 }, stopsBleeding: true, weight: 2, length: 0.28, girth: 0.05,
    colors: [0x5a6f86, 0x3f5268], description: 'Тёмная и блестящая. Тянется к царапинам.', verdict: 'Съедобная, но лучше приложить: лечит раны.',
  },
  {
    id: 'cheeseMaggot', name: 'Сырный опарыш', edible: true, gives: { food: 26, water: -6 }, weight: 3, length: 0.2, girth: 0.055,
    colors: [0xf6e7b8, 0xe2c98a], description: 'Бледный, с запахом выдержанного сыра.', verdict: 'Съедобный. Вкус сыра, вид не сыра.',
  },
  {
    id: 'perkyWorm', name: 'Бодрый живчик', edible: true, gives: { food: 5, sleep: 32, stamina: 30 }, weight: 2, length: 0.4, girth: 0.03,
    colors: [0xffa65c, 0xe57a35], description: 'Ни секунды не лежит спокойно.', verdict: 'Съедобный. Прогоняет сон лучше кофе.',
  },
  {
    id: 'fireworm', name: 'Жгучий червь', edible: false, gives: { food: 3, warmth: 30 }, poison: 1, weight: 3, length: 0.44, girth: 0.036, glows: true,
    colors: [0xff6a3d, 0xc93424], description: 'Красный, тёплый на ощупь.', verdict: 'Несъедобный! Греет, но живот сводит.',
  },
  {
    id: 'stinkSlug', name: 'Слизень-вонючка', edible: false, gives: { food: 4 }, poison: 0.8, weight: 3, length: 0.32, girth: 0.075,
    colors: [0x9aa35c, 0x74803f], description: 'Мягкий, мокрый и обиженный.', verdict: 'Несъедобный. Название было подсказкой.',
  },
  {
    id: 'violetWorm', name: 'Фиолетовый полоз', edible: false, gives: { food: 2 }, poison: 1, weight: 2, length: 0.7, girth: 0.042,
    colors: [0x9a6ad0, 0x6a3f9e], description: 'Красивый. В природе это обычно предупреждение.', verdict: 'Ядовитый. Красота обманчива.',
  },
  {
    id: 'blindCentipede', name: 'Слепая многоножка', edible: false, gives: { food: 16 }, poison: 0.55, weight: 3, length: 0.5, girth: 0.032,
    colors: [0xe9d9c4, 0xb89a80], description: 'Бледная, ног больше, чем нужно.', verdict: 'Как повезёт: то сытно, то зря.',
  },
  {
    id: 'crystalWorm', name: 'Хрустальный червь', edible: false, treasure: true, weight: 1, length: 0.36, girth: 0.045, glows: true,
    colors: [0xffb0e0, 0xc9e6ff], description: 'Твёрдый и прозрачный, звенит.', verdict: 'Несъедобный: зубы жалко. Зато на приёмке его купят за 120 €.',
  },
];

export const worm = (id: WormId): Worm => WORMS.find((w) => w.id === id)!;
export const isWorm = (id: string): id is WormId => WORMS.some((w) => w.id === id);
