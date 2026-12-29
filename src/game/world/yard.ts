import { ZONE, ZONES } from '../../data/zones.ts';
import { SPECIES } from '../../data/species.ts';
import { PATHS, groundHeight } from './terrain.ts';

/** Где что стоит во дворе. Постройки собираются в game/world/structures.ts. */
export const YARD = {
  shop: { x: -11, z: -10 },
  sawmill: { x: 11, z: -10 },
  grindstone: { x: 3.6, z: -14.5 },
  fuel: { x: 17.5, z: 4 },
  cabin: { x: -17, z: 6 },
  orders: { x: 0, z: -17.5 },
  sapling: { x: 6, z: 5 },
  well: { x: -8.5, z: 13 },
};

/** Здесь ждёт новая тачка: напротив лавки. */
export const CART_SPOT = { x: -8.4, z: -1.4, yaw: 2.4 };

export interface SignInfo {
  text: string;
  subtitle?: string;
  width: number;
  height: number;
  position: [number, number, number];
  rotationY?: number;
  background?: string;
  color?: string;
}

const yardSigns: SignInfo[] = [
  { text: 'Лесная лавка', width: 5.2, height: 1.15, position: [-11, 3.55, -6.25], background: '#ffdf94' },
  { text: 'Приёмка брёвен', width: 5.2, height: 1.15, position: [11, 3.55, -6.5], background: '#ffb890' },
  { text: 'Точило', width: 1.5, height: 0.5, position: [3.6, 2.05, -14.5] },
  { text: 'Бензин', width: 1.6, height: 0.55, position: [17.5, 2.05, 4], background: '#f29a8c', color: '#fffaf0' },
  { text: 'Заказы', width: 2.3, height: 0.42, position: [0, 2.55, -17.45], background: '#ffdf94' },
];

export interface SignPost {
  x: number;
  y: number;
  z: number;
}

/** Столбы указателей у начала каждой тропы. */
export const signPosts: SignPost[] = PATHS.map(({ angle }) => {
  const distance = 31;
  const aside = 2.9;
  const x = Math.cos(angle) * distance - Math.sin(angle) * aside;
  const z = Math.sin(angle) * distance + Math.cos(angle) * aside;
  return { x, z, y: groundHeight(x, z) };
});

const roadSigns: SignInfo[] = PATHS.map(({ angle, zone }, i) => {
  const post = signPosts[i]!;
  const { name, mix } = ZONES[zone]!;
  const names = mix
    .slice(0, zone === ZONE.giants ? 2 : 3)
    .map(([species]) => SPECIES[species]!.name.toLowerCase());
  return {
    text: name,
    subtitle: zone === ZONE.grandpa ? 'осторожно, говорит' : names.join(', '),
    width: 2.7,
    height: 0.95,
    position: [post.x - Math.cos(angle) * 0.11, post.y + 2.1, post.z - Math.sin(angle) * 0.11],
    rotationY: -angle - Math.PI / 2,
  };
});

export const SIGNS: SignInfo[] = [...yardSigns, ...roadSigns];
