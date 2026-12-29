/** Артефакты: лежат в лесных постройках и пещерах, каждый в одном экземпляре. Действуют всегда. */

export type ArtifactId =
  | 'compass' | 'bearClaw' | 'wolfCharm' | 'horseshoe' | 'amber' | 'whetstone' | 'owlFeather' | 'shawl'
  | 'springFlask' | 'minerMap' | 'catEye' | 'swiftBoots' | 'heartOfMountain';

export interface Artifact {
  id: ArtifactId;
  name: string;
  /** Что даёт. */
  effect: string;
  description: string;
  /** Где искать: подсказка в журнале. */
  hint: string;
}

export const ARTIFACTS: Artifact[] = [
  {
    id: 'compass', name: 'Компас геолога', effect: 'Показывает на мини-карте все избы, вышки и пещеры вокруг',
    description: 'Стрелка смотрит не на север, а туда, где интересно.', hint: 'Изба среди сосен',
  },
  {
    id: 'whetstone', name: 'Вечный оселок', effect: 'Топор тупится вдвое медленнее',
    description: 'Точит даже шутки.', hint: 'Сторожка у дубов',
  },
  {
    id: 'shawl', name: 'Бабушкин платок', effect: 'Мёрзнешь вдвое медленнее',
    description: 'Из козьего пуха. Бабушка была бы довольна.', hint: 'Зимовье на севере',
  },
  {
    id: 'horseshoe', name: 'Серебряная подкова', effect: 'Брёвна продаются на 10% дороже',
    description: 'Степаныч при виде неё становится щедрее.', hint: 'Дом у чёрных болот',
  },
  {
    id: 'minerMap', name: 'Карта старателя', effect: 'Отмечает на карте все входы в пещеры',
    description: 'На обороте список: хлеб, спички, не ходить налево.', hint: 'Хижина в скалистой пустоши',
  },
  {
    id: 'wolfCharm', name: 'Волчий оберег', effect: 'Хищники замечают тебя вдвое позже',
    description: 'Пахнет волком. Волкам неловко.', hint: 'Скит в дремучей чаще',
  },
  {
    id: 'swiftBoots', name: 'Сапоги-скороходы', effect: 'Ходишь на 10% быстрее и мягче падаешь',
    description: 'Не семь вёрст, но шаг бодрый.', hint: 'Приют в горах',
  },
  {
    id: 'amber', name: 'Живой янтарь', effect: 'Раны заживают вдвое быстрее',
    description: 'Тёплый, будто внутри маленькое солнце.', hint: 'Дом травницы',
  },
  {
    id: 'springFlask', name: 'Родниковая фляга', effect: 'Пить хочется на треть реже',
    description: 'Вода в ней почему-то всегда холодная.', hint: 'Рыбацкая изба у озёр',
  },
  {
    id: 'owlFeather', name: 'Перо филина', effect: 'Силы возвращаются в полтора раза быстрее',
    description: 'Лёгкое. И тебе с ним легче.', hint: 'На одной из смотровых вышек',
  },
  {
    id: 'bearClaw', name: 'Медвежий коготь', effect: 'Удары и выстрелы по зверям сильнее на треть',
    description: 'Медведь отдал не сам, но спорить не стал.', hint: 'На одной из охотничьих засидок',
  },
  {
    id: 'catEye', name: 'Кошачий глаз', effect: 'Видишь в темноте вдвое дальше',
    description: 'Камень с полоской. Иногда моргает.', hint: 'Тайник старателя в пещерах',
  },
  {
    id: 'heartOfMountain', name: 'Сердце горы', effect: 'Силы тратятся вдвое медленнее',
    description: 'Тёплый кристалл. Бьётся раз в минуту.', hint: 'Самая глубокая пещера',
  },
];

export const artifact = (id: ArtifactId): Artifact => ARTIFACTS.find((a) => a.id === id)!;
