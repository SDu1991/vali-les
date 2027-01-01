import { WORMS, type WormId } from './worms.ts';

/** Выживание: припасы и скорость, с которой устаёт, голодает и мёрзнет лесоруб. */

export type SupplyId =
  | 'berries' | 'mushrooms' | 'toadstool' | 'rawMeat' | 'friedMeat' | 'burntMeat' | 'bread' | 'stew'
  | 'rawFish' | 'friedFish' | 'earthworm' | 'bandage' | 'medkit' | 'coal' | 'matches' | 'stick' | 'cartridges' | 'sapling'
  | Exclude<WormId, 'crystalWorm'>;

export type VitalId = 'health' | 'food' | 'water' | 'stamina' | 'warmth' | 'sleep';

export interface Supply {
  id: SupplyId;
  name: string;
  description: string;
  /** Надпись на кнопке. Если её нет, предмет нельзя применить сам по себе. */
  verb?: string;
  /** Сколько добавляет к каждому показателю. */
  gives?: Partial<Record<VitalId, number>>;
  /** Вероятность отравиться, 0…1. */
  poison?: number;
  stopsBleeding?: boolean;
  curesPoison?: boolean;
  /** Цена в лавке, €. Без цены предмет можно только найти. */
  price?: number;
  /** Сколько штук в одной покупке. */
  pack?: number;
}

export const SUPPLIES: Supply[] = [
  {
    id: 'berries', name: 'Лесные ягоды', verb: 'Съесть', gives: { food: 5, water: 5 },
    description: 'Немного еды и немного воды. Растут на кустах с красными точками.',
  },
  {
    id: 'mushrooms', name: 'Белые грибы', verb: 'Съесть', gives: { food: 8 },
    description: 'Сытные и безопасные. Шляпка коричневая, без точек.',
  },
  {
    id: 'toadstool', name: 'Мухомор', verb: 'Рискнуть', gives: { food: 2 }, poison: 1,
    description: 'Красный, в белую точку. Дед говорил не трогать, и он был прав.',
  },
  {
    id: 'rawMeat', name: 'Сырое мясо', verb: 'Съесть сырым', gives: { food: 10 }, poison: 0.7,
    description: 'Лучше пожарить на костре: сырым легко отравиться.',
  },
  {
    id: 'friedMeat', name: 'Жареное мясо', verb: 'Съесть', gives: { food: 42, stamina: 60, health: 14, warmth: 12 },
    description: 'Горячее, с дымком. Возвращает силы и здоровье.',
  },
  {
    id: 'rawFish', name: 'Кусок рыбы', verb: 'Съесть сырым', gives: { food: 8 }, poison: 0.45,
    description: 'Разделанный улов. На костре станет гораздо лучше.',
  },
  {
    id: 'friedFish', name: 'Жареная рыба', verb: 'Съесть', gives: { food: 34, stamina: 40, health: 20, warmth: 8 },
    description: 'С хрустящей корочкой. Лечит лучше мяса.',
  },
  {
    id: 'earthworm', name: 'Черви для наживки', price: 4, pack: 10,
    description: 'Накопаны под лавкой. Клюёт почти вся рыба.',
  },
  {
    id: 'burntMeat', name: 'Подгоревшее мясо', verb: 'Сгрызть', gives: { food: 12 },
    description: 'Зазевался у костра. Съедобно, если не смотреть.',
  },
  {
    id: 'bread', name: 'Краюха хлеба', verb: 'Съесть', gives: { food: 22 }, price: 5,
    description: 'Степаныч печёт сам. Мягкая, если не думать о дате.',
  },
  {
    id: 'stew', name: 'Тушёнка', verb: 'Съесть', gives: { food: 50, stamina: 30 }, price: 16,
    description: 'Полбанки счастья. Вторая половина тоже.',
  },
  {
    id: 'bandage', name: 'Бинт', verb: 'Перевязать', gives: { health: 12 }, stopsBleeding: true, price: 10,
    description: 'Останавливает кровь.',
  },
  {
    id: 'medkit', name: 'Аптечка', verb: 'Подлечиться', gives: { health: 70 }, stopsBleeding: true, curesPoison: true, price: 45,
    description: 'Лечит почти всё, кроме лени.',
  },
  {
    id: 'coal', name: 'Активированный уголь', verb: 'Принять', curesPoison: true, price: 8,
    description: 'Спасает после мухоморов и болотной воды.',
  },
  {
    id: 'matches', name: 'Спички', price: 6, pack: 5,
    description: 'Одна спичка и три ветки, и у тебя костёр в любом месте.',
  },
  {
    id: 'cartridges', name: 'Патроны', price: 24, pack: 8,
    description: 'Для охотничьего ружья. Иногда попадаются в охотничьих засидках.',
  },
  {
    id: 'sapling', name: 'Саженцы', price: 12, pack: 3,
    description: 'Подойди к пню и посади. Лес вернётся, а иногда вырастет редкая порода.',
  },
  { id: 'stick', name: 'Сухие ветки', description: 'Валяются по всему лесу. Идут в костёр и на факел.' },
  // Червяков добавляем из их собственного списка.
  ...WORMS.filter((worm) => !worm.treasure).map((worm): Supply => ({
    id: worm.id as SupplyId, name: worm.name, description: worm.description, verb: 'Попробовать',
    gives: worm.gives, poison: worm.poison, stopsBleeding: worm.stopsBleeding,
  })),
];

export const supply = (id: SupplyId): Supply => SUPPLIES.find((s) => s.id === id)!;

/** За сколько секунд показатель падает со 100 до 0, если просто гулять. */
export const HUNGER_SECONDS = 1500;
export const THIRST_SECONDS = 1050;
/** Сутки длятся 660 с, поэтому к первой ночи лесоруб уже зевает. */
export const SLEEP_SECONDS = 880;

/** Сон: с какой бодрости можно лечь днём, когда глаза закрываются сами и сколько сил возвращает ночь. */
export const SLEEP = { tired: 60, drowsy: 25, bed: 100, bag: 75, nap: 55 };

/** Трата сил: бег и пила в секунду, топор за удар. Отдых возвращает силы. */
export const STAMINA = { sprint: 7, chop: 2.4, saw: 1.6, jump: 4, rest: 13 };

/** Плавание: скорость, м/с, трата сил в секунду и насколько сносит течением. */
export const SWIM = { slow: 2.6, fast: 4.1, costSlow: 0.9, costFast: 6, current: 0.75 };

/** На сколько секунд хватает воздуха без маски и с ней, и за сколько отдышишься. */
export const BREATH = { plain: 32, mask: 70, recover: 4.5 };

/** Сколько глотков в обычной и большой фляге. Глоток даёт столько воды. */
export const FLASK_SIPS = { small: 3, big: 6 };
export const SIP_WATER = 30;

/** Костёр: сколько веток нужно, сколько горит и сколько добавляет каждая ветка, с. */
export const CAMPFIRE = { sticks: 3, burns: 150, perStick: 55 };

/** Мясо на костре: когда готово и когда сгорит, с. */
export const ROAST = { done: 10, burnt: 32 };
