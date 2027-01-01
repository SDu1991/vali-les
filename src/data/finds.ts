import { SP } from './species.ts';

/** Находки, которые иногда выпадают из сваленных деревьев. */
export interface Find {
  name: string;
  price: number;
  description: string;
  color: number;
  /** Если задано, находка попадается только в этой породе. */
  species?: number;
  /** Водится не в деревьях, а в пещерах или на дне. */
  place?: 'cave' | 'water';
}

export const FINDS: Find[] = [
  { name: 'Подкова', price: 25, color: 0xaab4b8, description: 'Вросла в ствол. На удачу.' },
  { name: 'Дупло с мёдом', price: 40, color: 0xffb52e, description: 'Пчёлы были против.' },
  { name: 'Сорочий клад', price: 90, color: 0xdfe6ea, species: SP.birch, description: 'Ложки, пуговицы, одна серьга.' },
  { name: 'Янтарь с мухой', price: 110, color: 0xf0901a, species: SP.pine, description: 'Муха не пострадала. Ей было всё равно.' },
  { name: 'Старинная монета', price: 140, color: 0xd8b04a, description: 'Кто-то копил ещё до тебя.' },
  { name: 'Шишка-великан', price: 180, color: 0x8a5a30, species: SP.cedar, description: 'Белки в трауре.' },
  { name: 'Топор прадеда', price: 260, color: 0x9fb0b8, species: SP.oak, description: 'Застрял тут лет сто назад.' },
  { name: 'Болотный изумруд', price: 700, color: 0x2fd07a, species: SP.bogOak, description: 'Зелёный, как взгляд кикиморы.' },
  { name: 'Хрустальный червь', price: 120, color: 0xffb0e0, place: 'cave', description: 'Звенит, если потрясти. Не любит, когда трясут.' },
  { name: 'Речная жемчужина', price: 65, color: 0xfff1f6, place: 'water', description: 'Моллюск годами злился на песчинку.' },
  { name: 'Чёрная жемчужина', price: 420, color: 0x4a4560, place: 'water', description: 'Вокруг неё и вода темнее.' },
];

/** Вероятность находки в одном дереве. */
export const FIND_CHANCE = 0.13;
