import { ZONE } from './zones.ts';

/** Рыбы: где живут, сколько весят и как сопротивляются. Внешний вид в game/models/fishModels.ts. */

/** Водоёмы. Имена озёр и рек те же, что в data/waters.ts. */
export type WaterId = 'Студёная' | 'Тихая' | 'Зеркальное' | 'Щучье' | 'Утиное' | 'Кувшинковое' | 'Бобровая заводь' | 'Небесное' | 'болото';

export type FishId =
  | 'roach' | 'perch' | 'crucian' | 'bream' | 'tench' | 'grayling' | 'trout' | 'pike' | 'zander' | 'catfish'
  | 'whitefish' | 'char' | 'loach' | 'taimen' | 'goldfish';

/** Чем питается: мирная рыба клюёт на хлеб и червей, хищная на блесну. */
export type Diet = 'calm' | 'hunter';

export interface FishKind {
  id: FishId;
  name: string;
  description: string;
  waters: WaterId[];
  /** На какой глубине держится, м от поверхности. */
  depth: [from: number, to: number];
  /** Насколько часто попадается: 1 очень редко, 10 на каждом шагу. */
  common: number;
  /** Вес, кг. */
  weight: [from: number, to: number];
  /** Цена за килограмм, €. */
  price: number;
  /** Сила и хитрость на крючке, 0…1. */
  fight: number;
  diet: Diet;
  /** Сколько рыб в стае. */
  school: [from: number, to: number];
  /** Длина тела средней рыбы, м. */
  length: number;
  speed: number;
  /** Когда активнее клюёт. */
  active: 'day' | 'night' | 'dawn';
}

