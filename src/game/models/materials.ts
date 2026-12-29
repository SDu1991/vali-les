import * as THREE from 'three';
import { leafTexture } from './leafAtlas.ts';
import { QUICK_NOISE, noiseUniform } from './noiseTexture.ts';

// Фонарь и костёр почти всегда далеко или погашены. Не считаем их свет там, куда он не достаёт.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  /(getPointLightInfo|getSpotLightInfo)([\s\S]*?)\t\tRE_Direct\(/g, '$1$2\t\tif ( directLight.visible ) RE_Direct(',
);

/** Общие материалы. Их нельзя уничтожать: ими пользуется весь мир. */

/** Настройки мягкого «мультяшного» света. Их меняет scene/Daylight.tsx в течение суток. */
export const softLook = {
  /** Собственное свечение: каждый предмет чуть светится своим же цветом, и тени не чернеют. */
  uGlow: { value: 0.28 },
  /** Светлый контур по краю формы. */
  uRim: { value: 0.35 },
  uRimColor: { value: new THREE.Color(0xfff4e0) },
  /** Куда светит солнце и насколько сильно оно просвечивает листья. */
  uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color(0xfff4e0) },
};

export const windUniform = { value: 0 };

/** Время года: сколько снега и сколько осеннего золота, 0…1. Меняет systems/calendar.ts. */
export const seasonLook = { uSnow: { value: 0 }, uAutumn: { value: 0 } };

/** Лиственное дерево узнаём по цвету: в хвое синего больше, чем красного. */
const LEAF_SEASON = (up: string): string => /* glsl */ `
    if (uAutumn + uSnow > 0.001) {
      float tone = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
      float broad = smoothstep(0.02, 0.16, (diffuseColor.r - diffuseColor.b) / max(tone, 0.02));
      float mood = fract(sin(dot(floor(vWorld.xz / 7.0), vec2(12.99, 78.23))) * 437.58);
      vec3 gold = tone * mix(vec3(1.15, 0.42, 0.16), vec3(1.2, 0.86, 0.22), mood);
      diffuseColor.rgb = mix(diffuseColor.rgb, gold, uAutumn * broad * 0.8);
      // Зимой хвоя держит снег сверху, а листва вся в инее.
      float cover = smoothstep(-0.15, 0.7, ${up}) * 0.85;
      cover = max(cover, broad * 0.72);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.98) * (0.55 + tone * 0.55), uSnow * cover);
    }`;

/** Снег на крышах, пнях и камнях: только там, где поверхность смотрит вверх. */
const TOP_SNOW = /* glsl */ `
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 0.99), uSnow * smoothstep(0.35, 0.7, vWorldNormal.y) * 0.92);`;

interface LookOptions {
  /** Верхушка качается на ветру. */
  sway?: boolean;
  /** Сила светлого контура, 0 отключает. */
  rim?: number;
  /** Добавочное свечение, например для находок. */
  extraGlow?: number;
  /** Ложится ли зимой снег на гладкую поверхность: на крыши и траву да, на руки и зверей нет. */
  snow?: boolean;
  /** Чем измерить, смотрит ли лист вверх. У далёких деревьев-картинок нормаль своя. */
  leafUp?: string;
  /** bark: трещины коры и мох; stone: шероховатый камень со мхом; leaf: просвечивающая листва. */
  surface?: 'smooth' | 'bark' | 'stone' | 'leaf';
}

/** Плавный трёхмерный шум. Из него сделаны трещины коры, камень и пятна мха. */
const NOISE = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x),
          mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
          mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

