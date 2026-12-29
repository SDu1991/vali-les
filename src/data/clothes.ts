/** Одежда: по одной вещи на тело, голову и руки. Видна на руках лесоруба. */

export type Slot = 'body' | 'head' | 'hands';
export type ClothesId =
  | 'coat' | 'leather' | 'camo' | 'leshy' | 'ushanka' | 'helmet' | 'furHat' | 'gloves' | 'mittens' | 'bracers';

export interface Clothes {
  id: ClothesId;
  slot: Slot;
  name: string;
  description: string;
  /** Без цены вещь можно только найти в лесных постройках. */
  price?: number;
  /** Сколько добавляет к теплу, 0…40. */
  warmth?: number;
  /** Какую долю урона гасит, 0…1. */
  armor?: number;
  /** Во сколько раз ближе звери подпускают, доля от обычного расстояния. */
  stealth?: number;
  /** Насколько быстрее и легче машешь топором, доля. */
  grip?: number;
  /** Цвет рукавов или перчаток. */
  color: number;
}

export const CLOTHES: Clothes[] = [
  { id: 'coat', slot: 'body', name: 'Тулуп', price: 210, warmth: 36, armor: 0.08, color: 0xc79a6c, description: 'Самый тёплый. На севере и ночью мёрзнешь гораздо медленнее.' },
  { id: 'leather', slot: 'body', name: 'Кожаная куртка', price: 340, warmth: 14, armor: 0.28, color: 0x7c5a45, description: 'Волчьи зубы соскальзывают.' },
  { id: 'camo', slot: 'body', name: 'Маскхалат', price: 280, warmth: 8, stealth: 0.6, color: 0x7f9560, description: 'Звери подпускают почти вплотную, хищники замечают позже.' },
  { id: 'leshy', slot: 'body', name: 'Плащ лешего', warmth: 26, armor: 0.12, stealth: 0.5, color: 0x5f7a4a, description: 'Сшит из мха и чьего-то терпения. Лес принимает тебя за куст.' },
  { id: 'ushanka', slot: 'head', name: 'Ушанка', price: 90, warmth: 16, color: 0x8f7a68, description: 'Уши в тепле, а голова думает лучше.' },
  { id: 'helmet', slot: 'head', name: 'Каска лесоруба', price: 150, armor: 0.18, color: 0xffb04a, description: 'Гасит удары зверей и падающих веток.' },
  { id: 'furHat', slot: 'head', name: 'Шапка охотника', warmth: 12, stealth: 0.8, armor: 0.06, color: 0x9a6f4d, description: 'С хвостом. Хвост ничей, просто приклеился.' },
  { id: 'gloves', slot: 'hands', name: 'Рабочие перчатки', price: 60, grip: 0.12, warmth: 3, color: 0xe0b45c, description: 'Топор не скользит: рубишь быстрее и меньше устаёшь.' },
  { id: 'mittens', slot: 'hands', name: 'Вязаные варежки', price: 45, warmth: 12, color: 0xd96a5e, description: 'Тёплые. Связаны на вырост.' },
  { id: 'bracers', slot: 'hands', name: 'Рукавицы кузнеца', grip: 0.2, armor: 0.1, warmth: 5, color: 0x5d4a40, description: 'Держат и топор, и удар.' },
];

export const clothes = (id: ClothesId): Clothes => CLOTHES.find((c) => c.id === id)!;
export const SLOT_NAMES: Record<Slot, string> = { body: 'На тело', head: 'На голову', hands: 'На руки' };

/** «тепло +36, защита 8%» */
export function clothesEffect({ warmth, armor, stealth, grip }: Clothes): string {
  return [
    warmth && `тепло +${warmth}`,
    armor && `защита ${Math.round(armor * 100)}%`,
    stealth && `звери замечают на ${Math.round((1 - stealth) * 100)}% позже`,
    grip && `рубишь быстрее на ${Math.round(grip * 100)}%`,
  ].filter(Boolean).join(', ');
}
