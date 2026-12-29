import { ZONE } from '../../data/zones.ts';
import { audioContext, moveListener, output, playSample, sounds, type Place } from '../core/audio.ts';
import { TAU, approach, randomRange, smoothstep } from '../core/math.ts';
import { getSample } from '../core/samples.ts';
import { groundHeight, waterDepth, waterLevelAt } from '../world/terrain.ts';
import { animals } from './animals.ts';
import { cave } from './caves.ts';
import { daylight } from './daylight.ts';
import { fireStrength, nearestFire } from './fires.ts';
import { lookDirection, player } from './player.ts';
import { session } from './session.ts';
import { hands } from './toolUse.ts';
import { currentZone } from './zones.ts';

/**
 * Голос леса. Есть постоянные слои (хор птиц, ветер, сверчки, вода, костёр)
 * и отдельные звуки, которые случайно раздаются вокруг: птица, дятел, ветка, сова.
 */

/** Сколько секунд один кусок записи перетекает в следующий: шва не слышно. */
const CROSSFADE = 2.2;

/** Общая громкость фона относительно ударов и шагов. */
const LOUDNESS = 1.7;

/** Бесконечный слой из короткой записи. */
class Layer {
  /** Желаемая громкость, к ней звук идёт плавно. */
  target = 0;
  private level = 0;
  private nextStart = 0;
  private readonly name: string;
  private readonly highpass: number;
  private gain: GainNode | null = null;
  private panner: PannerNode | null = null;
  private readonly spatial: boolean;

  constructor(name: string, options: { highpass?: number; spatial?: boolean } = {}) {
    this.name = name;
    this.highpass = options.highpass ?? 20;
    this.spatial = options.spatial ?? false;
  }

  place({ x, y, z }: Place): void {
    if (!this.panner) return;
    this.panner.positionX.value = x;
    this.panner.positionY.value = y;
    this.panner.positionZ.value = z;
  }

  update(dt: number): void {
    const context = audioContext();
    const buffer = getSample(this.name);
    if (!context || !buffer) return;
    this.gain ??= this.connect(context);
    this.level = approach(this.level, this.target * LOUDNESS, 0.9, dt);
    this.gain.gain.setTargetAtTime(this.level, context.currentTime, 0.1);
    // Тихий слой не играем вовсе, чтобы не тратить силы.
    if (this.level < 0.004 && this.target < 0.004) return;
    if (context.currentTime < this.nextStart) return;

    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: randomRange(0.97, 1.03) });
    const envelope = new GainNode(context, { gain: 0 });
    const now = context.currentTime;
    const length = buffer.duration / source.playbackRate.value;
    envelope.gain.linearRampToValueAtTime(1, now + CROSSFADE);
    envelope.gain.setValueAtTime(1, now + length - CROSSFADE);
    envelope.gain.linearRampToValueAtTime(0, now + length);
    source.connect(envelope).connect(this.gain);
    source.start();
    this.nextStart = now + length - CROSSFADE;
  }

  private connect(context: AudioContext): GainNode {
    const gain = new GainNode(context, { gain: 0 });
    const filter = new BiquadFilterNode(context, { type: 'highpass', frequency: this.highpass });
    gain.connect(filter);
    if (this.spatial) {
      this.panner = new PannerNode(context, { panningModel: 'HRTF', refDistance: 3.5, rolloffFactor: 1.4 });
      filter.connect(this.panner).connect(output(null, 1, 0.12));
    } else {
      filter.connect(output(null, 1, 0));
    }
    return gain;
  }
}

const layers = {
  /** Густой утренний хор. */
  chorus: new Layer('forest-1', { highpass: 700 }),
  /** Лес со своим «воздухом»: редкие птицы и шорохи. */
  woods: new Layer('forest-2', { highpass: 260 }),
  calm: new Layer('forest-5', { highpass: 260 }),
  crickets: new Layer('crickets-1', { highpass: 900 }),
  night: new Layer('crickets-2', { highpass: 400 }),
  wind: new Layer('wind-4', { highpass: 60 }),
  water: new Layer('water_flow-2', { highpass: 120, spatial: true }),
  fire: new Layer('campfire-1', { highpass: 90, spatial: true }),
};

/** Громкость слоёв в каждом лесу: [хор, лес, тишина, ветер]. */
const MIX: Record<number, [chorus: number, woods: number, calm: number, wind: number]> = {
  [ZONE.meadow]: [0.5, 0.12, 0, 0.1],
  [ZONE.pines]: [0.2, 0.3, 0.12, 0.2],
  [ZONE.swamp]: [0.07, 0.06, 0.34, 0.08],
  [ZONE.oaks]: [0.42, 0.22, 0, 0.12],
  [ZONE.north]: [0, 0.02, 0.05, 0.62],
  [ZONE.giants]: [0.14, 0.2, 0.26, 0.16],
  [ZONE.grandpa]: [0.34, 0.14, 0.12, 0.14],
  [ZONE.mountains]: [0.02, 0.05, 0.08, 0.66],
  [ZONE.rocks]: [0.05, 0.08, 0.14, 0.44],
  [ZONE.lakes]: [0.46, 0.18, 0.05, 0.1],
  [ZONE.thicket]: [0.05, 0.14, 0.38, 0.14],
};

/** Точка вокруг игрока, откуда донесётся звук. */
function around(from: number, to: number, height: number): Place {
  const angle = Math.random() * TAU;
  const distance = randomRange(from, to);
  const x = player.x + Math.cos(angle) * distance;
  const z = player.z + Math.sin(angle) * distance;
  return { x, z, y: groundHeight(x, z) + height };
}