/** Высота рельефа в точке: по ней темнеют трещины и поворачиваются нормали. */
const RELIEF = {
  bark: /* glsl */ `
    float rough = step(0.5, vBark);
    float ridges = 0.55;
    float fine = 0.5;
    // Дальше 40 м трещины мельче пикселя: берём средний цвет и не считаем шум.
    float detail = 1.0 - smoothstep(28.0, 40.0, length(vViewPosition));
    if (detail * rough > 0.0) {
      vec3 grain = vLocal * vec3(9.0, 1.7, 9.0);
      ridges = mix(ridges, 1.0 - abs(noise3(grain + quickNoise(vLocal * 2.3) * 1.6) * 2.0 - 1.0), detail);
      fine = mix(fine, noise3(vLocal * vec3(34.0, 9.0, 34.0)), detail);
    }
    float relief = (ridges * 0.75 + fine * 0.25) * rough;
    float cracks = mix(1.0, 0.66 + 0.42 * smoothstep(0.15, 0.8, ridges * 0.8 + fine * 0.3), rough);
    float mossAmount = max(0.0, vBark - 1.0) * rough;
    float reliefScale = 0.03;`,
  stone: /* glsl */ `
    float lumps = noise3(vWorld * 2.1);
    float fine = noise3(vWorld * 11.0);
    float relief = lumps * 0.7 + fine * 0.3;
    float cracks = 0.82 + 0.26 * smoothstep(0.2, 0.8, relief);
    float mossAmount = 0.8;
    float reliefScale = 0.05;`,
};

const MOSS = /* glsl */ `
    // Мох любит верх, низ у земли и северную сторону.
    float patches = quickNoise(vWorld * 1.7) * 0.6 + quickNoise(vWorld * 6.5) * 0.4;
    float shade = max(0.0, vWorldNormal.y) * 0.75 + max(0.0, -vWorldNormal.z) * 0.22
      + 0.45 * (1.0 - smoothstep(0.0, 1.3, vLocal.y)) * mossAmount;
    float moss = smoothstep(0.42, 0.62, shade * 0.62 + patches * 0.62 - 0.12) * mossAmount;
    vec3 mossColor = mix(vec3(0.19, 0.34, 0.07), vec3(0.42, 0.56, 0.16), fine);
    diffuseColor.rgb = mix(diffuseColor.rgb * cracks, mossColor, moss * 0.88);`;

/** Поворачивает нормаль по рельефу, чтобы на трещинах играл свет. */
const BUMP = /* glsl */ `
    vec3 dpx = dFdx(-vViewPosition);
    vec3 dpy = dFdy(-vViewPosition);
    float height = relief * reliefScale;
    vec3 r1 = cross(dpy, normal);
    vec3 r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    vec3 slope = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
    // Вдали рельеф мельче пикселя: плавно убираем его, чтобы не рябило.
    float near = 1.0 - smoothstep(10.0, 28.0, length(vViewPosition));
    normal = normalize(abs(det) * normal - slope * near);`;

