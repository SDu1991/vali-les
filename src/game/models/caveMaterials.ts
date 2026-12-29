import { Color, DoubleSide, ShaderMaterial, Vector3, Vector4 } from 'three';
import { QUICK_NOISE, noiseUniform } from './noiseTexture.ts';

/**
 * Камень, грибы и червяки под землёй. Солнца там нет, поэтому свет свой:
 * фонарь на лбу, факел, грибы с кристаллами и дневной свет у входа.
 */

/** Сколько светящихся мест учитываем сразу. */
export const GLOW_LIMIT = 6;

export const caveUniforms = {
  uNoise: noiseUniform,
  uTime: { value: 0 },
  uEye: { value: new Vector3() },
  uLook: { value: new Vector3(0, 0, -1) },
  /** Сила фонаря, факела и «привыкших глаз». */
  uLamp: { value: 0 },
  uTorch: { value: 0 },
  uSight: { value: 0.3 },
  uDay: { value: new Color(1, 1, 1) },
  /** x, y, z и яркость. */
  uGlows: { value: Array.from({ length: GLOW_LIMIT }, () => new Vector4()) },
  uGlowColors: { value: Array.from({ length: GLOW_LIMIT }, () => new Color()) },
};

const LIGHT = /* glsl */ `
  uniform vec3 uEye, uLook, uDay;
  uniform float uLamp, uTorch, uSight, uTime;
  uniform vec4 uGlows[${GLOW_LIMIT}];
  uniform vec3 uGlowColors[${GLOW_LIMIT}];

  /** Весь свет, который приходит в точку p с нормалью n. day: сколько сюда доходит дневного. */
  vec3 caveLight(vec3 p, vec3 n, float day) {
    vec3 light = uDay * day * (0.62 + 0.38 * n.y) + vec3(0.02, 0.026, 0.036);
    vec3 toEye = uEye - p;
    float far = length(toEye);
    vec3 dir = toEye / max(far, 0.001);
    float facing = max(dot(n, dir), 0.0) * 0.8 + 0.2;
    // Глаза привыкли к темноте: рядом видно всегда.
    light += vec3(0.5, 0.58, 0.72) * uSight * facing / (1.0 + far * far * 0.045);
    float cone = smoothstep(0.7, 0.95, dot(-dir, uLook));
    light += vec3(1.0, 0.9, 0.72) * uLamp * (cone + 0.09) * facing / (1.0 + far * far * 0.012);
    light += vec3(1.0, 0.6, 0.28) * uTorch * facing * pow(max(0.0, 1.0 - far / 17.0), 1.7);
    for (int i = 0; i < ${GLOW_LIMIT}; i++) {
      vec3 toGlow = uGlows[i].xyz - p;
      float away = length(toGlow);
      float near = max(0.0, 1.0 - away / 7.5);
      light += uGlowColors[i] * uGlows[i].w * near * near * (0.45 + 0.55 * max(dot(n, toGlow / max(away, 0.001)), 0.0));
    }
    return light;
  }
  /** Вдали всё тонет в темноте. */
  vec3 caveFog(vec3 color, float far, float day) {
    return mix(color, vec3(0.012, 0.016, 0.022), smoothstep(16.0, 62.0, far) * (1.0 - day * 0.8));
  }`;

