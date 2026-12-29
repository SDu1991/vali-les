/** Небольшие математические помощники. */

export const TAU = Math.PI * 2;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/** Плавный переход от 0 к 1, пока x идёт от a к b. */
export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Плавно тянет значение к цели. rate это «скорость» в 1/с.
 * Не зависит от частоты кадров так сильно, как постоянный шаг.
 */
export const approach = (from: number, to: number, rate: number, dt: number): number =>
  from + (to - from) * Math.min(1, rate * dt);

export const randomRange = (min: number, max: number): number => min + Math.random() * (max - min);

export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** Генератор случайных чисел с зерном: одинаковое зерно даёт одинаковую карту. */
export function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** «Случайное» число 0…1 для целой точки (x, y). Для одной точки всегда одно и то же. */
export function hash2(x: number, y: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Плавный шум 0…1: из него сделаны холмы, пятна на земле и густота леса. */
export function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = smoothstep(0, 1, x - ix);
  const v = smoothstep(0, 1, y - iy);
  return lerp(
    lerp(hash2(ix, iy), hash2(ix + 1, iy), u),
    lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), u),
    v,
  );
}

/**
 * Градиентный шум Перлина, примерно −1…1. В отличие от noise у него нет «квадратиков» по осям,
 * поэтому из него получаются естественные горные хребты.
 */
export function perlin(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const corner = (cx: number, cy: number): number => {
    const angle = hash2(ix + cx + 5000, iy + cy + 7000) * TAU;
    return Math.cos(angle) * (fx - cx) + Math.sin(angle) * (fy - cy);
  };
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return lerp(lerp(corner(0, 0), corner(1, 0), u), lerp(corner(0, 1), corner(1, 1), u), v) * 1.5;
}

function hash3(x: number, y: number, z: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Объёмный плавный шум 0…1: из него сделаны стены пещер. */
export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const u = smoothstep(0, 1, x - ix);
  const v = smoothstep(0, 1, y - iy);
  const w = smoothstep(0, 1, z - iz);
  const layer = (k: number): number => lerp(
    lerp(hash3(ix, iy, k), hash3(ix + 1, iy, k), u), lerp(hash3(ix, iy + 1, k), hash3(ix + 1, iy + 1, k), u), v,
  );
  return lerp(layer(iz), layer(iz + 1), w);
}
