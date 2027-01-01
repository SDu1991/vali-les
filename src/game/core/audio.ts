import type { AnimalId } from '../../data/animals.ts';
import { clamp, pick, randomRange } from './math.ts';
import { getSample, loadSamples } from './samples.ts';

/**
 * Звуковой движок. Основа это настоящие записи (assets/sounds), а мотор, кукушка,
 * сова и волчий вой синтезируются на лету. Звуки, у которых есть место в мире,
 * слышны с нужной стороны и затихают с расстоянием.
 */

const VOLUME = 0.85;

export interface Place {
  x: number;
  y: number;
  z: number;
}

interface Engine {
  main: OscillatorNode;
  sub: OscillatorNode;
  noise: GainNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

let context: AudioContext | null = null;
/** Выход всей игры: здесь звук выключается целиком. */
let top: GainNode;
/** Звуки мира. Когда кто-то говорит, они становятся тише. */
let master: GainNode;
/** Под водой всё звучит глухо. */
let muffle: BiquadFilterNode;
/** Сюда звук отправляется, чтобы получить лесное эхо. */
let echo: GainNode;
let noiseBuffer: AudioBuffer;
let engine: Engine;

export const audioContext = (): AudioContext | null => context;

/** Отклик леса: редкие отражения от стволов и мягкий хвост. */
function createForestEcho(ctx: AudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 1.9);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      const softness = Math.min(0.93, 0.35 + t * 0.6); // Дальнее эхо глуше.
      smooth = smooth * softness + (Math.random() * 2 - 1) * (1 - softness);
      data[i] = smooth * Math.exp(-t * 3.1) * 0.9;
    }
    for (let k = 0; k < 14; k++) {
      const at = Math.floor(ctx.sampleRate * randomRange(0.02, 0.32));
      data[at] = data[at]! + randomRange(-0.5, 0.5) * (1 - k / 18);
    }
  }
  return buffer;
}

/** Браузер разрешает звук только после нажатия, поэтому вызываем это из кнопки «Играть». */
export function unlockAudio(muted: boolean): void {
  if (context) {
    void context.resume();
    return;
  }
  try {
    context = new AudioContext();
  } catch {
    return; // Без звука тоже можно играть.
  }
  const limiter = new DynamicsCompressorNode(context, { threshold: -14, ratio: 5, release: 0.2 });
  top = new GainNode(context, { gain: muted ? 0 : VOLUME });
  top.connect(limiter).connect(context.destination);
  master = new GainNode(context, { gain: 1 });
  muffle = new BiquadFilterNode(context, { type: 'lowpass', frequency: 20000, Q: 0.4 });
  master.connect(muffle).connect(top);

  const convolver = new ConvolverNode(context, { buffer: createForestEcho(context) });
  echo = new GainNode(context, { gain: 0.8 });
  echo.connect(convolver).connect(master);

  noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = noiseBuffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  loadSamples(context);
  createEngine(context);
}

/** Мотор пилы и квадроцикла: два генератора с перегрузом и шумом выхлопа. */
function createEngine(ctx: AudioContext): void {
  const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 700, Q: 1.2 });
  const curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6));
  const drive = new WaveShaperNode(ctx, { curve });
  engine = {
    main: new OscillatorNode(ctx, { type: 'sawtooth', frequency: 60 }),
    sub: new OscillatorNode(ctx, { type: 'square', frequency: 31 }),
    noise: new GainNode(ctx, { gain: 0.35 }),
    filter,
    gain: new GainNode(ctx, { gain: 0 }),
  };
  const exhaust = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer, loop: true });
  engine.main.connect(drive);
  engine.sub.connect(drive);
  // Шум пульсирует в такт цилиндру, поэтому мотор «тарахтит», а не гудит.
  engine.sub.connect(engine.noise.gain);
  exhaust.connect(engine.noise).connect(filter);
  drive.connect(filter);
  filter.connect(engine.gain).connect(master);
  engine.main.start();
  engine.sub.start();
  exhaust.start();
}

