import type { ClothesId } from './clothes.ts';
import type { SupplyId } from './survival.ts';

/** Что лежит в лесных сундуках и шкафах. */

interface LootItem {
  id: SupplyId;
  count: [min: number, max: number];
  /** Насколько часто попадается относительно других. */
  weight: number;
}

export interface LootTable {
  /** Сколько разных вещей. */
  rolls: number;
  items: LootItem[];
  /** Вероятность денег и сколько их, €. */
  moneyChance: number;
  money: [min: number, max: number];
  clothesChance: number;
  clothes: ClothesId[];
}

const item = (id: SupplyId, weight: number, min = 1, max = min): LootItem => ({ id, weight, count: [min, max] });

export const LOOT = {
  chest: {
    rolls: 2, moneyChance: 0.75, money: [15, 60], clothesChance: 0, clothes: [],
    items: [item('bandage', 3, 1, 2), item('matches', 2, 2, 4), item('coal', 2), item('stew', 2), item('medkit', 1), item('cartridges', 1.5, 2, 4)],
  },
  minerChest: {
    rolls: 3, moneyChance: 1, money: [40, 140], clothesChance: 0.4, clothes: ['helmet', 'bracers', 'leather'],
    items: [item('matches', 3, 3, 6), item('stick', 2, 3, 5), item('medkit', 2), item('cartridges', 2, 3, 6), item('stew', 2, 1, 2)],
  },
  cupboard: {
    rolls: 2, moneyChance: 0.15, money: [3, 12],
    clothesChance: 0.5, clothes: ['ushanka', 'gloves', 'mittens', 'bracers'],
    items: [item('bread', 3, 1, 2), item('stew', 2), item('berries', 1, 3, 5), item('mushrooms', 2, 2, 3), item('matches', 1, 2, 3)],
  },
  lookoutBox: {
    rolls: 2, moneyChance: 0.5, money: [20, 80], clothesChance: 0.35, clothes: ['helmet', 'bracers'],
    items: [item('medkit', 1), item('bandage', 3, 1, 2), item('stew', 2), item('matches', 2, 3, 5), item('cartridges', 2, 2, 5)],
  },
  hunterBox: {
    rolls: 2, moneyChance: 0.3, money: [10, 40], clothesChance: 0.5, clothes: ['furHat', 'camo'],
    items: [item('cartridges', 7, 3, 6), item('friedMeat', 2, 1, 2), item('bandage', 2), item('stick', 2, 3, 5), item('bread', 1)],
  },
} satisfies Record<string, LootTable>;

/** Через сколько дней в пустом сундуке снова что-то появится. */
export const RESTOCK_DAYS = 3;
