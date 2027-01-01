import type { ClothesId, Slot } from '../data/clothes.ts';
import type { GearId } from '../data/gear.ts';
import type { ArtifactId } from '../data/artifacts.ts';
import type { NeighbourId } from '../data/neighbours.ts';
import type { AnimalId } from '../data/animals.ts';
import type { DogId } from '../data/dogs.ts';
import type { SkinId } from '../data/skins.ts';
import type { BaitId } from '../data/fishing.ts';
import type { FishId } from '../data/fish.ts';
import type { WormId } from '../data/worms.ts';
import type { SupplyId, VitalId } from '../data/survival.ts';

/** Стопка одинаковых брёвен: штук, общий вес и общая цена. */
export interface LogStack {
  count: number;
  weight: number;
  price: number;
}

/** Груз: ключ это номер породы в SPECIES. */
export type Cargo = Record<number, LogStack>;

export interface Order {
  species: number;
  need: number;
  delivered: number;
  bonus: number;
}

export type Tool = 'axe' | 'saw' | 'rifle' | 'rod';

/** Что стало с лесом. Ключи это номера деревьев, хранятся только изменения. */
export interface WoodsSave {
  /** Сколько деревьев было на карте. Если карта изменилась, номера уже не те, и записи не годятся. */
  treeCount: number;
  /** Пни: когда срублено, в сутках от начала игры. */
  down: Record<number, number>;
  saplings: Record<number, { species: number; growth: number }>;
  /** Деревья, которые выросли другой породы, чем были. */
  species: Record<number, number>;
}

export const emptyWoods = (): WoodsSave => ({ treeCount: 0, down: {}, saplings: {}, species: {} });

/** Мастерство: чем можно похвастаться. */
export interface Skill {
  /** Чисто сваленные деревья, попадания в тачку, самое длинное домино. */
  clean: number;
  bullseye: number;
  domino: number;
  planted: number;
  grown: number;
  rafted: number;
}

/** Как идут дела с соседом: номер просьбы, взята ли она и сколько уже сделано. */
export interface Friendship {
  quest: number;
  taken: boolean;
  progress: number;
}


/** Всё, что сохраняется между запусками. */
export interface SaveData {
  version: 1;
  money: number;
  axe: number;
  /** 0 значит «пилы нет», иначе SAWS[saw - 1]. */
  saw: number;
  bag: number;
  /** 0 значит «удочки нет», иначе RODS[rod - 1]. */
  rod: number;
  bait: BaitId;
  gear: Partial<Record<GearId, boolean>>;
  tool: Tool;
  /** Острота топора, 0…100. */
  sharpness: number;
  /** Остаток бензина в секундах. */
  fuel: number;
  canisterFull: boolean;
  inventory: Cargo;
  trailer: Cargo;
  /** Брёвна в ручной тачке и место, где она стоит. */
  barrow: Cargo;
  cart: { x: number; z: number; yaw: number } | null;
  /** Находки в карманах, ещё не проданные (номера в FINDS). */
  pocketFinds: number[];
  /** Сколько раз найдена каждая находка. */
  finds: Record<number, number>;
  /** Сколько деревьев каждой породы свалено. */
  felled: Record<number, number>;
  seenZones: Record<number, boolean>;
  /** Каких зверей игрок уже встретил (номера в ANIMALS). */
  seenAnimals: Record<number, boolean>;
  orders: Order[];
  stats: { trees: number; cuts: number; sold: number; earned: number; seconds: number; fish: number };
  player: { x: number; z: number; yaw: number; y?: number } | null;
  quad: { x: number; z: number; yaw: number } | null;
  /** Время суток, 0…1. */
  dayTime: number;
  woods: WoodsSave;
  skill: Skill;
  neighbours: Partial<Record<NeighbourId, Friendship>>;
  finished: boolean;
  muted: boolean;
  /** Включена ли озвучка: голоса соседей и мысли лесоруба. */
  voice: boolean;
  /** Включено ли выживание. Без него нет голода, а хищники не нападают. */
  survival: boolean;
  /** Показатели тела, 0…100. */
  vitals: Record<VitalId, number>;
  /** Сколько ещё секунд идёт кровь и действует отравление. */
  bleeding: number;
  poison: number;
  supplies: Partial<Record<SupplyId, number>>;
  flask: { sips: number; dirty: boolean };
  /** Облик персонажа. */
  skin: SkinId;
  /** Купленные собаки и та, что идёт рядом. */
  dogs: Partial<Record<DogId, boolean>>;
  dog: DogId | null;
  /** Какая легенда сейчас бродит и с какого дня. */
  legend: { id: AnimalId | null; day: number };
  /** В какой день побеждена каждая легенда. */
  legendsDown: Partial<Record<AnimalId, number>>;
  /** Трофеи легенд в рюкзаке. */
  trophies: AnimalId[];
  /** Улов в садке, самая крупная рыба каждого вида и сколько поймано всего. */
  fish: Partial<Record<FishId, LogStack>>;
  fishBest: Partial<Record<FishId, number>>;
  fishCaught: Partial<Record<FishId, number>>;
  /** В какой день поднята каждая ракушка. */
  shells: Record<number, number>;
  /** Плавал ли уже: подсказку показываем один раз. */
  swum: boolean;
  /** Сколько зверей каждого вида добыто. */
  hunted: Record<number, number>;
  /** Сколько раз Степаныч тащил игрока домой. */
  fainted: number;
  /** Сколько деталей построек и мебели сломано. */
  broken: number;
  /** Патроны в стволах, 0…2. */
  chambers: number;
  clothes: Partial<Record<ClothesId, boolean>>;
  /** Что надето. */
  worn: Partial<Record<Slot, ClothesId>>;
  /** Сколько ночей прошло. */
  days: number;
  /** Найденные места (номера в PLACES). */
  seenPlaces: Record<number, boolean>;
  artifacts: Partial<Record<ArtifactId, boolean>>;
  /** Сколько червяков каждого вида поймано и каких уже пробовали. */
  worms: Partial<Record<WormId, number>>;
  tasted: Partial<Record<WormId, boolean>>;
  /** Залы пещер, где игрок уже был. */
  seenHalls: Record<string, boolean>;
  /** В какой день обыскан каждый сундук. */
  looted: Record<string, number>;
}