export const FISH: FishKind[] = [
  { id: 'roach', name: 'Плотва', waters: ['Тихая', 'Зеркальное', 'Щучье', 'Бобровая заводь'], depth: [0.5, 3], common: 10, weight: [0.1, 0.6], price: 14, fight: 0.1, diet: 'calm', school: [5, 9], length: 0.24, speed: 1.2, active: 'day', description: 'Мелкая, серебристая и всегда с подругами.' },
  { id: 'perch', name: 'Окунь', waters: ['Тихая', 'Зеркальное', 'Бобровая заводь'], depth: [1, 5], common: 8, weight: [0.2, 1.4], price: 16, fight: 0.25, diet: 'hunter', school: [3, 6], length: 0.3, speed: 1.4, active: 'day', description: 'Полосатый, колючий и жадный. Клюёт так, будто завтра не настанет.' },
  { id: 'crucian', name: 'Карась', waters: ['Утиное', 'Кувшинковое', 'болото'], depth: [0.5, 3], common: 9, weight: [0.2, 1.8], price: 13, fight: 0.2, diet: 'calm', school: [3, 7], length: 0.28, speed: 0.9, active: 'day', description: 'Переживёт засуху, зиму и твою первую подсечку.' },
  { id: 'loach', name: 'Вьюн', waters: ['болото', 'Кувшинковое'], depth: [0.4, 2], common: 7, weight: [0.05, 0.2], price: 32, fight: 0.15, diet: 'calm', school: [1, 3], length: 0.26, speed: 1, active: 'night', description: 'Скользкий. Предсказывает погоду, но никому не говорит.' },
  { id: 'grayling', name: 'Хариус', waters: ['Студёная'], depth: [0.5, 2.5], common: 8, weight: [0.3, 1.5], price: 24, fight: 0.35, diet: 'calm', school: [3, 6], length: 0.34, speed: 2, active: 'dawn', description: 'Плавник как парус. Стоит на перекате и не сдвинется.' },
  { id: 'bream', name: 'Лещ', waters: ['Тихая', 'Зеркальное'], depth: [2.5, 8], common: 6, weight: [0.8, 4.5], price: 15, fight: 0.35, diet: 'calm', school: [4, 7], length: 0.45, speed: 0.9, active: 'night', description: 'Широкий, как доска с лесопилки. Ходит по дну и думает.' },
  { id: 'tench', name: 'Линь', waters: ['Утиное', 'Кувшинковое'], depth: [1, 4], common: 5, weight: [0.5, 3], price: 23, fight: 0.45, diet: 'calm', school: [1, 3], length: 0.36, speed: 0.7, active: 'dawn', description: 'Золотисто-зелёный и ленивый. На крючке лень проходит.' },
  { id: 'trout', name: 'Ручьевая форель', waters: ['Студёная'], depth: [0.8, 4], common: 5, weight: [0.4, 2.5], price: 34, fight: 0.55, diet: 'hunter', school: [1, 3], length: 0.38, speed: 2.4, active: 'dawn', description: 'В красных крапинках. Видит тебя раньше, чем ты её.' },
  { id: 'whitefish', name: 'Сиг', waters: ['Зеркальное'], depth: [4, 12], common: 5, weight: [0.6, 3.5], price: 27, fight: 0.45, diet: 'calm', school: [4, 8], length: 0.4, speed: 1.7, active: 'day', description: 'Живёт там, где темно и холодно. Вкуснее от этого не бывает.' },
  { id: 'pike', name: 'Щука', waters: ['Щучье', 'Тихая', 'Утиное'], depth: [0.8, 5], common: 5, weight: [1.2, 11], price: 19, fight: 0.7, diet: 'hunter', school: [1, 1], length: 0.85, speed: 2.8, active: 'day', description: 'Стоит в траве и ждёт. Терпения у неё больше, чем у тебя.' },
  { id: 'zander', name: 'Судак', waters: ['Зеркальное', 'Щучье'], depth: [4, 11], common: 4, weight: [1, 7], price: 30, fight: 0.6, diet: 'hunter', school: [2, 4], length: 0.62, speed: 2.1, active: 'night', description: 'Глаза светятся в темноте. Охотится ночью у самого дна.' },
  { id: 'char', name: 'Голец небесный', waters: ['Небесное'], depth: [1.5, 9], common: 7, weight: [0.5, 3.5], price: 42, fight: 0.6, diet: 'hunter', school: [3, 6], length: 0.42, speed: 2, active: 'day', description: 'Водится только в горном озере. Живот цвета заката.' },
  { id: 'catfish', name: 'Сом', waters: ['Тихая', 'Щучье'], depth: [3, 10], common: 2, weight: [8, 46], price: 14, fight: 0.9, diet: 'calm', school: [1, 1], length: 1.5, speed: 1.1, active: 'night', description: 'Хозяин омута. Лежит под корягой с тех пор, как она была деревом.' },
  { id: 'taimen', name: 'Таймень', waters: ['Студёная', 'Небесное'], depth: [2, 9], common: 1.2, weight: [9, 34], price: 32, fight: 1, diet: 'hunter', school: [1, 1], length: 1.25, speed: 2.9, active: 'dawn', description: 'Речной тигр. Кто поймал, рассказывает внукам.' },
  { id: 'goldfish', name: 'Золотая рыбка', waters: ['Кувшинковое'], depth: [0.6, 3], common: 0.12, weight: [0.3, 0.5], price: 2200, fight: 0.5, diet: 'calm', school: [1, 1], length: 0.3, speed: 1.6, active: 'dawn', description: 'Светится. Смотрит так, будто знает твои три желания.' },
];

export const fishKind = (id: FishId): FishKind => FISH.find((f) => f.id === id)!;

/** «Зеркальное озеро», «река Тихая» для журнала. */
export const waterName = (id: WaterId): string =>
  id === 'болото' ? 'топь' : id === 'Студёная' || id === 'Тихая' ? `река ${id}` : id === 'Бобровая заводь' ? id : `озеро ${id}`;

/** Насколько охотно рыба клюёт в это время суток. */
export function appetite({ active }: FishKind, dayTime: number, night: number): number {
  const dawn = dayTime < 0.1 || (dayTime > 0.6 && dayTime < 0.74);
  if (active === 'dawn') return dawn ? 1.7 : 0.7;
  return active === 'night' ? 0.6 + night * 1.2 : 1.2 - night * 0.7;
}

/** Цена рыбы: крупная дороже не только из-за веса. */
export function fishPrice(id: FishId, weight: number): number {
  const { price, weight: [from, to] } = fishKind(id);
  return Math.max(1, Math.round(price * weight * (1 + 0.5 * ((weight - from) / (to - from)))));
}

/** Болото считаем водоёмом, если под ногами этот лес. */
export const SWAMP_ZONE = ZONE.swamp;