export function setMuted(muted: boolean): void {
  if (context) top.gain.value = muted ? 0 : VOLUME;
}

export function setMuffled(on: boolean): void {
  if (context) muffle.frequency.setTargetAtTime(on ? 420 : 20000, context.currentTime, on ? 0.05 : 0.12);
}

export function setEngine(frequency: number, cutoff: number, volume: number): void {
  if (!context) return;
  const now = context.currentTime;
  engine.main.frequency.setTargetAtTime(frequency, now, 0.05);
  engine.sub.frequency.setTargetAtTime(frequency * 0.503, now, 0.05);
  engine.filter.frequency.setTargetAtTime(cutoff, now, 0.05);
  engine.gain.gain.setTargetAtTime(volume, now, 0.06);
}

/** Ставит «уши» туда, где стоит игрок. */
export function moveListener(x: number, y: number, z: number, lookX: number, lookZ: number): void {
  if (!context) return;
  const { listener } = context;
  // Firefox до сих пор знает только старые методы.
  if (!listener.positionX) {
    listener.setPosition(x, y, z);
    listener.setOrientation(lookX, 0, lookZ, 0, 1, 0);
    return;
  }
  const now = context.currentTime;
  listener.positionX.setTargetAtTime(x, now, 0.03);
  listener.positionY.setTargetAtTime(y, now, 0.03);
  listener.positionZ.setTargetAtTime(z, now, 0.03);
  listener.forwardX.setTargetAtTime(lookX, now, 0.03);
  listener.forwardZ.setTargetAtTime(lookZ, now, 0.03);
}

/** Куда подключить источник: прямо к игроку или через точку в мире. */
export function output(place: Place | null, reach = 6, wet = 0.25, bus: AudioNode = master): AudioNode {
  const input = new GainNode(context!, { gain: 1 });
  if (place) {
    const panner = new PannerNode(context!, {
      panningModel: 'HRTF', distanceModel: 'inverse', refDistance: reach, rolloffFactor: 1.15,
      positionX: place.x, positionY: place.y, positionZ: place.z,
    });
    input.connect(panner).connect(bus);
    if (wet) panner.connect(new GainNode(context!, { gain: wet })).connect(echo);
  } else {
    input.connect(bus);
    if (wet) input.connect(new GainNode(context!, { gain: wet })).connect(echo);
  }
  return input;
}

/** Во сколько раз тише становится лес, пока звучит речь. */
const DUCKING = 0.5;

/** Проигрывает реплику поверх притихшего леса. Возвращает функцию, которая её обрывает. */
export function playSpeech(buffer: AudioBuffer, place: Place | null, wet: number, volume = 1): () => void {
  const ctx = context!;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const gain = new GainNode(ctx, { gain: volume });
  source.connect(gain).connect(output(place, 9, wet, top));
  master.gain.setTargetAtTime(DUCKING, ctx.currentTime, 0.09);
  source.start();
  return () => {
    // Обрываем мягко, без щелчка.
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    source.stop(ctx.currentTime + 0.15);
  };
}

/** Речь закончилась: лес снова слышен в полную силу. */
export function endDucking(): void {
  if (context) master.gain.setTargetAtTime(1, context.currentTime, 0.35);
}

interface SampleOptions {
  volume?: number;
  /** Скорость: ниже 1 звук ниже и тяжелее. */
  rate?: number;
  /** Случайный разброс скорости, чтобы повторы не звучали одинаково. */
  vary?: number;
  place?: Place | null;
  /** Метры, на которых звук ещё не затихает. */
  reach?: number;
  wet?: number;
  delay?: number;
  /** Срезать низкий гул записи, Гц. */
  highpass?: number;
}

