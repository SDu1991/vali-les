import { Color, Vector3 } from 'three';
import { ZONES } from '../../data/zones.ts';
import { approach, lerp, smoothstep } from '../core/math.ts';
import { session } from './session.ts';

/** Смена дня и ночи. Здесь считаются цвета и яркость, а применяет их scene/Daylight.tsx. */

const DAY_LENGTH = 660; // секунд

interface Key {
  at: number;
  sky: Color;
  horizon: Color;
  sun: Color;
  sunPower: number;
  ambient: number;
}

const key = (
  at: number, sky: number, horizon: number, sun: number, sunPower: number, ambient: number,
): Key => ({ at, sky: new Color(sky), horizon: new Color(horizon), sun: new Color(sun), sunPower, ambient });

/** Опорные точки суток: рассвет, день, закат, ночь. Между ними цвета плавно смешиваются. */
const KEYS: Key[] = [
  key(0, 0x6f9fc9, 0xffc79a, 0xffc58a, 1.7, 1.15),
  key(0.09, 0x4b92d6, 0xcfe4ea, 0xfff0d2, 2.7, 1.5),
  key(0.55, 0x4a90d2, 0xd3e5e6, 0xffecc8, 2.7, 1.5),
  key(0.68, 0x54689f, 0xff9d5c, 0xff9a50, 2.1, 1.1),
  key(0.76, 0x1b2850, 0x5a5178, 0x8aa0e0, 0.75, 0.72),
  key(0.95, 0x141f44, 0x34456e, 0x8aa4ee, 0.75, 0.7),
  key(1, 0x6f9fc9, 0xffc79a, 0xffc58a, 1.7, 1.15),
];

const zoneFog = ZONES.map((zone) => new Color(zone.fogColor));

export const daylight = {
  sky: new Color(),
  horizon: new Color(),
  sun: new Color(),
  sunPower: 1,
  ambient: 1,
  /** 0 днём, 1 глубокой ночью. */
  night: 0,
  isMoon: false,
  sunDirection: new Vector3(0, 1, 0),
  viewDistance: 205,
};

let fogTint = 0;
const fogColor = new Color(0xcfe4ea);
const tinted = new Color();

export function updateDaylight(dt: number, zoneIndex: number): void {
  const { save } = session;
  save.dayTime = (save.dayTime + dt / DAY_LENGTH) % 1;
  const t = save.dayTime;

  let i = 0;
  while (KEYS[i + 1]!.at < t) i++;
  const from = KEYS[i]!;
  const to = KEYS[i + 1]!;
  const k = (t - from.at) / (to.at - from.at);
  daylight.sky.lerpColors(from.sky, to.sky, k);
  daylight.horizon.lerpColors(from.horizon, to.horizon, k);
  daylight.sun.lerpColors(from.sun, to.sun, k);
  daylight.sunPower = lerp(from.sunPower, to.sunPower, k);
  daylight.ambient = lerp(from.ambient, to.ambient, k);
  daylight.night = t < 0.72 ? smoothstep(0.66, 0.76, t) : 1 - smoothstep(0.95, 1, t);

  // Солнце идёт по дуге с востока на запад, ночью вместо него луна.
  daylight.isMoon = t >= 0.74;
  const arc = daylight.isMoon ? lerp(0.25, 0.75, (t - 0.74) / 0.26) : lerp(0.16, 0.93, t / 0.74);
  daylight.sunDirection
    .set(Math.cos(arc * Math.PI) * 0.8, Math.max(0.3, Math.sin(arc * Math.PI)), 0.45)
    .normalize();

  // У каждого леса свой туман, цвет переходит постепенно.
  const zone = ZONES[zoneIndex]!;
  daylight.viewDistance = approach(daylight.viewDistance, zone.viewDistance, 0.8, dt);
  fogTint = approach(fogTint, zone.fogTint, 0.8, dt);
  fogColor.lerp(zoneFog[zoneIndex]!, Math.min(1, dt * 0.8));
  tinted.copy(fogColor).multiplyScalar(1 - daylight.night * 0.78);
  daylight.horizon.lerp(tinted, fogTint);
}