let untilCall = 3;
let untilGust = 6;
let untilWaterSearch = 0;
let water: Place | null = null;

export function updateAmbience(dt: number, playing: boolean): void {
  if (!audioContext()) return;
  const look = lookDirection();
  moveListener(player.x, player.y + 1.65, player.z, look.x, look.z);
  setLayers(dt, playing);
  for (const layer of Object.values(layers)) layer.update(dt);
  if (!playing || cave.dark > 0.6) return;

  untilCall -= dt;
  if (untilCall < 0) {
    untilCall = randomRange(3.5, 9);
    forestCall();
  }
  untilGust -= dt;
  if (untilGust < 0) {
    untilGust = randomRange(9, 22);
    // Порыв ветра: гул и шелест листвы с одной стороны.
    playSample(['wind-1', 'wind-2'], { volume: currentZone.index === ZONE.north ? 0.75 : 0.4, highpass: 90, wet: 0.2 });
    const side = around(8, 14, 6);
    for (let i = 0; i < 3; i++) playSample(['leaves-4', 'leaves-5'], { volume: 0.5, rate: 0.7, delay: 0.7 + i * 0.6, place: side, reach: 9 });
  }
}

function setLayers(dt: number, playing: boolean): void {
  const { night } = daylight;
  const [chorus, woods, calm, wind] = MIX[currentZone.index]!;
  const inYard = 1 - 0.55 * (1 - smoothstep(14, 34, Math.hypot(player.x, player.z)));
  // Под рёв пилы птицы замолкают.
  // Под землёй снаружи не слышно ничего.
  const outside = 1 - cave.dark * 0.97;
  const quiet = (hands.saw === 'idle' ? 1 : 0.25) * (playing ? 1 : 0.5) * outside;
  const day = 1 - smoothstep(0.25, 0.85, night);
  // На рассвете поют громче всего.
  const dawn = 1 + 0.5 * (1 - smoothstep(0.03, 0.14, session.save.dayTime));
  layers.chorus.target = chorus * day * dawn * quiet * inYard;
  layers.woods.target = woods * (0.35 + day * 0.65) * quiet;
  layers.calm.target = calm * (0.4 + day * 0.6) * quiet;
  layers.wind.target = Math.max(cave.dark * 0.05, wind * outside) * (playing ? 1 : 0.6);
  const cold = currentZone.index === ZONE.north ? 0.12 : 1;
  layers.crickets.target = night * 0.2 * cold * quiet;
  layers.night.target = (night * 0.4 + (currentZone.index === ZONE.swamp ? 0.1 : 0)) * cold * quiet;

  const { fire, distance } = nearestFire(player.x, player.z);
  layers.fire.place({ x: fire.x, y: fire.y + 0.4, z: fire.z });
  layers.fire.target = distance < 40 ? 1.5 * fireStrength(fire) : 0;

  untilWaterSearch -= dt;
  if (untilWaterSearch < 0) {
    untilWaterSearch = 1;
    water = cave.inside ? null : findWater();
  }
  if (water) layers.water.place(water);
  layers.water.target = water ? 0.55 : 0;
}

/** Ищет ближайшую воду: её плеск слышен с берега. */
function findWater(): Place | null {
  for (const distance of [0, 5, 10, 16, 24]) {
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * TAU;
      const x = player.x + Math.cos(angle) * distance;
      const z = player.z + Math.sin(angle) * distance;
      if (waterDepth(x, z) > 0.12) return { x, y: waterLevelAt(x, z), z };
    }
  }
  return null;
}

/** Один случайный голос: какой именно, зависит от леса и времени суток. */
function forestCall(): void {
  if (Math.hypot(player.x, player.z) < 15 && Math.random() < 0.6) return;
  const zone = currentZone.index;
  const roll = Math.random();
  if (daylight.night > 0.55) {
    if (zone === ZONE.north && roll < 0.4) sounds.howl(around(60, 130, 3));
    else if (zone === ZONE.swamp && roll < 0.7) callFrogs();
    else if (roll < 0.6) sounds.owl(around(18, 50, 9));
    else sounds.twig(around(9, 22, 0));
    return;
  }
  if (zone === ZONE.swamp && roll < 0.5) callFrogs();
  else if (zone === ZONE.north) {
    if (roll < 0.35) sounds.crow(around(20, 60, 12));
    else if (roll < 0.5) sounds.twig(around(8, 20, 1));
  } else if (roll < 0.52) sounds.bird(around(8, 30, 7));
  else if (roll < 0.66) sounds.woodpecker(around(18, 45, 7));
  else if (roll < 0.77) sounds.cuckoo(around(35, 80, 8));
  else if (roll < 0.85) sounds.crow(around(20, 60, 12));
  else if (roll < 0.93) sounds.wings(around(4, 12, 4));
  else sounds.twig(around(7, 20, 0));
}

/** Квакают настоящие лягушки, если они рядом: звук идёт прямо от них. */
function callFrogs(): void {
  const near = animals.filter((a) => a.kind.id === 'frog' && a.active);
  if (near.length) near.slice(0, 3).forEach((frog) => sounds.animal('frog', frog.x, frog.y, frog.z));
  else {
    const { x, y, z } = around(10, 25, 0);
    sounds.animal('frog', x, y, z);
  }
}