export function playSample(name: string | readonly string[], options: SampleOptions = {}): void {
  const buffer = getSample(typeof name === 'string' ? name : pick(name));
  if (!context || !buffer) return;
  const { volume = 1, rate = 1, vary = 0.08, place = null, reach, wet, delay = 0, highpass } = options;
  const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate * randomRange(1 - vary, 1 + vary) });
  const gain = new GainNode(context, { gain: volume });
  let last: AudioNode = source;
  if (highpass) last = last.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: highpass }));
  last.connect(gain).connect(output(place, reach, wet));
  source.start(context.currentTime + delay);
}

interface NoiseOptions {
  duration: number;
  from: number;
  to?: number;
  volume: number;
  type?: BiquadFilterType;
  q?: number;
  delay?: number;
}

/** Шумовой звук. Частота фильтра плывёт от from к to. */
function noise({ duration, from, to = from, volume, type = 'bandpass', q = 1, delay = 0 }: NoiseOptions): void {
  if (!context) return;
  const start = context.currentTime + delay;
  const source = new AudioBufferSourceNode(context, { buffer: noiseBuffer });
  const filter = new BiquadFilterNode(context, { type, Q: q });
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), start + duration);
  const gain = context.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  source.connect(filter).connect(gain).connect(master);
  source.start(start, Math.random());
  source.stop(start + duration);
}

interface ToneOptions {
  from: number;
  to?: number;
  duration: number;
  volume: number;
  type?: OscillatorType;
  delay?: number;
  /** Мягкое начало ноты, с. */
  attack?: number;
  place?: Place | null;
  reach?: number;
  wet?: number;
}

