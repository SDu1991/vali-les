import { ZONE } from './zones.ts';

/** Звери леса. Меняй числа здесь, а внешний вид в game/models/animalModels.ts. */

export type AnimalId =
  | 'hare' | 'hedgehog' | 'squirrel' | 'fox' | 'deer' | 'boar'
  | 'frog' | 'duck' | 'beaver' | 'wolf' | 'bear' | 'moose' | LegendId;

/** Легендарные звери: в мире бродит не больше одного сразу. */
export type LegendId = 'whiteWolf' | 'oldBear' | 'ironBoar' | 'moonMoose' | 'fireFox';

export interface Legend {
  /** На какого обычного зверя похож: от него скелет и походка. */
  like: 'wolf' | 'bear' | 'boar' | 'moose' | 'fox';
  /** Сколько дают за трофей, €. Мясо легенды есть нельзя. */
  price: number;
  trophy: string;
  /** Что он умеет, одной фразой для журнала. */
  power: string;
  /** Слух, который доходит до двора. */
  rumour: string;
  /** Какую долю урона пропускает шкура. */
  hide: number;
  /** Цвет искр вокруг. */
  aura: number[];
  /** Таран: с какого расстояния начинает, скорость и длительность. */
  charge?: { from: number; speed: number; seconds: number };
  /** Не боится костра. */
  fearless?: boolean;
}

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
  /** Запас здоровья. Без него зверя нельзя ударить: лягушек и ежей не обижаем. */
  health?: number;
  /** Сколько кусков мяса. */
  meat?: number;
  /**
   * Как ведёт себя с игроком: hunter нападает сам, guard даёт сдачи и не терпит, когда подходят вплотную.
   * Без поля зверь мирный и просто убегает.
   */
  temper?: 'hunter' | 'guard';
  /** Урон от одного укуса или удара. */
  damage?: number;
  legend?: Legend;
  /** С какого расстояния хищник замечает игрока, м. Ночью дальше. */
  sight?: number;
}

