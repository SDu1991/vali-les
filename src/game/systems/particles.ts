import { Color } from 'three';
import { randomRange } from '../core/math.ts';
import { groundHeight } from '../world/terrain.ts';

/** Щепки, листья, пыль и искры. Пул постоянного размера: старые частицы переиспользуются. */

export const PARTICLE_COUNT = 420;

export interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  sizeX: number; sizeY: number; sizeZ: number;
  angle: number;
  spin: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  color: Color;
  /** Цвет изменился, его надо передать видеокарте. */
  fresh: boolean;
}

export const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, () => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sizeX: 0, sizeY: 0, sizeZ: 0,
  angle: 0, spin: 0, life: 0, maxLife: 1, gravity: 0, drag: 0, color: new Color(), fresh: false,
}));

export interface BurstOptions {
  count: number;
  /** Один цвет или несколько по кругу. */
  color: number | readonly number[];
  size?: number;
  speed?: number;
  /** Куда летят: вектор умножается на speed. */
  direction?: [x: number, y: number, z: number];
  gravity?: number;
  life?: number;
  /** Плоские частицы похожи на листья. */
  flat?: boolean;
  /** Разброс места появления. */
  spread?: number;
  drag?: number;
}

let cursor = 0;

export function burst(x: number, y: number, z: number, options: BurstOptions): void {
  const {
    count, color, size = 0.05, speed = 2, direction = [0, 0.7, 0], gravity = 9,
    life = 1, flat = false, spread = 0.05, drag = 0,
  } = options;
  const [dx, dy, dz] = direction;
  for (let i = 0; i < count; i++) {
    cursor = (cursor + 1) % PARTICLE_COUNT;
    const p = particles[cursor]!;
    const s = size * randomRange(0.5, 1.4);
    p.x = x + randomRange(-1, 1) * spread;
    p.y = y + randomRange(-1, 1) * spread;
    p.z = z + randomRange(-1, 1) * spread;
    p.vx = (dx + randomRange(-0.5, 0.5)) * speed;
    p.vy = (dy + randomRange(-0.12, 0.28)) * speed;
    p.vz = (dz + randomRange(-0.5, 0.5)) * speed;
    p.sizeX = s * (flat ? 1.3 : 1.6);
    p.sizeY = flat ? 0.012 : s * 0.45;
    p.sizeZ = flat ? s * 0.6 : s;
    p.angle = randomRange(0, 6);
    p.spin = randomRange(-9, 9);
    p.life = p.maxLife = life * randomRange(0.6, 1.2);
    p.gravity = gravity;
    p.drag = drag;
    p.color.set(typeof color === 'number' ? color : color[i % color.length]!);
    p.color.multiplyScalar(randomRange(0.85, 1.1));
    p.fresh = true;
  }
}

export function updateParticles(dt: number): void {
  for (const p of particles) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.vy -= p.gravity * dt;
    if (p.drag) {
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vy *= slow;
      p.vz *= slow;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.angle += p.spin * dt;
    const ground = groundHeight(p.x, p.z) + 0.02;
    if (p.gravity > 0 && p.y < ground) {
      p.y = ground;
      p.vx = p.vy = p.vz = p.spin = 0;
    }
  }
}
