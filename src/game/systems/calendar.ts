import { SEASONS, SEASON_DAYS, type Season } from '../../data/seasons.ts';
import { showBanner, showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { approach } from '../core/math.ts';
import { seasonLook } from '../models/materials.ts';
import { session } from './session.ts';
import { heroSays } from './voice.ts';

/** Календарь: сутки складываются в сезоны, а сезон меняет вид леса и правила рубки. */

/** Сколько суток прошло с начала игры, с долями. */
export const today = (): number => session.save.days + session.save.dayTime;

const seasonIndex = (): number => Math.floor(session.save.days / SEASON_DAYS) % SEASONS.length;
export const currentSeason = (): Season => SEASONS[seasonIndex()]!;

/** Сколько суток осталось до следующего сезона, считая сегодняшние. */
export const daysLeft = (): number => SEASON_DAYS - (session.save.days % SEASON_DAYS);
export const nextSeason = (): Season => SEASONS[(seasonIndex() + 1) % SEASONS.length]!;

let shown: Season | null = null;

/** Снег и золото листвы появляются постепенно, а не щелчком. */
export function updateCalendar(dt: number, playing: boolean): void {
  const season = currentSeason();
  const rate = shown === null ? 1 / Math.max(dt, 1e-3) : 0.12;
  seasonLook.uSnow.value = approach(seasonLook.uSnow.value, season.id === 'winter' ? 1 : 0, rate, dt);
  seasonLook.uAutumn.value = approach(seasonLook.uAutumn.value, season.id === 'autumn' ? 1 : 0, rate, dt);
  if (shown === season) return;
  // При загрузке игры сезон уже идёт, объявлять его не нужно.
  if (shown && playing) {
    showBanner(season.name);
    showToast(season.news, 'good');
    heroSays(season.id);
    sounds.find();
  }
  shown = season;
}

/** Новая игра: сезон сразу такой, какой нужно. */
export function resetCalendar(): void {
  shown = null;
}
