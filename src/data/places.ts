import type { ArtifactId } from './artifacts.ts';
import { CAVE_MOUTHS } from './caves.ts';
import { SHIPYARD } from './neighbours.ts';

/** Постройки в лесу: где стоят и куда повёрнуты. Ось x на восток, z на юг, двор в точке (0, 0). */

export type PlaceKind = 'cabin' | 'tower' | 'stand' | 'shipyard' | 'cave';

export interface Place {
  kind: PlaceKind;
  name: string;
  x: number;
  z: number;
  /** Куда смотрит вход, радианы: 0 на юг (+z), π/2 на восток. */
  yaw: number;
  /** Что спрятано здесь один раз за игру. */
  artifact?: ArtifactId;
}

export const PLACES: Place[] = [
  { kind: 'cabin', name: 'Изба смолокура', x: 108, z: -52, yaw: 2.6, artifact: 'compass' },
  { kind: 'cabin', name: 'Сторожка у дубов', x: -118, z: 66, yaw: 0.9, artifact: 'whetstone' },
  { kind: 'cabin', name: 'Зимовье', x: 58, z: -232, yaw: -1.2, artifact: 'shawl' },
  { kind: 'cabin', name: 'Дом бобыля', x: 168, z: 214, yaw: 3.6, artifact: 'horseshoe' },
  { kind: 'cabin', name: 'Хижина старателя', x: 356, z: 72, yaw: 3.9, artifact: 'minerMap' },
  { kind: 'cabin', name: 'Скит в чаще', x: -368, z: 96, yaw: 1.4, artifact: 'wolfCharm' },
  { kind: 'cabin', name: 'Приют под перевалом', x: 52, z: -352, yaw: 0.4, artifact: 'swiftBoots' },
  { kind: 'cabin', name: 'Дом травницы', x: -322, z: -232, yaw: 0.7, artifact: 'amber' },
  { kind: 'cabin', name: 'Рыбацкая изба', x: -64, z: 448, yaw: 3.0, artifact: 'springFlask' },
  { kind: 'tower', name: 'Западная вышка', x: -214, z: 58, yaw: 0 },
  { kind: 'tower', name: 'Северная вышка', x: -72, z: -168, yaw: 0 },
  { kind: 'tower', name: 'Вышка над пустошью', x: 388, z: -72, yaw: 0, artifact: 'owlFeather' },
  { kind: 'tower', name: 'Озёрная вышка', x: 42, z: 262, yaw: 0 },
  { kind: 'stand', name: 'Охотничья засидка', x: -78, z: -92, yaw: 0.5 },
  { kind: 'stand', name: 'Охотничья засидка', x: 148, z: 78, yaw: -0.8 },
  { kind: 'stand', name: 'Охотничья засидка', x: -262, z: 186, yaw: 2.2, artifact: 'bearClaw' },
  { kind: 'stand', name: 'Охотничья засидка', x: 178, z: -226, yaw: 1.7 },
  { kind: 'stand', name: 'Охотничья засидка', x: -432, z: -52, yaw: -0.4 },
  { kind: 'stand', name: 'Охотничья засидка', x: 316, z: 196, yaw: 0.2 },
  // Новые места добавляй в конец: сохранение помнит их по номеру.
  { kind: 'shipyard', name: 'Стройка деда Савелия', ...SHIPYARD },
  ...CAVE_MOUTHS.map(({ name, x, z, into }): Place => ({ kind: 'cave', name, x, z, yaw: into + Math.PI })),
];

/** Высота помоста, м. */
export const TOWER_HEIGHT = 13;
export const STAND_HEIGHT = 4.6;

/** Радиус ровной площадки под постройкой, м. */
export const PLACE_RADIUS: Record<PlaceKind, number> = { cabin: 6.5, tower: 4.5, stand: 3, shipyard: 11, cave: 3 };

/** Не занято ли место постройкой. */
export const isNearPlace = (x: number, z: number, margin: number): boolean =>
  PLACES.some((place) => Math.hypot(place.x - x, place.z - z) < PLACE_RADIUS[place.kind] + margin);
