import * as THREE from 'three';

/** Общие материалы. Их нельзя уничтожать: ими пользуется весь мир. */

/** Матовый материал, цвет берёт из вершин модели. */
export const solidMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** Топор в руках: грани ловят блики, и сталь выглядит металлической. */
export const steelMaterial = new THREE.MeshPhongMaterial({
  vertexColors: true, flatShading: true, specular: 0x8f9a9f, shininess: 28,
});

/** Находки и жёлудь слегка светятся, чтобы их было видно в траве. */
export const glowMaterial = solidMaterial.clone();
glowMaterial.emissive.set(0x7a5200);

export const windUniform = { value: 0 };

/** То же самое, но верхушка модели качается на ветру. Движение считает видеокарта. */
export const swayMaterial = solidMaterial.clone();
swayMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = windUniform;
  shader.vertexShader =
    'uniform float uTime;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 origin = vec3(0.0);
      #ifdef USE_INSTANCING
        origin = instanceMatrix[3].xyz;
      #endif
      float sway = max(0.0, position.y - 2.5) * 0.011;
      transformed.x += sin(uTime * 1.2 + origin.x * 0.21 + position.y * 0.3) * sway;
      transformed.z += cos(uTime * 0.9 + origin.z * 0.21 + position.x) * sway;`,
    );
};
