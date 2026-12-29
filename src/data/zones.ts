import { SP } from './species.ts';

/** Леса на карте. mix: [порода, доля], сумма долей равна 1. */
export interface Zone {
  name: string;
  groundColor: number;
  grassColor: number;
  /** Насколько далеко видно, м. */
  viewDistance: number;
  fogColor: number;
  /** Насколько цвет тумана перекрывает цвет неба у горизонта (0…1). */
  fogTint: number;
  mix: [species: number, share: number][];
  /** Густота леса. */
  density: number;
}

export const ZONES: Zone[] = [
  {
    name: 'Светлая опушка', groundColor: 0x86a33d, grassColor: 0x7f9f35,
    viewDistance: 205, fogColor: 0xcfe4ea, fogTint: 0,
    mix: [[SP.aspen, 0.5], [SP.birch, 0.5]], density: 0.42,
  },
  {
    name: 'Сосновый бор', groundColor: 0x7d7a3e, grassColor: 0x7a8a40,
    viewDistance: 190, fogColor: 0xd9d2b8, fogTint: 0.05,
    mix: [[SP.pine, 0.6], [SP.spruce, 0.36], [SP.birch, 0.04]], density: 0.62,
  },
  {
    name: 'Чёрная топь', groundColor: 0x4f5a33, grassColor: 0x5d6e36,
    viewDistance: 95, fogColor: 0x7f8f6a, fogTint: 0.5,
    mix: [[SP.alder, 0.83], [SP.bogOak, 0.09], [SP.aspen, 0.08]], density: 0.5,
  },
  {
    name: 'Золотая дубрава', groundColor: 0xb28a35, grassColor: 0xb08a30,
    viewDistance: 180, fogColor: 0xe8c890, fogTint: 0.1,
    mix: [[SP.maple, 0.4], [SP.ash, 0.32], [SP.oak, 0.28]], density: 0.5,
  },
  {
    name: 'Белый север', groundColor: 0xe9eff2, grassColor: 0xdde6ea,
    viewDistance: 140, fogColor: 0xe4edf2, fogTint: 0.35,
    mix: [[SP.larch, 0.5], [SP.cedar, 0.26], [SP.spruce, 0.24]], density: 0.52,
  },
  {
    name: 'Долина великанов', groundColor: 0x7b5f35, grassColor: 0x6f7f38,
    viewDistance: 170, fogColor: 0xd6c49a, fogTint: 0.1,
    mix: [[SP.sequoia, 0.45], [SP.cedar, 0.2], [SP.spruce, 0.35]], density: 0.3,
  },
  {
    name: 'Роща Деда', groundColor: 0xa3812f, grassColor: 0xa07c2c,
    viewDistance: 150, fogColor: 0xe0b878, fogTint: 0.15,
    mix: [[SP.oak, 0.7], [SP.maple, 0.3]], density: 0.55,
  },
];

/** Номера лесов в массиве ZONES. */
export const ZONE = {
  meadow: 0, pines: 1, swamp: 2, oaks: 3, north: 4, giants: 5, grandpa: 6,
} as const;
