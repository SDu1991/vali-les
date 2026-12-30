import { ZONE, ZONES } from '../../data/zones.ts';
import { showBanner, showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { later } from '../core/clock.ts';
import { zoneAt } from '../world/terrain.ts';
import { player } from './player.ts';
import { commit, session } from './session.ts';
import { GRANDPA_HELLO } from '../../data/phrases.ts';
import { grandpaTree } from '../world/forest.ts';
import { ZONE_LINES } from './heroTalk.ts';
import { heroSays, say } from './voice.ts';

/** В каком лесу сейчас игрок. */
export const currentZone = { index: 0 };

let timeInNewZone = 0;

export function updateZone(dt: number): void {
  const zone = zoneAt(player.x, player.z);
  if (zone === currentZone.index) timeInNewZone = 0;
  else {
    // Небольшая задержка, чтобы на границе надписи не мелькали.
    timeInNewZone += dt;
    if (timeInNewZone > 0.6) enterZone(zone);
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
    const words = ZONE_LINES[zone];
    if (words) later(1.2, () => heroSays(words));
    commit();
  }
  if (zone === ZONE.grandpa && !save.finished && save.saw < 3) {
    later(1.8, () => {
      const place = { x: grandpaTree.x, y: grandpaTree.y + 3, z: grandpaTree.z };
      if (!say('grandpa-hello-0', { place, echo: 0.5 })) showToast(`Дед-Дуб: «${GRANDPA_HELLO}»`, 'good');
    });
  }
}