export const ANIMALS: AnimalKind[] = [
  {
    id: 'hare', name: 'Заяц', gait: 'hop', walkSpeed: 1.6, runSpeed: 9, shyDistance: 9,
    ground: 'land', radius: 0.25, homes: [[ZONE.meadow, 6], [ZONE.north, 4], [ZONE.pines, 3], [ZONE.rocks, 4], [ZONE.lakes, 5]],
    health: 20, meat: 1,
    description: 'Замирает столбиком, а потом исчезает быстрее, чем успеешь моргнуть.',
  },
  {
    id: 'hedgehog', name: 'Ёж', gait: 'walk', walkSpeed: 0.6, runSpeed: 1.6, shyDistance: 3,
    ground: 'land', radius: 0.2, homes: [[ZONE.meadow, 5], [ZONE.oaks, 4], [ZONE.lakes, 4], [ZONE.thicket, 4]],
    description: 'Топает по ночам так, будто идёт медведь.',
  },
  {
    id: 'squirrel', name: 'Белка', gait: 'hop', walkSpeed: 2, runSpeed: 7, shyDistance: 7,
    ground: 'land', radius: 0.18, homes: [[ZONE.pines, 6], [ZONE.grandpa, 4], [ZONE.meadow, 3], [ZONE.thicket, 6]],
    description: 'Прячет орехи и тут же забывает куда. Так и растёт лес.',
  },
  {
    id: 'fox', name: 'Лиса', gait: 'walk', walkSpeed: 1.5, runSpeed: 7.5, shyDistance: 11,
    ground: 'land', radius: 0.35, homes: [[ZONE.pines, 4], [ZONE.meadow, 2], [ZONE.oaks, 2], [ZONE.rocks, 4], [ZONE.lakes, 3], [ZONE.thicket, 3]],
    health: 48, meat: 1, temper: 'hunter', damage: 7, sight: 12,
    description: 'Делает вид, что просто проходила мимо, а потом кусает за сапог.',
  },
  {
    id: 'deer', name: 'Олень', gait: 'walk', walkSpeed: 1.4, runSpeed: 9, shyDistance: 15,
    ground: 'land', radius: 0.55, homes: [[ZONE.oaks, 5], [ZONE.pines, 4], [ZONE.lakes, 5], [ZONE.thicket, 4], [ZONE.mountains, 3]],
    health: 90, meat: 3,
    description: 'Слышит щелчок бензопилы за версту.',
  },
  {
    id: 'boar', name: 'Кабан', gait: 'walk', walkSpeed: 1.2, runSpeed: 7, shyDistance: 0,
    ground: 'land', radius: 0.5, homes: [[ZONE.oaks, 4], [ZONE.grandpa, 4], [ZONE.thicket, 6]],
    health: 120, meat: 3, temper: 'guard', damage: 15,
    description: 'Ищет жёлуди. Подойдёшь вплотную, пойдёт на таран.',
  },
  {
    id: 'frog', name: 'Лягушка', gait: 'hop', walkSpeed: 1.2, runSpeed: 4, shyDistance: 3,
    ground: 'shore', radius: 0.14, homes: [[ZONE.swamp, 12], [ZONE.lakes, 10]],
    description: 'Солистка болотного хора. Репетиции каждый вечер.',
  },
  {
    id: 'duck', name: 'Утка', gait: 'swim', walkSpeed: 0.7, runSpeed: 3, shyDistance: 6,
    ground: 'water', radius: 0.25, homes: [[ZONE.swamp, 9], [ZONE.lakes, 12]],
    health: 15, meat: 1,
    description: 'Спокойна сверху и очень занята снизу.',
  },
  {
    id: 'beaver', name: 'Бобёр', gait: 'walk', walkSpeed: 0.8, runSpeed: 2.6, shyDistance: 5,
    ground: 'shore', radius: 0.35, homes: [[ZONE.swamp, 5], [ZONE.lakes, 5], [ZONE.thicket, 2]],
    description: 'Коллега по цеху. Валит лес без бензина и выходных.',
  },
  {
    id: 'wolf', name: 'Волк', gait: 'walk', walkSpeed: 1.7, runSpeed: 8.5, shyDistance: 13,
    ground: 'land', radius: 0.42, homes: [[ZONE.north, 6], [ZONE.giants, 3], [ZONE.pines, 2], [ZONE.swamp, 2], [ZONE.mountains, 7], [ZONE.thicket, 6], [ZONE.rocks, 3]],
    health: 85, meat: 2, temper: 'hunter', damage: 12, sight: 21,
    description: 'Берёт след и нападает, а ночью видит ещё дальше. Боится огня.',
  },
  {
    id: 'bear', name: 'Медведь', gait: 'walk', walkSpeed: 1.1, runSpeed: 6, shyDistance: 0,
    ground: 'land', radius: 0.8, homes: [[ZONE.giants, 4], [ZONE.north, 2], [ZONE.mountains, 4], [ZONE.thicket, 3]],
    health: 260, meat: 5, temper: 'guard', damage: 26,
    description: 'Пришёл за ягодами, а не за тобой. Не подходи близко и не зли.',
  },
  {
    id: 'moose', name: 'Лось', gait: 'walk', walkSpeed: 1.2, runSpeed: 7, shyDistance: 0,
    ground: 'land', radius: 0.75, homes: [[ZONE.giants, 3], [ZONE.north, 3], [ZONE.swamp, 2], [ZONE.lakes, 3], [ZONE.mountains, 2]],
    health: 210, meat: 5, temper: 'guard', damage: 18,
    description: 'Хозяин дороги. Уступи, он тебя видит, просто ему всё равно.',
  },
  {
    id: 'whiteWolf', name: 'Белый Клык', gait: 'walk', walkSpeed: 1.9, runSpeed: 9.4, shyDistance: 0,
    ground: 'land', radius: 0.62, homes: [[ZONE.north, 1]],
    health: 620, temper: 'hunter', damage: 24, sight: 30,
    description: 'Вожак, которого не взяли ни пуля, ни зима. Глаза светятся раньше, чем видишь его самого.',
    legend: { like: 'wolf', price: 1900, trophy: 'Клык вожака', power: 'Раненый зовёт стаю', rumour: 'На Белом севере видели огромного белого волка', hide: 0.85, aura: [0xdff4ff, 0x9fd8ff] },
  },
  {
    id: 'oldBear', name: 'Хозяин Чащи', gait: 'walk', walkSpeed: 1.2, runSpeed: 7, shyDistance: 0,
    ground: 'land', radius: 1.25, homes: [[ZONE.thicket, 1]],
    health: 1250, temper: 'guard', damage: 42,
    description: 'Медведь, на спине которого вырос лес. Грибы на нём собирать не советуем.',
    legend: { like: 'bear', price: 3200, trophy: 'Шкура со мхом', power: 'От его рёва подкашиваются ноги', rumour: 'В Глухой чаще ходит медведь размером с избу', hide: 0.75, aura: [0x9fd07a, 0xe8ffc0], fearless: true },
  },
  {
    id: 'ironBoar', name: 'Железный Секач', gait: 'walk', walkSpeed: 1.3, runSpeed: 8, shyDistance: 0,
    ground: 'land', radius: 0.8, homes: [[ZONE.oaks, 1]],
    health: 780, temper: 'guard', damage: 30,
    description: 'Прошёл через старую кузницу насквозь. Часть кузницы осталась на нём.',
    legend: { like: 'boar', price: 2100, trophy: 'Кованый бивень', power: 'Таранит издалека, железо держит удар', rumour: 'В дубраве кто-то валит деревья лбом', hide: 0.55, aura: [0xffa45a, 0xffe0a8], charge: { from: 9, speed: 15, seconds: 0.85 } },
  },
  {
    id: 'moonMoose', name: 'Лунный Лось', gait: 'walk', walkSpeed: 1.4, runSpeed: 8.5, shyDistance: 0,
    ground: 'land', radius: 1.1, homes: [[ZONE.mountains, 1]],
    health: 980, temper: 'guard', damage: 32,
    description: 'Говорят, луна зацепилась за его рога и осталась.',
    legend: { like: 'moose', price: 2700, trophy: 'Лунный рог', power: 'Топает так, что сбивает с ног', rumour: 'В горах по ночам ходит свет на четырёх ногах', hide: 0.8, aura: [0xcfe0ff, 0xffffff], fearless: true },
  },
  {
    id: 'fireFox', name: 'Огненная Лиса', gait: 'walk', walkSpeed: 2, runSpeed: 10.5, shyDistance: 0,
    ground: 'land', radius: 0.5, homes: [[ZONE.pines, 1]],
    health: 380, temper: 'hunter', damage: 16, sight: 24,
    description: 'Хвост горит и не сгорает. За ней бежали трое, вернулись двое с половиной.',
    legend: { like: 'fox', price: 1500, trophy: 'Негаснущий хвост', power: 'Уворачивается от ударов и обжигает', rumour: 'В сосновом бору видели лису, за которой дымится трава', hide: 1, aura: [0xffb040, 0xff6a2a], fearless: true },
  },
];

export const LEGENDS = ANIMALS.flatMap((kind, species) => (kind.legend ? [{ kind, legend: kind.legend, species }] : []));
