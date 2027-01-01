import { SAWS } from '../../data/tools.ts';
import { GREETINGS, PROLOGUE, type HeroEvent } from '../../data/voices.ts';
import type { AnimalId } from '../../data/animals.ts';
import type { PlaceKind } from '../../data/places.ts';
import { NEIGHBOURS, type NeighbourId } from '../../data/neighbours.ts';
import { ZONE } from '../../data/zones.ts';
import { clock } from '../core/clock.ts';
import { pick, randomRange } from '../core/math.ts';
import { warmUpSpeech } from '../core/speech.ts';
import { groundHeight } from '../world/terrain.ts';
import { cave } from './caves.ts';
import { daylight } from './daylight.ts';
import { player } from './player.ts';
import { quad } from './quad.ts';
import { rest } from './sleep.ts';
import { isRifleInHands, isSawInHands, session } from './session.ts';
import { heroSays, isSpeaking, isVoiceOn, say, silence } from './voice.ts';
import type { ShopItem } from './economy.ts';

/** Герой смотрит по сторонам и думает вслух. События, которые видно со стороны, замечаем здесь. */

export const SEEING: Record<AnimalId, HeroEvent> = {
  hare: 'seeHare', hedgehog: 'seeHedgehog', squirrel: 'seeSquirrel', fox: 'seeFox', deer: 'seeDeer', boar: 'seeBoar',
  frog: 'seeFrog', duck: 'seeDuck', beaver: 'seeBeaver', wolf: 'seeWolf', bear: 'seeBear', moose: 'seeMoose',
  whiteWolf: 'legendNear', oldBear: 'legendNear', ironBoar: 'legendNear', moonMoose: 'legendNear', fireFox: 'legendNear',
};

export const ZONE_LINES: Partial<Record<number, HeroEvent>> = {
  [ZONE.pines]: 'zonePines', [ZONE.swamp]: 'zoneSwamp', [ZONE.oaks]: 'zoneOaks', [ZONE.north]: 'zoneNorth',
  [ZONE.giants]: 'zoneGiants', [ZONE.grandpa]: 'zoneGrandpa', [ZONE.mountains]: 'zoneMountains', [ZONE.rocks]: 'zoneRocks',
  [ZONE.lakes]: 'zoneLakes', [ZONE.thicket]: 'zoneThicket',
};

export const PLACE_LINES: Record<PlaceKind, HeroEvent> = {
  cabin: 'cabin', tower: 'tower', stand: 'stand', shipyard: 'shipyard', cave: 'caveMouth',
};

export const HALL_LINES: Partial<Record<string, HeroEvent>> = {
  great: 'caveGreat', lake: 'caveLake', crystal: 'caveCrystal', nest: 'caveNest',
};

/** Что герой говорит о покупке. null: мелочь, пусть говорит Степаныч. */
export function purchaseLine(item: ShopItem): HeroEvent | null {
  switch (item.kind) {
    case 'saw': return item.level === 1 ? 'buySaw' : item.level === SAWS.length ? 'buySawBest' : 'buySawBetter';
    case 'axe': return 'buyAxe';
    case 'bag': return 'buyBag';
    case 'rod': return 'buyRod';
    case 'dog': return 'buyDog';
    case 'clothes': return 'buyClothes';
    case 'supply': return null;
    case 'gear':
      if (item.id === 'rifle') return 'buyRifle';
      if (item.id === 'wheelbarrow') return 'buyCart';
      return item.id === 'quad' ? 'buyQuad' : null;
  }
}

/** На каком расстоянии сосед окликает прохожего, м. */
const HAIL = { near: 3.4, far: 8.5, rest: 170 };
const hailedAt = new Map<NeighbourId, number>();

let story: number[] = [];
let untilLook = 0;
let untilThought = 14;
let untilWarmUp = 6;
let wasNight = false;
let wasInCave = false;

export function resetHeroTalk(): void {
  hailedAt.clear();
  story = [];
  untilThought = 14;
}

/** Самое начало новой игры: короткий пролог. */
export function beginStory(): void {
  if (session.save.stats.seconds < 2 && !session.save.stats.trees && isVoiceOn()) story = PROLOGUE.map((_, i) => i);
}

export function updateHeroTalk(dt: number): void {
  untilLook -= dt;
  if (untilLook > 0) return;
  untilLook = 0.4;
  if (!isVoiceOn()) return;
  untilWarmUp -= 0.4;
  if (untilWarmUp < 0) {
    untilWarmUp = 1.5;
    warmUpSpeech();
  }
  if (story.length) {
    if (silence() > 0.9 && clock.time > 1.6) say(`hero-prologue-${story.shift()}`);
    return;
  }
  noticeNight();
  noticeSurroundings();
  hailNeighbours();
  think();
}

function noticeNight(): void {
  const night = daylight.night > 0.35;
  if (night && !wasNight && !cave.inside && !rest.kind) heroSays('night');
  wasNight = night;
}

function noticeSurroundings(): void {
  const { save } = session;
  if (cave.inside && cave.deep && !wasInCave) heroSays('caveInside');
  wasInCave = cave.inside && cave.deep;
  if (isSawInHands() && save.fuel <= 0) heroSays('noFuel');
  else if (!isRifleInHands() && !isSawInHands() && save.sharpness < 14) heroSays('bluntAxe');
}

function hailNeighbours(): void {
  if (quad.riding || cave.inside) return;
  for (const { id, x, z } of NEIGHBOURS) {
    const distance = Math.hypot(player.x - x, player.z - z);
    if (distance > HAIL.far || distance < HAIL.near || clock.time - (hailedAt.get(id) ?? -1e4) < HAIL.rest) continue;
    if (isSpeaking() || silence() < 6) return;
    const index = GREETINGS[id].indexOf(pick(GREETINGS[id]));
    if (say(`${id}-hello-${index}`, { priority: 1, place: { x, y: groundHeight(x, z) + 1.6, z }, echo: 0.12 })) hailedAt.set(id, clock.time);
    return;
  }
}

/** В тишине в голову лезут мысли. */
function think(): void {
  untilThought -= 0.4;
  if (untilThought > 0 || silence() < 35 || rest.kind) return;
  untilThought = randomRange(80, 170);
  heroSays('thoughts');
}

