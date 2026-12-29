import { Data3DTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three';
import { seededRandom } from '../core/math.ts';

/**
 * Объёмный шум, посчитанный заранее. Одно чтение из картинки заменяет восемь формул,
 * поэтому огонь и мох рисуются в несколько раз быстрее, а выглядят так же.
 */
const SIZE = 32;

function create(): Data3DTexture {
  const random = seededRandom(77);
  const texture = new Data3DTexture(Uint8Array.from({ length: SIZE ** 3 }, () => random() * 256), SIZE, SIZE, SIZE);
  texture.format = RedFormat;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

export const noiseUniform = { value: create() };

/** Функция quickNoise(vec3) для шейдеров. Нужен uniform uNoise. */
export const QUICK_NOISE = /* glsl */ `
  uniform sampler3D uNoise;
  float quickNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return textureLod(uNoise, (i + f + 0.5) / ${SIZE}.0, 0.0).r;
  }`;
