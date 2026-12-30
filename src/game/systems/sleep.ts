import { Vector3 } from 'three';
import { SLEEP } from '../../data/survival.ts';
import { showBlackout, showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { approach } from '../core/math.ts';
import { beds, type Bed } from '../world/forestBuildings.ts';
import { returnAnimalsHome } from './animals.ts';
import { isOutOfReach, shelter } from './buildings.ts';
import { daylight } from './daylight.ts';
import { distanceToFire } from './fires.ts';
import { player } from './player.ts';
import { quad } from './quad.ts';
import { commit, session } from './session.ts';
import { change, isSurvivalOn } from './survival.ts';
import { later } from '../core/clock.ts';
import { heroSays } from './voice.ts';

/** Сон: лесоруб ложится, экран гаснет, время идёт, и он встаёт отдохнувшим. */

type Kind = 'bed' | 'bag' | 'floor';

export const rest = {
  kind: null as Kind | null,
  /** Секунды с того момента, как лёг. */
  time: 0,
  /** Насколько уже лежит, 0…1: по нему опускается камера. */
  lying: 0,
  /** Где голова. */
  head: new Vector3(),
};

/** Когда гаснет экран, когда проходит ночь, когда пора вставать, с. */
const TIMELINE = { dark: 1.1, morning: 2.6, rise: 3.6, end: 4.5 };

/** Лечь можно ночью или когда уже устал. */
export const canSleep = (): boolean =>
  !quad.riding && !rest.kind && (daylight.night > 0.3 || (isSurvivalOn() && session.save.vitals.sleep < SLEEP.tired));

export const sleepLabel = (): string => (daylight.night > 0.3 ? 'Лечь спать до утра' : 'Вздремнуть');

/** Спальник стелем там, где безопасно: у огня, под крышей или на вышке. */
export const canUseBag = (): boolean =>
  Boolean(session.save.gear.sleepingBag) && canSleep() && (distanceToFire() < 5 || shelter.roofed || isOutOfReach());

export function sleepInBed({ part }: Bed): void {
  rest.head.set(-0.55, part.half.y + 0.28, 0).applyQuaternion(part.homeTurn).add(part.home);
  lieDown('bed');
}

export function sleepInBag(): void {
  rest.head.set(player.x, player.y + 0.35, player.z);
  lieDown('bag');
}

/** Не спал слишком долго: ноги подкосились сами. */
export function dropAsleep(): void {
  if (rest.kind) return;
  quad.riding = false;
  rest.head.set(player.x, player.y + 0.3, player.z);
  lieDown('floor');
  showToast('Глаза закрылись сами…', 'warn');
}

function lieDown(kind: Kind): void {
  rest.kind = kind;
  rest.time = 0;
  Object.assign(player, { velocityX: 0, velocityZ: 0, knockX: 0, knockZ: 0, speed: 0, sprinting: false });
  sounds.yawn();
}

export function updateSleep(dt: number): void {
  if (!rest.kind) {
    rest.lying = 0;
    return;
  }
  const before = rest.time;
  rest.time += dt;
  const passed = (moment: number): boolean => before < moment && rest.time >= moment;
  rest.lying = approach(rest.lying, rest.time < TIMELINE.rise ? 1 : 0, 3.4, dt);
  if (passed(TIMELINE.dark)) {
    showBlackout(rest.kind === 'floor' ? 'Zzz…' : daylight.night > 0.3 ? 'Спокойной ночи' : 'Тихий час', true);
    sounds.snore();
  }
  if (passed(TIMELINE.morning)) wakeUp(rest.kind);
  if (rest.time >= TIMELINE.end) rest.kind = null;
}

function wakeUp(kind: Kind): void {
  const { save } = session;
  const night = daylight.night > 0.3 && kind !== 'floor';
  returnAnimalsHome();
  if (night) {
    if (save.dayTime > 0.5) save.days++;
    save.dayTime = 0.03;
  } else {
    save.dayTime += kind === 'floor' ? 0.12 : 0.16;
    if (save.dayTime >= 1) {
      save.dayTime -= 1;
      save.days++;
    }
  }
  if (isSurvivalOn()) {
    const { vitals } = save;
    if (kind === 'floor') {
      vitals.sleep = 40;
      change('warmth', -25);
      change('health', -8);
      showToast('Проснулся на земле. Спина против таких ночёвок', 'warn');
    } else {
      vitals.sleep = night ? Math.max(vitals.sleep, SLEEP[kind]) : Math.min(100, vitals.sleep + SLEEP.nap);
      change('health', night ? 45 : 15);
      change('stamina', 100);
      change('warmth', 100);
      change('food', night ? -14 : -5);
      change('water', night ? -16 : -6);
      showToast(night ? 'Доброе утро! Выспался, силы вернулись' : 'Подремал и посвежел', 'good');
    }
  }
  later(2.4, () => heroSays(kind === 'floor' ? 'sleptOnGround' : 'slept'));
  commit();
}

/** Ближайшая кровать, про которую игрок знает: для подсказки вечером. */
export function nearestKnownBed(isKnown: (bed: Bed) => boolean): Bed {
  return beds.filter(isKnown).reduce((best, bed) => {
    const distance = (b: Bed): number => Math.hypot(b.part.home.x - player.x, b.part.home.z - player.z);
    return distance(bed) < distance(best) ? bed : best;
  });
}

export function resetSleep(): void {
  rest.kind = null;
  rest.lying = 0;
}
