import { HERO_LINES, voiceLine, type HeroEvent, type VoiceLine } from '../../data/voices.ts';
import { useGameStore } from '../../store/gameStore.ts';
import { audioContext, endDucking, playSpeech, type Place } from '../core/audio.ts';
import { clock } from '../core/clock.ts';
import { loadSpeech } from '../core/speech.ts';
import { cave } from './caves.ts';
import { session } from './session.ts';

/**
 * Озвучка: кто и когда говорит. Одновременно звучит одна реплика. Опасность перебивает
 * остальное, важное ждёт своей очереди, а мелочи просто пропускаются.
 */

/** 0 мысли, 1 замечания, 2 важное, 3 опасность. */
type Priority = 0 | 1 | 2 | 3;

interface SayOptions {
  priority?: Priority;
  /** Где стоит говорящий. null: голос прямо у игрока. */
  place?: Place | null;
  /** Сколько лесного эха. */
  echo?: number;
}

interface Speaking {
  line: VoiceLine;
  priority: Priority;
  stop: () => void;
}

let speaking: Speaking | null = null;
let queue: { id: string; options: SayOptions; until: number }[] = [];
let endedAt = -60;
let timer = 0;

export const isVoiceOn = (): boolean => session.save.voice;
export const isSpeaking = (): boolean => speaking !== null;
/** Сколько секунд все молчат. */
export const silence = (): number => (speaking ? 0 : performance.now() / 1000 - endedAt);

/** Важное ждёт в очереди не дольше, с: потом фраза уже не к месту. */
const PATIENCE = 14;

/** Говорит реплику по её имени. false: озвучка выключена или сейчас не до того. */
export function say(id: string, options: SayOptions = {}): boolean {
  const line = voiceLine(id);
  if (!isVoiceOn() || !line) return false;
  const { priority = 2 } = options;
  if (speaking && !(priority === 3 && speaking.priority < 3)) {
    if (priority < 2 || queue.length > 5) return false;
    queue.push({ id, options, until: performance.now() / 1000 + PATIENCE + queue.length * 6 });
    return true;
  }
  if (speaking) cut();
  void start(line, priority, options);
  return true;
}

async function start(line: VoiceLine, priority: Priority, { place = null, echo = 0.04 }: SayOptions): Promise<void> {
  const mine: Speaking = { line, priority, stop: () => {} };
  speaking = mine;
  const context = audioContext();
  const buffer = context && (await loadSpeech(context, line).catch(() => null));
  if (speaking !== mine) return; // Пока загружалось, перебили.
  // Без звука субтитры висят столько, сколько нужно на чтение.
  let seconds = 1.2 + line.text.length * 0.065;
  if (buffer) {
    seconds = buffer.duration;
    // Герой в пещере отзывается эхом от стен.
    mine.stop = playSpeech(buffer, place, line.who !== 'hero' ? echo : cave.inside ? 0.4 : priority === 3 ? 0.14 : 0.04, 4.0);
  }
  useGameStore.setState({ subtitle: { who: line.who, text: line.text } });
  timer = window.setTimeout(finish, seconds * 1000);
}

function finish(): void {
  speaking = null;
  endedAt = performance.now() / 1000;
  useGameStore.setState({ subtitle: null });
  endDucking();
  const now = performance.now() / 1000;
  queue = queue.filter((item) => item.until > now);
  const next = queue.shift();
  if (next) window.setTimeout(() => !speaking && say(next.id, next.options), 350);
}

function cut(): void {
  clearTimeout(timer);
  speaking?.stop();
  speaking = null;
  useGameStore.setState({ subtitle: null });
}

/** Все замолкают: пауза, новое окно или озвучку выключили. */
export function hush(): void {
  queue = [];
  if (!speaking) return;
  cut();
  endDucking();
  endedAt = performance.now() / 1000;
}

/** Собеседник замолкает, когда окно закрыли. Герой свою фразу договаривает. */
export function hushOthers(): void {
  if (speaking && speaking.line.who !== 'hero') hush();
}

/* ---------- Фразы героя ---------- */

interface Rule {
  priority: Priority;
  /** Через сколько секунд герой снова может сказать об этом. */
  rest: number;
  chance: number;
}

const USUAL: Rule = { priority: 1, rest: 260, chance: 1 };
const DANGER: Rule = { priority: 3, rest: 50, chance: 1 };
const NEWS: Rule = { priority: 2, rest: 0, chance: 1 };

