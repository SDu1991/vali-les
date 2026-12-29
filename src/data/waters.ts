/** Реки, озёра и ручьи. Точки задают русло, изгибы добавляет world/terrain.ts. */

type Point = [x: number, z: number];

export interface River {
  name: string;
  /** Полуширина русла, м. */
  half: number;
  points: Point[];
}

export const RIVERS: River[] = [
  {
    name: 'Студёная', half: 6.5,
    points: [[152, -296], [214, -262], [262, -196], [286, -108], [276, -20], [288, 62], [262, 138], [226, 214], [178, 286], [138, 340]],
  },
  {
    name: 'Тихая', half: 5.5,
    points: [[-296, -128], [-272, -62], [-288, 14], [-268, 92], [-232, 158], [-196, 236], [-150, 316], [-92, 352], [-30, 382]],
  },
];

export interface Lake {
  name: string;
  x: number;
  z: number;
  radius: number;
  depth: number;
}

export const LAKES: Lake[] = [
  { name: 'Зеркальное', x: 126, z: 372, radius: 66, depth: 4.2 },
  { name: 'Щучье', x: -18, z: 392, radius: 48, depth: 3.4 },
  { name: 'Утиное', x: 262, z: 312, radius: 40, depth: 2.6 },
  { name: 'Кувшинковое', x: -158, z: 342, radius: 34, depth: 2.4 },
  { name: 'Бобровая заводь', x: -286, z: -138, radius: 26, depth: 2 },
];

/** Горное озеро: вода высоко над остальными. */
export const TARN = { name: 'Небесное', x: 128, z: -424, radius: 27, level: 22 };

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
