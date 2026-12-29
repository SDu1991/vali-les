import { ZONE } from './zones.ts';

/** Звери леса. Меняй числа здесь, а внешний вид в game/models/animalModels.ts. */

export type AnimalId =
  | 'hare' | 'hedgehog' | 'squirrel' | 'fox' | 'deer' | 'boar'
  | 'frog' | 'duck' | 'beaver' | 'wolf' | 'bear' | 'moose';

export interface AnimalKind {
  id: AnimalId;
  name: string;
  description: string;
  /** В каких лесах живёт и сколько их там. */
  homes: [zone: number, count: number][];
  /** walk переставляет лапы, hop скачет, swim плавает. */
  gait: 'walk' | 'hop' | 'swim';
  walkSpeed: number;
  runSpeed: number;
  /** На каком расстоянии убегает от игрока, м. 0 значит «не боится, а разглядывает». */
  shyDistance: number;
  /** Где может ходить: по суше, у воды или только по воде. */
  ground: 'land' | 'shore' | 'water';
  /** Радиус тела, чтобы не проходить сквозь деревья. */
  radius: number;
}

export const ANIMALS: AnimalKind[] = [
  {
    id: 'hare', name: 'Заяц', gait: 'hop', walkSpeed: 1.6, runSpeed: 9, shyDistance: 9,
    ground: 'land', radius: 0.25, homes: [[ZONE.meadow, 6], [ZONE.north, 4], [ZONE.pines, 3]],
    description: 'Замирает столбиком, а потом исчезает быстрее, чем успеешь моргнуть.',
  },
  {
    id: 'hedgehog', name: 'Ёж', gait: 'walk', walkSpeed: 0.6, runSpeed: 1.6, shyDistance: 3,
    ground: 'land', radius: 0.2, homes: [[ZONE.meadow, 5], [ZONE.oaks, 4]],
    description: 'Топает по ночам так, будто идёт медведь.',
  },
  {
    id: 'squirrel', name: 'Белка', gait: 'hop', walkSpeed: 2, runSpeed: 7, shyDistance: 7,
    ground: 'land', radius: 0.18, homes: [[ZONE.pines, 6], [ZONE.grandpa, 4], [ZONE.meadow, 3]],
    description: 'Прячет орехи и тут же забывает куда. Так и растёт лес.',
  },
  {
    id: 'fox', name: 'Лиса', gait: 'walk', walkSpeed: 1.5, runSpeed: 7.5, shyDistance: 11,
    ground: 'land', radius: 0.35, homes: [[ZONE.pines, 4], [ZONE.meadow, 2], [ZONE.oaks, 2]],
    description: 'Делает вид, что просто проходила мимо.',
  },
  {
    id: 'deer', name: 'Олень', gait: 'walk', walkSpeed: 1.4, runSpeed: 9, shyDistance: 15,
    ground: 'land', radius: 0.55, homes: [[ZONE.oaks, 5], [ZONE.pines, 4]],
    description: 'Слышит щелчок бензопилы за версту.',
  },
  {
    id: 'boar', name: 'Кабан', gait: 'walk', walkSpeed: 1.2, runSpeed: 7, shyDistance: 0,
    ground: 'land', radius: 0.5, homes: [[ZONE.oaks, 4], [ZONE.grandpa, 4]],
    description: 'Ищет жёлуди. Мешать не советуем, но и не обижается.',
  },
  {
    id: 'frog', name: 'Лягушка', gait: 'hop', walkSpeed: 1.2, runSpeed: 4, shyDistance: 3,
    ground: 'shore', radius: 0.14, homes: [[ZONE.swamp, 12]],
    description: 'Солистка болотного хора. Репетиции каждый вечер.',
  },
  {
    id: 'duck', name: 'Утка', gait: 'swim', walkSpeed: 0.7, runSpeed: 3, shyDistance: 6,
    ground: 'water', radius: 0.25, homes: [[ZONE.swamp, 9]],
    description: 'Спокойна сверху и очень занята снизу.',
  },
  {
    id: 'beaver', name: 'Бобёр', gait: 'walk', walkSpeed: 0.8, runSpeed: 2.6, shyDistance: 5,
    ground: 'shore', radius: 0.35, homes: [[ZONE.swamp, 5]],
    description: 'Коллега по цеху. Валит лес без бензина и выходных.',
  },
  {
    id: 'wolf', name: 'Волк', gait: 'walk', walkSpeed: 1.7, runSpeed: 8.5, shyDistance: 13,
    ground: 'land', radius: 0.42, homes: [[ZONE.north, 5]],
    description: 'Держится на расстоянии и думает о своём.',
  },
  {
    id: 'bear', name: 'Медведь', gait: 'walk', walkSpeed: 1.1, runSpeed: 6, shyDistance: 0,
    ground: 'land', radius: 0.8, homes: [[ZONE.giants, 4], [ZONE.north, 2]],
    description: 'Добродушный великан. Пришёл за ягодами, а не за тобой.',
  },
  {
    id: 'moose', name: 'Лось', gait: 'walk', walkSpeed: 1.2, runSpeed: 7, shyDistance: 0,
    ground: 'land', radius: 0.75, homes: [[ZONE.giants, 3], [ZONE.north, 3], [ZONE.swamp, 2]],
    description: 'Хозяин дороги. Уступи, он тебя видит, просто ему всё равно.',
  },
];