export const caveRockMaterial = new ShaderMaterial({
  uniforms: caveUniforms,
  side: DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec2 aPlace; // глубина под землёй; дневной свет
    varying vec3 vPlace, vNormalWorld;
    varying vec2 vInfo;
    varying float vFar;
    void main() {
      vPlace = position;
      vNormalWorld = normal;
      vInfo = aPlace;
      vec4 view = viewMatrix * vec4(position, 1.0);
      vFar = -view.z;
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vPlace, vNormalWorld;
    varying vec2 vInfo;
    varying float vFar;
    ${QUICK_NOISE}
    ${LIGHT}
    float grain(vec3 p) { return quickNoise(p * 2.3) * 0.6 + quickNoise(p * 6.1 + 5.0) * 0.4; }
    void main() {
      // Выше земли пещеры нет: лишний край срезаем.
      if (vInfo.x < -0.1) discard;
      vec3 p = vPlace;
      vec3 n = normalize(vNormalWorld);
      float near = 1.0 - smoothstep(6.0, 26.0, vFar);
      float g = grain(p);
      if (near > 0.01) {
        float e = 0.09;
        vec3 bump = vec3(grain(p + vec3(e, 0.0, 0.0)), grain(p + vec3(0.0, e, 0.0)), grain(p + vec3(0.0, 0.0, e))) - g;
        n = normalize(n - bump * 1.5 * near);
      }
      float big = quickNoise(p * 0.33);
      float layers = quickNoise(vec3(p.x * 0.18, p.y * 1.9 + big * 2.2, p.z * 0.18));
      vec3 stone = mix(vec3(0.3, 0.27, 0.26), vec3(0.62, 0.55, 0.48), layers * 0.65 + g * 0.35);
      stone = mix(stone, vec3(0.36, 0.4, 0.46), smoothstep(0.52, 0.8, big) * 0.7);
      // Пол засыпан мелким песком, у входа на камнях мох.
      float ground = smoothstep(0.62, 0.9, vNormalWorld.y);
      stone = mix(stone, vec3(0.5, 0.42, 0.33) * (0.8 + g * 0.4), ground * 0.7);
      stone = mix(stone, vec3(0.32, 0.44, 0.2), smoothstep(0.2, 0.9, vInfo.y) * smoothstep(0.4, 0.75, g + big * 0.35) * 0.75);
      vec3 color = stone * caveLight(p, n, vInfo.y);
      // Мокрые потёки блестят в луче фонаря.
      float wet = smoothstep(0.58, 0.75, quickNoise(vec3(p.x * 0.8, p.y * 0.16, p.z * 0.8))) * (1.0 - ground);
      vec3 toEye = normalize(uEye - p);
      color += vec3(0.9, 0.95, 1.0) * wet * pow(max(dot(n, toEye), 0.0), 28.0) * (uLamp * 0.35 + uTorch * 0.3 + 0.03) / (1.0 + vFar * 0.12);
      gl_FragColor = vec4(caveFog(color, vFar, vInfo.y), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/**
 * Предметы в пещере. В instanceColor лежит не цвет, а сведения о копии:
 * r дневной свет, g случайное число для движения.
 */
function propMaterial(glow: number, wiggle: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...caveUniforms, uOwnGlow: { value: glow } },
    defines: wiggle ? { WIGGLE: '' } : {},
    vertexShader: /* glsl */ `
      attribute vec3 color;
      uniform float uTime;
      varying vec3 vPlace, vNormalWorld, vPaint;
      varying float vFar, vDay;
      void main() {
        vec3 p = position;
        vDay = 0.0;
        float phase = 0.0;
        #ifdef USE_INSTANCING_COLOR
          vDay = instanceColor.r;
          phase = instanceColor.g * 40.0;
        #endif
        #ifdef WIGGLE
          // Волна бежит от хвоста к голове, иногда червяк приподнимается.
          float wave = sin(p.x * 17.0 - uTime * 3.2 + phase);
          p.z += wave * 0.035;
          p.y += max(0.0, sin(p.x * 11.0 - uTime * 2.1 + phase)) * 0.02;
          p.x *= 1.0 + sin(uTime * 2.6 + phase) * 0.06;
        #endif
        mat4 place = modelMatrix;
        #ifdef USE_INSTANCING
          place = modelMatrix * instanceMatrix;
        #endif
        vec4 world = place * vec4(p, 1.0);
        vPlace = world.xyz;
        vNormalWorld = normalize(mat3(place) * normal);
        vPaint = color;
        vec4 view = viewMatrix * world;
        vFar = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vPlace, vNormalWorld, vPaint;
      varying float vFar, vDay;
      uniform float uOwnGlow;
      ${LIGHT}
      void main() {
        vec3 n = normalize(vNormalWorld);
        vec3 toEye = normalize(uEye - vPlace);
        float rim = pow(1.0 - max(dot(n, toEye), 0.0), 2.0);
        float breath = 0.82 + 0.18 * sin(uTime * 1.3 + vPlace.x + vPlace.z);
        vec3 color = vPaint * caveLight(vPlace, n, vDay) + vPaint * uOwnGlow * breath * (0.65 + rim * 0.9);
        color += vec3(1.0) * pow(max(dot(n, toEye), 0.0), 40.0) * (uLamp + uTorch) * 0.1 / (1.0 + vFar * 0.1);
        gl_FragColor = vec4(caveFog(color, vFar * (1.0 - min(uOwnGlow, 0.6)), vDay), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export const cavePropMaterial = propMaterial(0, false);
export const caveGlowMaterial = propMaterial(0.85, false);
export const wormMaterial = propMaterial(0.03, true);
export const wormGlowMaterial = propMaterial(0.6, true);

/** Вода подземного озера: чёрная гладь с бликами фонаря и грибов. */
export const caveWaterMaterial = new ShaderMaterial({
  uniforms: caveUniforms,
  transparent: true,
  vertexShader: /* glsl */ `
    varying vec3 vPlace;
    varying float vFar;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vPlace = world.xyz;
      vec4 view = viewMatrix * world;
      vFar = -view.z;
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vPlace;
    varying float vFar;
    ${QUICK_NOISE}
    ${LIGHT}
    float ripple(vec2 p) { return quickNoise(vec3(p * 1.4, uTime * 0.35)) + quickNoise(vec3(p * 3.7, uTime * 0.6)) * 0.4; }
    void main() {
      float h = ripple(vPlace.xz);
      vec3 n = normalize(vec3(h - ripple(vPlace.xz + vec2(0.12, 0.0)), 0.55, h - ripple(vPlace.xz + vec2(0.0, 0.12))));
      vec3 toEye = normalize(uEye - vPlace);
      float fresnel = 0.08 + 0.92 * pow(1.0 - max(dot(n, toEye), 0.0), 3.0);
      vec3 color = vec3(0.05, 0.2, 0.24) * caveLight(vPlace, n, 0.0) * 1.6;
      vec3 mirror = reflect(-toEye, n);
      for (int i = 0; i < ${GLOW_LIMIT}; i++) {
        vec3 to = normalize(uGlows[i].xyz - vPlace);
        color += uGlowColors[i] * uGlows[i].w * pow(max(dot(mirror, to), 0.0), 24.0) * 0.9;
      }
      color += vec3(1.0, 0.9, 0.7) * (uLamp * 0.5 + uTorch * 0.4) * pow(max(dot(n, toEye), 0.0), 60.0);
      gl_FragColor = vec4(caveFog(color, vFar, 0.0), 0.62 + fresnel * 0.3);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
