/**
 * Пещеры под Каменным поясом. Сеть собрана из узлов и ходов между ними.
 * y это середина хода по высоте, пол примерно на две трети радиуса ниже.
 */

export interface CaveNode {
  x: number;
  y: number;
  z: number;
  /** Радиус хода или зала, м. */
  r: number;
}

/** Вход: куда смотрит склон (радианы, как у построек) и как называется. Высоту берём у земли. */
export interface CaveMouth {
  name: string;
  x: number;
  z: number;
  /** Направление внутрь горы: 0 на юг, π/2 на восток. */
  into: number;
  /** Первый узел внутри. */
  leads: string;
}

export const CAVE_MOUTHS: CaveMouth[] = [
  { name: 'Главный вход в пещеры', x: -16, z: -360, into: 4.42, leads: 'west1' },
  { name: 'Южный лаз', x: -60, z: -344, into: 2.86, leads: 'south1' },
  { name: 'Дальний лаз', x: -148, z: -396, into: 1.56, leads: 'far1' },
  { name: 'Восточный вход', x: 20, z: -420, into: 1.04, leads: 'east1' },
  { name: 'Лаз у ручья', x: 76, z: -332, into: 2.08, leads: 'brook1' },
];

const node = (x: number, y: number, z: number, r: number): CaveNode => ({ x, y, z, r });

export const CAVE_NODES: Record<string, CaveNode> = {
  // Западная гора.
  west1: node(-40, 14, -367, 2.7),
  great: node(-68, 10, -378, 8),
  south1: node(-57, 14.5, -360, 2.2),
  nookA: node(-86, 11.5, -358, 2.2),
  nook: node(-97, 10.5, -350, 4),
  toLake: node(-94, 5, -386, 2.6),
  lake: node(-118, -2, -374, 10.5),
  far1: node(-129, 12, -402, 2.4),
  far2: node(-112, 5, -397, 2.4),
  // Нижний ярус и ход под дорогой.
  drop: node(-72, 3, -402, 2.4),
  low: node(-50, -5, -418, 2.7),
  loopA: node(-102, -9, -400, 2.3),
  loopB: node(-78, -12, -420, 2.6),
  under1: node(-22, -9, -406, 2.4),
  under2: node(8, -11, -393, 2.6),
  under3: node(38, -10, -392, 2.5),
  store1: node(40, -14, -374, 2.1),
  store: node(47, -15, -360, 5),
  // Восточная гора.
  east1: node(37, 11, -411, 2.5),
  east2: node(56, 4, -400, 2.5),
  crystal: node(76, -3, -385, 9),
  brook1: node(91, 7.5, -342, 2.3),
  brook2: node(97, 2, -360, 2.6),
  deep1: node(98, -9, -400, 2.4),
  deep2: node(116, -15, -392, 2.3),
  nest: node(126, -19, -372, 8.5),
};

export const CAVE_LINKS: [string, string][] = [
  ['west1', 'great'], ['south1', 'great'], ['great', 'nookA'], ['nookA', 'nook'], ['great', 'toLake'], ['toLake', 'lake'],
  ['far1', 'far2'], ['far2', 'lake'], ['great', 'drop'], ['drop', 'low'], ['lake', 'loopA'], ['loopA', 'loopB'], ['loopB', 'low'],
  ['low', 'under1'], ['under1', 'under2'], ['under2', 'under3'], ['under3', 'crystal'], ['under3', 'store1'], ['store1', 'store'],
  ['east1', 'east2'], ['east2', 'crystal'], ['brook1', 'brook2'], ['brook2', 'crystal'],
  ['crystal', 'deep1'], ['deep1', 'deep2'], ['deep2', 'nest'],
];

/** Залы с названиями: их объявляют при первом входе. */
export const CAVE_HALLS: { node: string; name: string }[] = [
  { node: 'great', name: 'Великий зал' },
  { node: 'lake', name: 'Подземное озеро' },
  { node: 'crystal', name: 'Хрустальный зал' },
  { node: 'nest', name: 'Гнездо червей' },
  { node: 'store', name: 'Тайник старателя' },
  { node: 'nook', name: 'Медвежий угол' },
];

/** Уровень воды в подземном озере. */
export const CAVE_LAKE = { node: 'lake', level: -8 };