/** Добавляет к обычному материалу Three.js свечение, контур, ветер и рельеф. */
export function withSoftLook<T extends THREE.Material>(material: T, options: LookOptions = {}): T {
  const { sway = false, rim = 1, extraGlow = 0, surface = 'smooth', snow = false, leafUp = 'vWorldNormal.y' } = options;
  const relief = surface === 'bark' || surface === 'stone' ? RELIEF[surface] : null;
  const isLeaf = surface === 'leaf';
  const needsWorld = relief !== null || isLeaf || snow;

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, softLook, seasonLook, { uTime: windUniform, uNoise: noiseUniform });
    const varyings = needsWorld ? 'varying vec3 vWorld, vLocal, vWorldNormal; varying float vBark;' : '';
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGlow, uRim, uSnow, uAutumn;
        uniform vec3 uRimColor, uSunDirection, uSunColor;
        ${varyings}
        ${relief ? NOISE + QUICK_NOISE : ''}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${relief ? relief + MOSS : ''}
        ${isLeaf ? LEAF_SEASON(leafUp) : relief || snow ? TOP_SNOW : ''}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${relief ? BUMP : ''}
        ${isLeaf ? 'normal = normalize(vNormal);' : ''}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (uGlow + ${extraGlow.toFixed(2)});
        ${isLeaf ? `// Солнце сквозь листья: тёплое свечение, если смотреть против света.
        float through = pow(saturate(dot(normalize(vWorld - cameraPosition), uSunDirection)), 5.0);
        totalEmissiveRadiance += diffuseColor.rgb * uSunColor * through * 0.7;` : ''}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        outgoingLight += diffuseColor.rgb * uRimColor * edge * uRim * ${rim.toFixed(2)};
        #include <opaque_fragment>`,
      );

    let vertex = shader.vertexShader;
    if (sway) {
      vertex = vertex.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 origin = vec3(0.0);
        #ifdef USE_INSTANCING
          origin = instanceMatrix[3].xyz;
        #endif
        float bend = max(0.0, position.y - 2.5) * 0.011;
        transformed.x += sin(uTime * 1.2 + origin.x * 0.21 + position.y * 0.3) * bend;
        transformed.z += cos(uTime * 0.9 + origin.z * 0.21 + position.x * 0.4) * bend;
        ${isLeaf ? `// Каждая веточка ещё и дрожит сама по себе.
        float flutter = sin(uTime * 3.1 + dot(position + origin, vec3(3.1, 2.3, 4.7))) * 0.028;
        transformed += objectNormal * flutter;` : ''}`,
      );
    }
    if (needsWorld) {
      vertex = vertex.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        mat4 toWorld = modelMatrix;
        #ifdef USE_INSTANCING
          toWorld = modelMatrix * instanceMatrix;
        #endif
        #ifdef USE_BATCHING
          toWorld = modelMatrix * batchingMatrix;
        #endif
        vWorld = (toWorld * vec4(transformed, 1.0)).xyz;
        vWorldNormal = normalize(mat3(toWorld) * objectNormal);
        vLocal = position;
        ${surface === 'bark' ? 'vBark = aBark;' : 'vBark = 1.0;'}`,
      );
    }
    shader.vertexShader = vertex.replace(
      '#include <common>',
      `#include <common>
      uniform float uTime;
      ${varyings}
      ${surface === 'bark' ? 'attribute float aBark;' : ''}`,
    );
  };
  // Three.js делит готовые шейдеры между материалами, ключ не даёт перепутать варианты.
  material.customProgramCacheKey = () => `soft-${sway}-${rim}-${extraGlow}-${surface}-${snow}`;
  return material;
}

/** Глянцевая краска: мягкий широкий блик, без металла. */
const paint = (specular: number, shininess: number): THREE.MeshPhongMaterial =>
  new THREE.MeshPhongMaterial({ vertexColors: true, specular, shininess });

/** Дерево, камень, ткань, постройки. */
export const solidMaterial = withSoftLook(paint(0x2b2a28, 22));

/** То же, но зимой под снегом: постройки, двор, трава. */
export const outdoorMaterial = withSoftLook(paint(0x2b2a28, 22), { snow: true });

/** Кора: трещины и мох рисует шейдер. Верх дерева качается на ветру. */
export const barkMaterial = withSoftLook(paint(0x1c1a18, 10), { surface: 'bark', rim: 0.6 });
export const swayBarkMaterial = withSoftLook(paint(0x1c1a18, 10), { surface: 'bark', rim: 0.6, sway: true });

/** Валуны. */
export const stoneMaterial = withSoftLook(paint(0x26282a, 16), { surface: 'stone', rim: 0.6 });

/** Листва и хвоя: веточки вырезаны по картинке, на ветру дрожат, на солнце просвечивают. */
export const leafMaterial = withSoftLook(
  new THREE.MeshPhongMaterial({
    vertexColors: true, map: leafTexture, alphaTest: 0.34, side: THREE.DoubleSide,
    specular: 0x1b2016, shininess: 18,
  }),
  { surface: 'leaf', sway: true, rim: 0.5 },
);

/** Топор и пила: блик ярче и меньше. */
export const glossyMaterial = withSoftLook(paint(0x5a6064, 46), { rim: 0.8 });

/** Находки и жёлудь светятся сильнее, чтобы их было видно в траве. */
export const glowMaterial = withSoftLook(paint(0x666050, 40), { extraGlow: 0.4 });
