/** Реки, озёра и ручьи. Точки задают русло, изгибы добавляет world/terrain.ts. */

type Point = [x: number, z: number];

export interface River {
  name: string;
  /** Полуширина русла, м. */
  half: number;
  /** Глубина на перекатах и в омутах, м. */
  depth: [shallow: number, pool: number];
  points: Point[];
}

export const RIVERS: River[] = [
  {
    name: 'Студёная', half: 6.5, depth: [1.7, 5.2],
    points: [[152, -296], [214, -262], [262, -196], [286, -108], [276, -20], [288, 62], [262, 138], [226, 214], [178, 286], [138, 340]],
  },
  {
    name: 'Тихая', half: 5.5, depth: [1.5, 4.4],
    points: [[-296, -128], [-272, -62], [-288, 14], [-268, 92], [-232, 158], [-196, 236], [-150, 316], [-92, 352], [-30, 382]],
  },
];

export interface Lake {
  name: string;
  x: number;
  z: number;
  radius: number;
  /** Глубина отмели: от неё зависят берега и лес у воды, поэтому это число лучше не менять. */
  shallow: number;
  /** Глубина в самой середине, м. */
  depth: number;
}

export const LAKES: Lake[] = [
  { name: 'Зеркальное', x: 126, z: 372, radius: 66, shallow: 4.2, depth: 14 },
  { name: 'Щучье', x: -18, z: 392, radius: 48, shallow: 3.4, depth: 9.5 },
  { name: 'Утиное', x: 262, z: 312, radius: 40, shallow: 2.6, depth: 6 },
  { name: 'Кувшинковое', x: -158, z: 342, radius: 34, shallow: 2.4, depth: 5 },
  { name: 'Бобровая заводь', x: -286, z: -138, radius: 26, shallow: 2, depth: 4.6 },
];

/** Горное озеро: вода высоко над остальными. */
export const TARN = { name: 'Небесное', x: 128, z: -424, radius: 27, level: 22, shallow: 5, depth: 11 };

/** Ручьи бегут от первой точки ко второй, сами выбирая дорогу вниз по склону. */
export const STREAMS: { from: Point; to: Point }[] = [
  { from: [120, -396], to: [152, -296] },
  { from: [262, -392], to: [214, -262] },
  { from: [-42, -438], to: [-296, -128] },
  { from: [-424, 6], to: [-288, 14] },
  { from: [392, -128], to: [286, -108] },
  { from: [418, 108], to: [288, 62] },
  { from: [-196, -76], to: [-272, -62] },
  { from: [186, -60], to: [280, -60] },
];
