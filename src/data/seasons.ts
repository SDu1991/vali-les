/** Времена года. Меняй числа здесь, чтобы настроить, чем зима отличается от лета. */

export interface Season {
  id: 'summer' | 'autumn' | 'winter' | 'spring';
  name: string;
  /** Что показать игроку, когда сезон наступил. */
  news: string;
  /** Множитель твёрдости: на морозе древесина хрупкая и колется легче. */
  hardness: number;
  /** Во сколько раз ствол должен быть толще соседа, чтобы свалить его. */
  dominoRatio: number;
  /** Множитель цены на приёмке. */
  price: number;
  /** Как быстро растут саженцы. */
  growth: number;
  /** Насколько холоднее обычного, 0…100. */
  chill: number;
  /** Сносит ли река брёвна к приёмке. */
  rafting: boolean;
}

/** Порядок сезонов: новая игра начинается летом. */
export const SEASONS: Season[] = [
  {
    id: 'summer', name: 'Лето', news: 'Лето. Саженцы растут быстро, лес густеет',
    hardness: 1, dominoRatio: 1.6, price: 1, growth: 1, chill: 0, rafting: false,
  },
  {
    id: 'autumn', name: 'Осень', news: 'Осень. Все запасаются на зиму, древесина дороже',
    hardness: 1, dominoRatio: 1.6, price: 1.15, growth: 0.7, chill: 8, rafting: false,
  },
  {
    id: 'winter', name: 'Зима', news: 'Зима. Деревья хрупкие: рубить легче, домино длиннее, но ствол может треснуть',
    hardness: 0.72, dominoRatio: 1.25, price: 1.1, growth: 0.25, chill: 24, rafting: false,
  },
  {
    id: 'spring', name: 'Весна', news: 'Весна, половодье! Бревно, упавшее в реку, само уплывёт на приёмку',
    hardness: 1, dominoRatio: 1.6, price: 1, growth: 1.5, chill: 6, rafting: true,
  },
];

/** Сколько игровых суток длится сезон. Сутки идут 11 минут. */
export const SEASON_DAYS = 2;

/** Вероятность, что в мороз ствол треснет от удара о землю. */
export const FROST_CRACK_CHANCE = 0.35;
/** Премия за бревно, доплывшее по реке. */
export const RAFT_BONUS = 1.15;
