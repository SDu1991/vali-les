import * as THREE from 'three';

/** Общие материалы. Их нельзя уничтожать: ими пользуется весь мир. */

/** Настройки мягкого «мультяшного» света. Их меняет scene/Daylight.tsx в течение суток. */
export const softLook = {
  /** Собственное свечение: каждый предмет чуть светится своим же цветом, и тени не чернеют. */
  uGlow: { value: 0.28 },
  /** Светлый контур по краю формы. */
  uRim: { value: 0.35 },
  uRimColor: { value: new THREE.Color(0xfff4e0) },
};

export const windUniform = { value: 0 };

interface LookOptions {
  /** Верхушка качается на ветру. */
  sway?: boolean;
  /** Сила светлого контура, 0 отключает. */
  rim?: number;
  /** Добавочное свечение, например для находок. */
  extraGlow?: number;
}

/** Добавляет к обычному материалу Three.js свечение, контур и ветер. */
export function withSoftLook<T extends THREE.Material>(material: T, options: LookOptions = {}): T {
  const { sway = false, rim = 1, extraGlow = 0 } = options;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, softLook, { uTime: windUniform });
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGlow, uRim;
        uniform vec3 uRimColor;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (uGlow + ${extraGlow.toFixed(2)});`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        outgoingLight += diffuseColor.rgb * uRimColor * edge * uRim * ${rim.toFixed(2)};
        #include <opaque_fragment>`,
      );
    if (!sway) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 origin = vec3(0.0);
        #ifdef USE_INSTANCING
          origin = instanceMatrix[3].xyz;
        #endif
        float bend = max(0.0, position.y - 2.5) * 0.011;
        transformed.x += sin(uTime * 1.2 + origin.x * 0.21 + position.y * 0.3) * bend;
        transformed.z += cos(uTime * 0.9 + origin.z * 0.21 + position.x * 0.4) * bend;`,
      );
  };
  // Three.js делит готовые шейдеры между материалами, ключ не даёт перепутать варианты.
  material.customProgramCacheKey = () => `soft-${sway}-${rim}-${extraGlow}`;
  return material;
}

/** Глянцевая краска: мягкий широкий блик, без металла. */
const paint = (specular: number, shininess: number): THREE.MeshPhongMaterial =>
  new THREE.MeshPhongMaterial({ vertexColors: true, specular, shininess });

/** Дерево, камень, ткань, постройки. */
export const solidMaterial = withSoftLook(paint(0x2b2a28, 22));

/** Листва и хвоя на ветру. */
export const swayMaterial = withSoftLook(paint(0x1d211a, 14), { sway: true, rim: 1.2 });

/** Топор и пила: блик ярче и меньше. */
export const glossyMaterial = withSoftLook(paint(0x5a6064, 46), { rim: 0.8 });

/** Находки и жёлудь светятся сильнее, чтобы их было видно в траве. */
export const glowMaterial = withSoftLook(paint(0x666050, 40), { extraGlow: 0.4 });
