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
    name: 'Светлая опушка', groundColor: 0xa9c98a, grassColor: 0xa8cb84,
    viewDistance: 205, fogColor: 0xd9eef2, fogTint: 0,
    mix: [[SP.aspen, 0.5], [SP.birch, 0.5]], density: 0.42,
  },
  {
    name: 'Сосновый бор', groundColor: 0xb4bf7c, grassColor: 0xa9c07a,
    viewDistance: 190, fogColor: 0xe6e2cb, fogTint: 0.05,
    mix: [[SP.pine, 0.6], [SP.spruce, 0.36], [SP.birch, 0.04]], density: 0.62,
  },
  {
    name: 'Чёрная топь', groundColor: 0x86a276, grassColor: 0x8fb27a,
    viewDistance: 95, fogColor: 0xaabf9c, fogTint: 0.5,
    mix: [[SP.alder, 0.83], [SP.bogOak, 0.09], [SP.aspen, 0.08]], density: 0.5,
  },
  {
    name: 'Золотая дубрава', groundColor: 0xe6c47a, grassColor: 0xe3c270,
    viewDistance: 180, fogColor: 0xf3dcae, fogTint: 0.1,
    mix: [[SP.maple, 0.4], [SP.ash, 0.32], [SP.oak, 0.28]], density: 0.5,
  },
  {
    name: 'Белый север', groundColor: 0xf1f7fb, grassColor: 0xe6f0f5,
    viewDistance: 140, fogColor: 0xe8f1f7, fogTint: 0.35,
    mix: [[SP.larch, 0.5], [SP.cedar, 0.26], [SP.spruce, 0.24]], density: 0.52,
  },
  {
    name: 'Долина великанов', groundColor: 0xbda678, grassColor: 0xa5bd78,
    viewDistance: 170, fogColor: 0xe6d8b6, fogTint: 0.1,
    mix: [[SP.sequoia, 0.45], [SP.cedar, 0.2], [SP.spruce, 0.35]], density: 0.3,
  },
  {
    name: 'Роща Деда', groundColor: 0xdfbf76, grassColor: 0xdbbd6e,
    viewDistance: 150, fogColor: 0xefd2a0, fogTint: 0.15,
    mix: [[SP.oak, 0.7], [SP.maple, 0.3]], density: 0.55,
  },
  {
    name: 'Каменный пояс', groundColor: 0xa9b38c, grassColor: 0xa9bd8c,
    viewDistance: 235, fogColor: 0xdde8f2, fogTint: 0.2,
    mix: [[SP.spruce, 0.5], [SP.cedar, 0.28], [SP.larch, 0.22]], density: 0.3,
  },
  {
    name: 'Скалистая пустошь', groundColor: 0xd2b48a, grassColor: 0xc9b97c,
    viewDistance: 225, fogColor: 0xf0dfc4, fogTint: 0.15,
    mix: [[SP.pine, 0.7], [SP.larch, 0.18], [SP.birch, 0.12]], density: 0.15,
  },
  {
    name: 'Озёрный край', groundColor: 0x9ec586, grassColor: 0x9dc97e,
    viewDistance: 215, fogColor: 0xd6ebf0, fogTint: 0.12,
    mix: [[SP.birch, 0.42], [SP.alder, 0.28], [SP.aspen, 0.2], [SP.maple, 0.1]], density: 0.34,
  },
  {
    name: 'Дремучая чаща', groundColor: 0x87a070, grassColor: 0x8cab70,
    viewDistance: 130, fogColor: 0xb7c9b4, fogTint: 0.35,
    mix: [[SP.spruce, 0.42], [SP.oak, 0.24], [SP.ash, 0.2], [SP.cedar, 0.14]], density: 0.74,
  },
];

/** Номера лесов в массиве ZONES. */
export const ZONE = {
  meadow: 0, pines: 1, swamp: 2, oaks: 3, north: 4, giants: 5, grandpa: 6,
  mountains: 7, rocks: 8, lakes: 9, thicket: 10,
} as const;
