/** Числа и слова для показа игроку. */

export const euro = (value: number): string => `${Math.round(value).toLocaleString('ru-RU')} €`;

export const decimal = (value: number): string =>
  (Math.round(value * 10) / 10).toLocaleString('ru-RU');

export const cssColor = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

export function playTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} мин` : `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
}
