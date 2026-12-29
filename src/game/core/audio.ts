import { clamp, randomRange } from './math.ts';

/** Все звуки синтезируются на лету через Web Audio, файлов со звуком в игре нет. */

const VOLUME = 0.8;

interface Engine {
  main: OscillatorNode;
  sub: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

let context: AudioContext | null = null;
let master: GainNode;
let noiseBuffer: AudioBuffer;
let engine: Engine;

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
  master = context.createGain();
  master.gain.value = muted ? 0 : VOLUME;
  master.connect(context.createDynamicsCompressor()).connect(context.destination);

  noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = noiseBuffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  // Тихий ветер на фоне.
  const wind = context.createBufferSource();
  wind.buffer = noiseBuffer;
  wind.loop = true;
  const windFilter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 380 });
  wind.connect(windFilter).connect(new GainNode(context, { gain: 0.05 })).connect(master);
  wind.start();

  // Мотор пилы и квадроцикла: два генератора через фильтр.
  engine = {
    main: new OscillatorNode(context, { type: 'sawtooth', frequency: 60 }),
    sub: new OscillatorNode(context, { type: 'square', frequency: 31 }),
    filter: new BiquadFilterNode(context, { type: 'lowpass', frequency: 700 }),
    gain: new GainNode(context, { gain: 0 }),
  };
  engine.main.connect(engine.filter);
  engine.sub.connect(engine.filter);
  engine.filter.connect(engine.gain).connect(master);
  engine.main.start();
  engine.sub.start();
}

export function setMuted(muted: boolean): void {
  if (context) master.gain.value = muted ? 0 : VOLUME;
}

export function setEngine(frequency: number, cutoff: number, volume: number): void {
  if (!context) return;
  const now = context.currentTime;
  engine.main.frequency.setTargetAtTime(frequency, now, 0.05);
  engine.sub.frequency.setTargetAtTime(frequency * 0.503, now, 0.05);
  engine.filter.frequency.setTargetAtTime(cutoff, now, 0.05);
  engine.gain.gain.setTargetAtTime(volume, now, 0.06);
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

/** Шумовой звук: удары, шаги, треск. Частота фильтра плывёт от from к to. */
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
}

/** Нота: монеты, птицы, скрип. */
function tone({ from, to = from, duration, volume, type = 'sine', delay = 0 }: ToneOptions): void {
  if (!context) return;
  const start = context.currentTime + delay;
  const oscillator = new OscillatorNode(context, { type });
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  oscillator.connect(gain).connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

const times = (count: number, play: (i: number) => void): void => {
  for (let i = 0; i < count; i++) play(i);
};

export const sounds = {
  /** Чем твёрже дерево, тем глуше удар. */
  chop(hardness: number) {
    const k = 1 / (0.7 + hardness * 0.12);
    noise({ duration: 0.09, from: 1500 * k, to: 500, volume: 0.7, q: 1.2 });
    tone({ from: 170 * k, to: 70, duration: 0.13, volume: 0.55, type: 'triangle' });
    noise({ duration: 0.03, from: 4200, volume: 0.25, type: 'highpass' });
  },
  clank() {
    tone({ from: 900, to: 700, duration: 0.14, volume: 0.2, type: 'square' });
    noise({ duration: 0.05, from: 3000, volume: 0.3 });
  },
  miss: () => noise({ duration: 0.14, from: 500, to: 1400, volume: 0.13, q: 0.8 }),
  creak() {
    times(9, (i) => tone({
      from: randomRange(150, 320), to: randomRange(90, 200), duration: 0.1, volume: 0.12,
      type: 'sawtooth', delay: i * 0.13 + randomRange(0, 0.05),
    }));
    noise({ duration: 1.6, from: 700, to: 250, volume: 0.25, q: 3 });
  },
  crash(size: number) {
    noise({ duration: 0.9 * size, from: 900, to: 90, volume: 0.9, type: 'lowpass' });
    tone({ from: 75, to: 28, duration: 0.6 * size, volume: 0.9 });
    noise({ duration: 1.4, from: 2600, to: 900, volume: 0.22, q: 0.6, delay: 0.05 });
  },
  log() {
    tone({ from: 240, to: 130, duration: 0.09, volume: 0.35, type: 'triangle' });
    noise({ duration: 0.05, from: 900, volume: 0.3 });
  },
  coin(index: number) {
    tone({ from: 990 + index * 28, duration: 0.09, volume: 0.13, type: 'square' });
    tone({ from: 1320 + index * 28, duration: 0.16, volume: 0.12, type: 'square', delay: 0.06 });
  },
  buy: () => [523, 659, 784, 1047].forEach((from, i) =>
    tone({ from, duration: 0.18, volume: 0.18, type: 'triangle', delay: i * 0.07 })),
  find: () => [784, 988, 1175, 1568].forEach((from, i) =>
    tone({ from, duration: 0.35, volume: 0.16, delay: i * 0.09 })),
  step(kind: 'ground' | 'snow' | 'water') {
    if (kind === 'water') noise({ duration: 0.16, from: 700, to: 300, volume: 0.16 });
    else if (kind === 'snow') noise({ duration: 0.07, from: 2400, to: 1400, volume: 0.09, q: 0.8 });
    else noise({ duration: 0.07, from: 900, to: 500, volume: 0.09, q: 0.8 });
  },
  grind: () => times(6, (i) =>
    noise({ duration: 0.22, from: 3800, to: 5200, volume: 0.22, q: 4, delay: i * 0.2 })),
  pour: () => times(7, (i) =>
    tone({ from: 260 + i * 50, to: 380 + i * 50, duration: 0.1, volume: 0.15, delay: i * 0.1 })),
  sawBite: () => noise({ duration: 0.12, from: 2600, to: 1700, volume: 0.16, q: 1.4 }),
  sawmill: (duration: number) => noise({ duration, from: 2400, to: 3400, volume: 0.2, q: 5 }),
  engineStart: () => noise({ duration: 0.5, from: 220, to: 700, volume: 0.5, type: 'lowpass' }),
  horn() {
    tone({ from: 330, duration: 0.35, volume: 0.25, type: 'square' });
    tone({ from: 415, duration: 0.35, volume: 0.2, type: 'square' });
  },
  bonk() {
    tone({ from: 190, to: 60, duration: 0.3, volume: 0.7 });
    noise({ duration: 0.1, from: 500, volume: 0.6 });
  },
  bird() {
    const base = randomRange(2100, 3600);
    times(Math.floor(randomRange(2, 6)), (i) => tone({
      from: base * randomRange(0.9, 1.1), to: base * randomRange(0.8, 1.35),
      duration: 0.09, volume: 0.035, delay: i * 0.13,
    }));
  },
  frog: () => times(3, (i) =>
    tone({ from: 210, to: 160, duration: 0.09, volume: 0.09, type: 'sawtooth', delay: i * 0.12 })),
  /** Голос испуганного зверя. Полная версия появится вместе со звуками леса. */
  animal(_kind: string, _x: number, _y: number, _z: number) {},
  owl() {
    tone({ from: 420, to: 380, duration: 0.25, volume: 0.07 });
    tone({ from: 400, to: 330, duration: 0.5, volume: 0.07, delay: 0.4 });
  },
};

/** Громкость падения зависит от толщины ствола. */
export const crashSize = (radius: number): number => clamp(radius / 0.4, 0.6, 3);