export function createNewSave(): SaveData {
  return {
    version: 1,
    money: 0,
    axe: 0,
    saw: 0,
    bag: 0,
    rod: 0,
    bait: 'earthworm',
    gear: {},
    tool: 'axe',
    sharpness: 100,
    fuel: 0,
    canisterFull: false,
    inventory: {},
    trailer: {},
    barrow: {},
    cart: null,
    pocketFinds: [],
    finds: {},
    felled: {},
    seenZones: { 0: true },
    seenAnimals: {},
    orders: [],
    stats: { trees: 0, cuts: 0, sold: 0, earned: 0, seconds: 0, fish: 0 },
    player: null,
    quad: null,
    dayTime: 0.1,
    woods: emptyWoods(),
    skill: { clean: 0, bullseye: 0, domino: 0, planted: 0, grown: 0, rafted: 0 },
    neighbours: {},
    finished: false,
    muted: false,
    voice: true,
    survival: true,
    vitals: { health: 100, food: 85, water: 85, stamina: 100, warmth: 100, sleep: 100 },
    bleeding: 0,
    poison: 0,
    supplies: { bread: 2, bandage: 1, matches: 3 },
    flask: { sips: 3, dirty: false },
    swum: false,
    skin: 'lumberjack',
    dogs: {},
    dog: null,
    legend: { id: null, day: 0 },
    legendsDown: {},
    trophies: [],
    fish: {},
    fishBest: {},
    fishCaught: {},
    shells: {},
    hunted: {},
    fainted: 0,
    broken: 0,
    chambers: 0,
    clothes: {},
    worn: {},
    days: 0,
    seenPlaces: {},
    artifacts: {},
    looted: {},
    worms: {},
    tasted: {},
    seenHalls: {},
  };
}

const STORAGE_KEY = 'vali-les-react';

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw) as SaveData;
      if (data.version === 1) {
        const fresh = createNewSave();
        // Новые показатели, которых не было в старом сохранении, берём из новой игры.
        const save = { ...fresh, ...data, vitals: { ...fresh.vitals, ...data.vitals }, stats: { ...fresh.stats, ...data.stats } };
        // Тулуп раньше был снаряжением, теперь это одежда.
        const gear = data.gear as Partial<Record<string, boolean>>;
        if (gear.coat && !save.clothes.coat) {
          save.clothes.coat = true;
          save.worn.body = 'coat';
        }
        return save;
      }
    }
  } catch {
    // Повреждённое сохранение или запрет на localStorage: начинаем сначала.
  }
  return createNewSave();
}

export function writeSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Нет места или localStorage запрещён: играть это не мешает.
  }
}

export const cargoWeight = (cargo: Cargo): number =>
  Math.round(Object.values(cargo).reduce((sum, s) => sum + s.weight, 0));

export const cargoCount = (cargo: Cargo): number =>
  Object.values(cargo).reduce((sum, s) => sum + s.count, 0);

export function addToCargo(cargo: Cargo, species: number, weight: number, price: number): void {
  const stack = (cargo[species] ??= { count: 0, weight: 0, price: 0 });
  stack.count++;
  stack.weight += weight;
  stack.price += price;
}
