import { ZONE, ZONES } from '../../data/zones.ts';
import { showBanner, showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { later } from '../core/clock.ts';
import { randomRange } from '../core/math.ts';
import { zoneAt } from '../world/terrain.ts';
import { daylight } from './daylight.ts';
import { player } from './player.ts';
import { commit, session } from './session.ts';

/** В каком лесу сейчас игрок. */
export const currentZone = { index: 0 };

let timeInNewZone = 0;
let untilAmbient = 4;

export function updateZone(dt: number): void {
  const zone = zoneAt(player.x, player.z);
  if (zone === currentZone.index) timeInNewZone = 0;
  else {
    // Небольшая задержка, чтобы на границе надписи не мелькали.
    timeInNewZone += dt;
    if (timeInNewZone > 0.6) enterZone(zone);
  }

  untilAmbient -= dt;
  if (untilAmbient < 0) {
    untilAmbient = randomRange(3, 9);
    if (Math.hypot(player.x, player.z) < 15) return;
    if (daylight.night > 0.6) sounds.owl();
    else if (currentZone.index === ZONE.swamp) sounds.frog();
    else sounds.bird();
  }
}

function enterZone(zone: number): void {
  const { save } = session;
  currentZone.index = zone;
  timeInNewZone = 0;
  if (save.seenZones[zone]) showToast(ZONES[zone]!.name);
  else {
    save.seenZones[zone] = true;
    showBanner(ZONES[zone]!.name);
    showToast('Новые породы отмечены в журнале', 'good');
    sounds.find();
    commit();
  }
  if (zone === ZONE.grandpa && !save.finished && save.saw < 3) {
    later(1.8, () => showToast('Дед-Дуб: «Кхе-кхе. Кто там топчет мои корни?»', 'good'));
  }
}