const RULES: Partial<Record<HeroEvent, Partial<Rule>>> = {
  wolfAttack: DANGER, guardAngry: DANGER, runFromTree: DANGER, landslide: DANGER, lowHealth: { ...DANGER, rest: 80 },
  treeOnHead: { ...DANGER, rest: 5 }, hurt: { priority: 3, rest: 14, chance: 0.6 }, bleeding: { priority: 2, rest: 60 },
  poisoned: { priority: 2, rest: 40 }, torchOut: { priority: 2, rest: 30 }, noAmmo: { priority: 2, rest: 60 },
  hungry: { priority: 2, rest: 150 }, thirsty: { priority: 2, rest: 150 }, cold: { priority: 2, rest: 130 }, sleepy: { priority: 2, rest: 150 }, exhausted: { rest: 200 },
  seeWolf: { priority: 2, rest: 200 }, seeBear: { priority: 2, rest: 220 }, seeBoar: { priority: 2, rest: 260 },
  beastDown: { rest: 60 }, goodShot: { rest: 60, chance: 0.7 }, chest: { rest: 90, chance: 0.6 },
  domino: { rest: 60 }, bullseye: { rest: 90 }, bigSale: { rest: 200 }, order: { rest: 90 }, bigTree: { rest: 180, chance: 0.6 },
  wormCaught: { rest: 200 }, cooked: { rest: 200 }, torchLit: { rest: 240 }, caveInside: { rest: 200 }, night: { priority: 2, rest: 200 },
  dive: { rest: 120 }, surfaced: { rest: 60 }, noAir: { priority: 3, rest: 30 }, fishCaught: { rest: 90, chance: 0.6 }, fishLost: { rest: 90 },
  dogAlert: { priority: 2, rest: 90, chance: 0.6 }, dogHurt: { priority: 3, rest: 40 }, dogWon: { rest: 80 }, legendNear: { priority: 2, rest: 120 }, legendFight: { priority: 3, rest: 200 },
  thoughts: { priority: 0, rest: 0 },
  ...Object.fromEntries(([
    'fainted', 'slept', 'sleptOnGround', 'winter', 'spring', 'summer', 'autumn', 'zonePines', 'zoneSwamp', 'zoneOaks', 'zoneNorth',
    'zoneGiants', 'zoneGrandpa', 'zoneMountains', 'zoneRocks', 'zoneLakes', 'zoneThicket', 'cabin', 'tower', 'stand', 'shipyard',
    'caveMouth', 'caveDark', 'caveGreat', 'caveLake', 'caveCrystal', 'caveNest', 'wormGood', 'wormBad', 'artifact', 'garment',
    'buySaw', 'buySawBetter', 'buySawBest', 'buyAxe', 'buyRifle', 'buyCart', 'buyQuad', 'buyClothes', 'buyBag', 'firstTree', 'wasteland',
    'buyRod', 'bigFish', 'goldFish', 'buyDog', 'legendDown', 'newSkin',
  ] satisfies HeroEvent[]).map((event) => [event, NEWS])),
};

const saidAt = new Map<HeroEvent, number>();
/** Порядок фраз на каждое событие: как колода карт, повтор только когда прозвучали все. */
const decks = new Map<HeroEvent, number[]>();

function draw(event: HeroEvent): number {
  const last = decks.get(event) ?? [];
  if (!last.length) {
    const count = HERO_LINES[event].length;
    last.push(...Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5));
    decks.set(event, last);
  }
  return last.pop()!;
}

/** Герой замечает событие. Скажет или промолчит, решают правила выше. */
export function heroSays(event: HeroEvent): boolean {
  const { priority, rest, chance } = { ...USUAL, ...RULES[event] };
  if (!isVoiceOn() || clock.time - (saidAt.get(event) ?? -1e4) < rest) return false;
  if (priority < 2 && (speaking || silence() < 7)) return false;
  if (Math.random() > chance) {
    saidAt.set(event, clock.time - rest * 0.6);
    return false;
  }
  if (!say(`hero-${event}-${draw(event)}`, { priority })) return false;
  saidAt.set(event, clock.time);
  return true;
}

export function resetVoice(): void {
  hush();
  endedAt = -60;
  saidAt.clear();
}
