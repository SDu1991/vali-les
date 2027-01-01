import type { SaveData } from '../store/save.ts';
import { ZONE } from './zones.ts';

/**
 * Облики лесоруба. Чтобы добавить новый, допиши его сюда: он сам появится в журнале.
 * Одежда надевается поверх облика и на характеристики облик не влияет.
 */

export type SkinId = 'lumberjack' | 'fisherman' | 'ranger' | 'polar' | 'hermit' | 'legend';

export interface Skin {
  id: SkinId;
  name: string;
  description: string;
  shirt: { base: number; second: number; thread: number; cuff: number; pattern: 'plaid' | 'plain' | 'spots' };
  pants: number;
  /** Подтяжки или ремень. */
  straps: number;
  hair: number;
  beard: 'none' | 'short' | 'long' | 'moustache';
  /** Своя шапка облика. Купленная шапка надевается вместо неё. */
  hat?: 'cap' | 'souwester' | 'hood' | 'ranger' | 'crown';
  /** Как открыть. Без условия облик доступен сразу. */
  unlock?: { hint: string; done: (save: SaveData) => boolean };
}

export const SKINS: Skin[] = [
  {
    id: 'lumberjack', name: 'Лесоруб', description: 'Красная клетка, подтяжки и борода, в которой однажды нашли щепку.',
    shirt: { base: 0xe2675c, second: 0xa83f3a, thread: 0xffd9c4, cuff: 0xd9574a, pattern: 'plaid' }, pants: 0x55708f, straps: 0x6b4a35, hair: 0x7a4a2c, beard: 'short', hat: 'cap',
  },
  {
    id: 'fisherman', name: 'Рыбак', description: 'Тельняшка, зюйдвестка и взгляд человека, который видел того самого сома.',
    shirt: { base: 0x3f6f94, second: 0xe9f1f5, thread: 0x2c5573, cuff: 0x2c5573, pattern: 'plaid' }, pants: 0x4d5a5f, straps: 0xe3b54e, hair: 0xb5653a, beard: 'moustache', hat: 'souwester',
    unlock: { hint: 'Поймай 10 рыб', done: (save) => save.stats.fish >= 10 },
  },
  {
    id: 'ranger', name: 'Егерь', description: 'Форма охотника на легенды. Молчит, потому что и так всё ясно.',
    shirt: { base: 0x6c8a55, second: 0x4d6b46, thread: 0xa9bd82, cuff: 0x4d6b46, pattern: 'plain' }, pants: 0x5d5342, straps: 0x3c2f26, hair: 0x3a322c, beard: 'moustache', hat: 'ranger',
    unlock: { hint: 'Победи легендарного зверя', done: (save) => Object.keys(save.legendsDown).length > 0 },
  },
  {
    id: 'polar', name: 'Полярник', description: 'Капюшон с мехом и румянец на обе щеки. Чай пьёт кипящим.',
    shirt: { base: 0x4f8fc4, second: 0x3a6f9f, thread: 0xe9f4ff, cuff: 0xfaf1df, pattern: 'plain' }, pants: 0x34495e, straps: 0xff9d6b, hair: 0xe0b070, beard: 'short', hat: 'hood',
    unlock: { hint: 'Дойди до Белого севера и проживи 5 суток', done: (save) => Boolean(save.seenZones[ZONE.north]) && save.days >= 5 },
  },
  {
    id: 'hermit', name: 'Отшельник', description: 'Борода выросла сама. Имя забыл, но лес помнит.',
    shirt: { base: 0x8a7a5c, second: 0x6d6048, thread: 0xa8b06a, cuff: 0x5f7a4a, pattern: 'spots' }, pants: 0x5a5140, straps: 0x8fa35a, hair: 0xe9e6de, beard: 'long',
    unlock: { hint: 'Свали 100 деревьев', done: (save) => save.stats.trees >= 100 },
  },
  {
    id: 'legend', name: 'Легенда леса', description: 'Венок из листьев Деда-Дуба. Носить с достоинством.',
    shirt: { base: 0x3e5a46, second: 0xd8b04a, thread: 0xffe9a8, cuff: 0xd8b04a, pattern: 'plaid' }, pants: 0x3a3a44, straps: 0xd8b04a, hair: 0x5a4636, beard: 'long', hat: 'crown',
    unlock: { hint: 'Пройди историю Деда-Дуба', done: (save) => save.finished },
  },
];

export const skin = (id: SkinId): Skin => SKINS.find((s) => s.id === id) ?? SKINS[0]!;
export const isSkinOpen = (id: SkinId, save: SaveData): boolean => skin(id).unlock?.done(save) ?? true;
