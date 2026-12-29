import { SP } from './species.ts';
import { ZONE } from './zones.ts';

/** Живой лес: когда вырубка становится пустошью, как растут саженцы и что из них выходит. */

/** Лес делится на участки такой ширины, м. У каждого своё здоровье. */
export const PLOT_SIZE = 44;
/** На участке должно быть хотя бы столько деревьев, чтобы он мог стать пустошью. */
export const PLOT_MIN_TREES = 5;
/** Доля живых деревьев, при которой лес начинает редеть и при которой он уже пустошь. */
export const THIN = 0.7;
export const WASTE = 0.4;

/** Через сколько суток пень сам прорастёт: в живом лесу и на пустоши. */
export const REGROW_DAYS = { forest: 1.6, waste: 6 };
/** Сколько летних суток растёт посаженное дерево. */
export const SAPLING_DAYS = 1.2;
/** Сколько живого дерева стоит саженец, когда считаем здоровье участка. */
export const SAPLING_WORTH = 0.6;

/** Вероятность найти саженец под сваленным деревом. */
export const SEED_CHANCE = 0.35;
/** Вероятность, что из саженца вырастет редкая порода, и самая редкая. */
export const RARE_CHANCE = 0.26;
export const MOON_CHANCE = 0.09;

/** Каждая пустошь сбивает цену, каждое выращенное дерево немного её поднимает. */
export const WASTE_PRICE = 0.05;
export const GROWN_PRICE = 0.006;
export const PRICE_LIMITS = { min: 0.6, max: 1.25 };

/** Редкие породы, которые могут прижиться в каждом лесу. */
export const RARE_SPECIES: Record<number, number[]> = {
  [ZONE.meadow]: [SP.maple, SP.ash],
  [ZONE.pines]: [SP.larch, SP.cedar],
  [ZONE.swamp]: [SP.maple, SP.ash],
  [ZONE.oaks]: [SP.oak, SP.cedar],
  [ZONE.north]: [SP.cedar],
  [ZONE.giants]: [SP.sequoia],
  [ZONE.grandpa]: [SP.oak],
  [ZONE.mountains]: [SP.cedar, SP.larch],
  [ZONE.rocks]: [SP.larch, SP.cedar],
  [ZONE.lakes]: [SP.maple, SP.oak],
  [ZONE.thicket]: [SP.oak, SP.cedar],
};