function tone(options: ToneOptions): void {
  if (!context) return;
  const { from, to = from, duration, volume, type = 'sine', delay = 0, attack = 0.008, place = null, reach, wet = 0 } = options;
  const start = context.currentTime + delay;
  const oscillator = new OscillatorNode(context, { type });
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  oscillator.connect(gain).connect(output(place, reach, wet));
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

const times = (count: number, play: (i: number) => void): void => {
  for (let i = 0; i < count; i++) play(i);
};

const HEAVY = ['impactWood_heavy_000', 'impactWood_heavy_001', 'impactWood_heavy_002'];
const MEDIUM = ['impactWood_medium_000', 'impactWood_medium_001'];
const PLANKS = ['impactPlank_medium_000', 'impactPlank_medium_001', 'impactPlank_medium_002'];
const CHOPS = ['wood_chop-3', 'wood_chop-4', 'wood_chop-5'];
const TWIGS = ['twig_snap-1', 'twig_snap-2'];
const LEAVES = ['leaves-1', 'leaves-3', 'leaves-4', 'leaves-5'];
const GRASS = [0, 1, 2, 3, 4].map((i) => `footstep_grass_00${i}`);
const SNOW = [0, 1, 2, 3].map((i) => `footstep_snow_00${i}`);
const STONE = [0, 1, 2, 3].map((i) => `footstep_concrete_00${i}`);
const FLOOR = [0, 1, 2].map((i) => `footstep_wood_00${i}`);

/** Голос каждого зверя. */
const VOICES: Record<AnimalId, (place: Place) => void> = {
  hare: (place) => playSample(LEAVES, { volume: 0.5, rate: 1.4, place }),
  hedgehog: (place) => times(3, (i) => playSample('breath-2', { volume: 0.35, rate: 1.9, delay: i * 0.16, place })),
  squirrel: (place) => times(5, (i) =>
    tone({ from: 3400, to: 2300, duration: 0.05, volume: 0.09, type: 'triangle', delay: i * 0.08, place })),
  fox: (place) => times(3, (i) => playSample('dog-4', { volume: 0.5, rate: 1.45, delay: i * 0.24, place, wet: 0.4 })),
  deer: (place) => playSample('dog-2', { volume: 0.5, rate: 0.72, place, wet: 0.5 }),
  boar: (place) => times(3, (i) => playSample('roar-4', { volume: 0.4, rate: 1.35, delay: i * 0.2, place })),
  frog: (place) => playSample(['frog-1', 'frog-2', 'frog-3'], { volume: 0.5, place }),
  duck: (place) => times(3, (i) => {
    tone({ from: 560, to: 380, duration: 0.17, volume: 0.13, type: 'sawtooth', delay: i * 0.23, place });
    tone({ from: 1180, to: 800, duration: 0.14, volume: 0.07, type: 'square', delay: i * 0.23, place });
  }),
  beaver: (place) => playSample('splash-5', { volume: 0.6, rate: 0.8, place }),
  wolf: (place) => playSample('roar-5', { volume: 0.7, rate: 0.95, place }),
  bear: (place) => playSample('roar-1', { volume: 0.8, rate: 0.72, place, wet: 0.4 }),
  whiteWolf: (place) => playSample(['roar-1', 'roar-4'], { volume: 0.9, rate: 1.05, place, reach: 12, wet: 0.6 }),
  oldBear: (place) => playSample(['roar-4', 'roar-5'], { volume: 1, rate: 0.62, place, reach: 16, wet: 0.7 }),
  ironBoar: (place) => playSample('roar-5', { volume: 0.9, rate: 0.95, place, reach: 12, wet: 0.5 }),
  moonMoose: (place) => playSample('cow-1', { volume: 0.9, rate: 0.6, place, reach: 16, wet: 0.9 }),
  fireFox: (place) => times(3, (i) => playSample('dog-4', { volume: 0.7, rate: 1.2, delay: i * 0.2, place, reach: 10, wet: 0.5 })),
  moose: (place) => playSample('cow-1', { volume: 0.6, rate: 0.7, place, wet: 0.5 }),
};

export const sounds = {
  /** Чем твёрже дерево, тем глуше удар. */
  chop(hardness: number) {
    const rate = 1.12 / (0.85 + hardness * 0.07);
    playSample(CHOPS, { volume: 0.95, rate, wet: 0.45 });
    playSample(HEAVY, { volume: 0.8, rate: rate * 0.92, wet: 0.4 });
    if (Math.random() < 0.3) playSample(TWIGS, { volume: 0.4, delay: 0.05 });
  },
  clank() {
    playSample('impactMetal_heavy_001', { volume: 0.7, rate: 1.1 });
    playSample(MEDIUM, { volume: 0.5 });
  },
  miss: () => playSample(['whoosh-2', 'whoosh-5'], { volume: 0.35, rate: 0.75, wet: 0 }),
  creak(place: Place | null = null) {
    playSample(['creak1', 'creak2'], { volume: 1, rate: 0.55, place, reach: 12, wet: 0.5 });
    playSample('creak3', { volume: 0.9, rate: 0.5, delay: 0.55, place, reach: 12, wet: 0.5 });
    times(4, (i) => playSample(TWIGS, { volume: 0.7, rate: 0.8, delay: 0.3 + i * randomRange(0.2, 0.34), place, reach: 12 }));
  },
  crash(size: number, place: Place | null = null) {
    const heavy = 1.05 - size * 0.16;
    playSample(['ground_slam-1', 'ground_slam-4'], { volume: 0.9, rate: heavy, place, reach: 16, wet: 0.7 });
    playSample(PLANKS, { volume: 1, rate: heavy * 0.8, place, reach: 16, wet: 0.7 });
    times(3, (i) => playSample(LEAVES, { volume: 1, rate: 0.8, delay: i * 0.13, place, reach: 14, wet: 0.5 }));
    times(5, (i) => playSample(TWIGS, { volume: 0.8, rate: 0.8, delay: 0.04 + i * 0.09, place, reach: 12 }));
    tone({ from: 72, to: 28, duration: 0.6 * size, volume: 0.6, place, reach: 16 });
    noise({ duration: 0.8 * size, from: 700, to: 90, volume: 0.35, type: 'lowpass' });
  },
  log: () => playSample(MEDIUM, { volume: 0.7, vary: 0.15 }),
  coin(index: number) {
    playSample('handleCoins2', { volume: 0.3, rate: 1 + index * 0.02, wet: 0.05 });
    tone({ from: 990 + index * 28, duration: 0.09, volume: 0.05, type: 'triangle' });
  },
  buy() {
    playSample('handleCoins2', { volume: 0.7, wet: 0.05 });
    [523, 659, 784, 1047].forEach((from, i) =>
      tone({ from, duration: 0.18, volume: 0.1, type: 'triangle', delay: 0.1 + i * 0.07 }));
  },
  find: () => [784, 988, 1175, 1568].forEach((from, i) =>
    tone({ from, duration: 0.45, volume: 0.09, delay: i * 0.09, wet: 0.4 })),
  step(kind: 'ground' | 'snow' | 'water' | 'wood' | 'stone', speed = 1) {
    const volume = 0.35 + speed * 0.25;
    if (kind === 'water') playSample(['splash-5', 'swim-1'], { volume: volume * 0.7, vary: 0.2 });
    else if (kind === 'snow') playSample(SNOW, { volume, vary: 0.12, wet: 0.05 });
    else if (kind === 'stone') playSample(STONE, { volume: volume * 0.9, rate: 0.95, wet: 0.12 });
    else if (kind === 'wood') playSample(FLOOR, { volume, rate: 0.85, wet: 0.1 });
    else {
      playSample(GRASS, { volume: volume * 1.7, vary: 0.14, wet: 0.05 });
      if (Math.random() < 0.09) playSample(TWIGS, { volume: 0.32, rate: 1.1 });
    }
  },
  door: (open: boolean, place: Place) => playSample(open ? ['doorOpen_000', 'doorOpen_001'] : ['doorClose_000', 'doorClose_001'], { volume: 0.9, place }),
  chest(place: Place) {
    playSample('creak1', { volume: 0.5, rate: 1.3, place });
    playSample(LEAVES, { volume: 0.4, delay: 0.25, place });
  },
  splash(size: number, place: Place | null) {
    playSample('splash-5', { volume: Math.min(1, 0.35 + size * 0.55), rate: 1.15 - Math.min(0.5, size * 0.35), place, reach: 9 });
    if (size > 0.45) playSample('swim-1', { volume: 0.5, rate: 0.8, delay: 0.08, place, reach: 9 });
  },
  stroke: (under: boolean) => playSample('swim-1', { volume: under ? 0.35 : 0.5, rate: under ? 0.6 : 0.9, vary: 0.2, wet: 0.05 }),
  reel: (tension: number) => tone({ from: 700 + tension * 900, duration: 0.018, volume: 0.028 + tension * 0.03, type: 'square', wet: 0 }),
  gasp: () => playSample('breath-2', { volume: 0.8, rate: 1.1, wet: 0.05 }),
  gunshot() {
    playSample(['gunshot-1', 'gunshot-2', 'gunshot-3'], { volume: 1, rate: 0.82, vary: 0.05, wet: 0.9 });
    noise({ duration: 0.5, from: 180, to: 60, volume: 0.5, type: 'lowpass' });
  },
  reload() {
    playSample('reload-2', { volume: 0.7, wet: 0.05 });
    playSample('reload-1', { volume: 0.7, delay: 0.75, wet: 0.05 });
    playSample('reload-3', { volume: 0.9, delay: 1.4, wet: 0.05 });
  },
  drip: (place: Place) => playSample(['drip-1', 'drip-2', 'drip-3', 'drip-4'], { volume: 0.6, place, wet: 1.1, reach: 4 }),
  squish: () => playSample(['squish-1', 'squish-2', 'squish-3'], { volume: 0.6, vary: 0.2 }),
  snore: () => times(2, (i) => playSample('snore-1', { volume: 0.55, delay: 0.7 + i * 1.6, wet: 0.05 })),
  yawn: () => playSample('breath-1', { volume: 0.5, rate: 0.55, vary: 0.05, wet: 0.05 }),
  rustle: (place: Place | null = null) => playSample(LEAVES, { volume: 0.7, vary: 0.2, place }),
  grind: () => times(6, (i) =>
    noise({ duration: 0.22, from: 3800, to: 5200, volume: 0.16, q: 4, delay: i * 0.2 })),
  pour: () => playSample('pour-1', { volume: 0.9 }),
  drink: () => playSample('drink-1', { volume: 0.9, wet: 0 }),
  eat: () => playSample(['eat-1', 'eat-2'], { volume: 0.8, wet: 0 }),
  sizzle: (place: Place) => playSample('cooking-1', { volume: 0.6, place, reach: 3 }),
  /** Несмазанное колесо тачки. */
  squeak: () => playSample('creak3', { volume: 0.22, rate: 1.7, vary: 0.12, wet: 0.05 }),
  hammer: (place: Place | null = null) => playSample('hammer-1', { volume: 0.7, place, vary: 0.15 }),
  sawBite: () => noise({ duration: 0.12, from: 2600, to: 1700, volume: 0.13, q: 1.4 }),
  sawmill: (duration: number) => noise({ duration, from: 2400, to: 3400, volume: 0.16, q: 5 }),
  engineStart: () => noise({ duration: 0.5, from: 220, to: 700, volume: 0.4, type: 'lowpass' }),
  horn() {
    tone({ from: 330, duration: 0.35, volume: 0.2, type: 'square', wet: 0.4 });
    tone({ from: 415, duration: 0.35, volume: 0.16, type: 'square', wet: 0.4 });
  },
  bonk() {
    playSample('ground_slam-4', { volume: 0.9 });
    playSample(MEDIUM, { volume: 0.7, rate: 0.7 });
  },
  hit(place: Place | null = null) {
    playSample('slap-1', { volume: 0.7, rate: 0.8, place });
    playSample('ground_slam-4', { volume: 0.5, rate: 1.3, place });
  },
  hurt: () => playSample('breath-1', { volume: 0.9, rate: 0.85, wet: 0 }),
  /** Ломается дерево: доски, мебель, забор. */
  breakWood(size: number, place: Place | null = null) {
    playSample(PLANKS, { volume: 0.9, rate: 1.25 - size * 0.3, place, reach: 9, wet: 0.35 });
    playSample(HEAVY, { volume: 0.8, rate: 1.1 - size * 0.25, place, reach: 9 });
    times(2, (i) => playSample(TWIGS, { volume: 0.7, rate: 0.9, delay: i * 0.07, place, reach: 8 }));
  },
  breakMetal: (place: Place | null = null) =>
    playSample(['impactMetal_heavy_001', 'impactMetal_light_000'], { volume: 0.9, rate: 0.85, place, reach: 9, wet: 0.4 }),
  breakGlass: (place: Place | null = null) =>
    playSample(['impactGlass_medium_000', 'impactGlass_medium_001'], { volume: 0.9, place, reach: 8 }),
  animal: (id: AnimalId, x: number, y: number, z: number) => VOICES[id]({ x, y: y + 0.4, z }),

  /* ---------- Голоса леса: их расставляет systems/ambience.ts ---------- */
  bird: (place: Place) =>
    playSample(['bird-1', 'bird-2', 'bird-3', 'bird-4', 'bird-5'], { volume: 1.1, place, reach: 13, wet: 0.7, highpass: 1300, vary: 0.05 }),
  crow: (place: Place) => times(3, (i) =>
    playSample('crow-1', { volume: 0.6, delay: i * randomRange(0.55, 0.75), place, reach: 14, wet: 0.8 })),
  wings: (place: Place) => playSample('wing_flap-1', { volume: 0.7, place, reach: 7, highpass: 200 }),
  twig: (place: Place) => playSample(TWIGS, { volume: 0.7, place, reach: 7, wet: 0.6 }),
  /** Дятел: очередь быстрых ударов клювом по сухому стволу. */
  woodpecker: (place: Place) => times(13, (i) =>
    playSample('wood_chop-2', { volume: 0.55 * (1 - i / 18), rate: 1.7, vary: 0.03, delay: i * 0.052, place, reach: 16, wet: 0.9 })),
  cuckoo(place: Place) {
    times(3, (i) => {
      for (const [from, to, at] of [[665, 655, 0], [535, 522, 0.34]] as const) {
        tone({ from, to, duration: 0.27, volume: 0.24, attack: 0.05, delay: i * 1.25 + at, place, reach: 16, wet: 0.9 });
        tone({ from: from * 2, to: to * 2, duration: 0.2, volume: 0.03, attack: 0.05, delay: i * 1.25 + at, place, reach: 16, wet: 0.9 });
      }
    });
  },
  owl(place: Place) {
    const hoot = (delay: number, duration: number): void =>
      tone({ from: 372, to: 345, duration, volume: 0.24, attack: 0.09, delay, place, reach: 15, wet: 1 });
    hoot(0, 0.75);
    hoot(1.5, 0.22);
    hoot(1.8, 1.15);
  },
  /** Гул, от которого по спине холодок: легенда рядом. */
  legend(place: Place) {
    playSample('roar-4', { volume: 1, rate: 0.5, place, reach: 40, wet: 1 });
    tone({ from: 62, to: 41, duration: 2.6, volume: 0.4, wet: 0.6 });
    tone({ from: 93, to: 65, duration: 2.2, volume: 0.16, delay: 0.3, wet: 0.6 });
  },
  bark: (place: Place, pitch: number, count: number) => times(count, (i) =>
    playSample(i % 2 ? 'dog-4' : 'dog-2', { volume: 0.85, rate: pitch, vary: 0.06, delay: i * randomRange(0.22, 0.34), place, reach: 10, wet: 0.35 })),
  growl: (place: Place, pitch: number) => playSample('dog-4', { volume: 0.7, rate: pitch * 0.72, place, reach: 8, wet: 0.2 }),
  yelp: (place: Place, pitch: number) => playSample('dog-2', { volume: 0.7, rate: pitch * 1.75, place, reach: 9, wet: 0.25 }),
  howl(place: Place) {
    if (!context) return;
    const start = context.currentTime;
    const voice = new OscillatorNode(context, { type: 'sawtooth', frequency: 300 });
    const vibrato = new OscillatorNode(context, { frequency: 5.2 });
    vibrato.connect(new GainNode(context, { gain: 5 })).connect(voice.frequency);
    voice.frequency.setValueAtTime(250, start);
    voice.frequency.linearRampToValueAtTime(455, start + 0.75);
    voice.frequency.linearRampToValueAtTime(430, start + 2.4);
    voice.frequency.linearRampToValueAtTime(270, start + 3.7);
    const throat = new BiquadFilterNode(context, { type: 'lowpass', frequency: 760, Q: 3 });
    const gain = new GainNode(context, { gain: 0.0001 });
    gain.gain.linearRampToValueAtTime(0.32, start + 0.6);
    gain.gain.setValueAtTime(0.32, start + 2.4);
    gain.gain.linearRampToValueAtTime(0.0001, start + 3.8);
    voice.connect(throat).connect(gain).connect(output(place, 24, 1));
    voice.start();
    vibrato.start();
    voice.stop(start + 3.9);
    vibrato.stop(start + 3.9);
  },
};

/** Громкость падения зависит от толщины ствола. */
export const crashSize = (radius: number): number => clamp(radius / 0.4, 0.6, 3);
