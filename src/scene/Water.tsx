import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Fog, ShaderMaterial, Vector3 } from 'three';
import { clock } from '../game/core/clock.ts';
import { QUICK_NOISE, noiseUniform } from '../game/models/noiseTexture.ts';
import { daylight } from '../game/systems/daylight.ts';
import { waterSurface, type WaterSurface } from '../game/world/waterSurface.ts';

/**
 * Вода: рябь бежит по течению, у берега прозрачно и пена, на глубине темно,
 * под острым углом отражается небо, а в волнах блестит солнце.
 */

const vertexShader = /* glsl */ `
  attribute vec4 aWater; // течение x, z; глубина; пенистость
  varying vec3 vPlace;
  varying vec4 vWater;
  varying float vFar;
  void main() {
    vPlace = position;
    vWater = aWater;
    vec4 view = viewMatrix * vec4(position, 1.0);
    vFar = -view.z;
    gl_Position = projectionMatrix * view;
  }`;

const fragmentShader = /* glsl */ `
  varying vec3 vPlace;
  varying vec4 vWater;
  varying float vFar;
  uniform float uTime, uLight, uFogNear, uFogFar;
  uniform vec3 uSky, uHorizon, uSun, uSunDirection, uFog;
  ${QUICK_NOISE}

  float waves(vec2 p, float t) {
    return quickNoise(vec3(p * 0.55, t * 0.45)) * 0.6 + quickNoise(vec3(p * 1.7 + 9.0, t * 0.8)) * 0.3
      + quickNoise(vec3(p * 4.6, t * 1.2)) * 0.1;
  }

  void main() {
    vec2 flow = vWater.xy;
    float depth = vWater.z;
    // Рябь уносит течением. Два слоя по очереди начинают заново, поэтому картинка не растягивается.
    float phase = fract(uTime * 0.23);
    float other = fract(phase + 0.5);
    float blend = abs(phase * 2.0 - 1.0);
    vec2 a = vPlace.xz - flow * phase * 4.3;
    vec2 b = vPlace.xz - flow * other * 4.3 + 17.0;
    float height = mix(waves(a, uTime), waves(b, uTime), blend);
    float e = 0.18;
    float dx = mix(waves(a + vec2(e, 0.0), uTime), waves(b + vec2(e, 0.0), uTime), blend) - height;
    float dz = mix(waves(a + vec2(0.0, e), uTime), waves(b + vec2(0.0, e), uTime), blend) - height;
    float calm = 1.0 - smoothstep(20.0, 120.0, vFar) * 0.75;
    vec3 normal = normalize(vec3(-dx * 2.6 * calm, 1.0, -dz * 2.6 * calm));

    vec3 toEye = normalize(cameraPosition - vPlace);
    if (!gl_FrontFacing) {
      // Вид из-под воды: над головой светлое окно в небо, а дальше поверхность отражает глубину.
      float up = -dot(normal, toEye);
      float window = smoothstep(0.52, 0.78, up + (height - 0.5) * 0.22);
      float glint = pow(smoothstep(0.55, 0.95, height), 2.0);
      vec3 outside = mix(uHorizon, uSky, 0.35) * (0.72 + glint * 0.9);
      outside += uSun * pow(max(dot(-toEye + vec3(dx, 0.0, dz) * 0.9, uSunDirection), 0.0), 26.0) * 1.4;
      vec3 inner = uFog * (0.75 + glint * 0.8);
      vec3 seen = mix(inner, outside, window);
      seen = mix(seen, uFog, smoothstep(uFogNear, uFogFar, vFar) * (1.0 - window * 0.35));
      gl_FragColor = vec4(seen, mix(1.0, 0.7, window));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    float fresnel = 0.05 + 0.95 * pow(1.0 - max(dot(normal, toEye), 0.0), 4.0);
    vec3 mirror = reflect(-toEye, normal);
    vec3 sky = mix(uHorizon, uSky, pow(clamp(mirror.y * 1.4, 0.0, 1.0), 0.6));
    vec3 body = mix(mix(vec3(0.47, 0.78, 0.72), vec3(0.1, 0.4, 0.47), smoothstep(0.0, 2.6, depth)), vec3(0.03, 0.17, 0.25), smoothstep(2.6, 10.0, depth)) * uLight;
    vec3 color = mix(body, sky, fresnel * 0.82);
    color += uSun * pow(max(dot(mirror, uSunDirection), 0.0), 240.0) * 1.7;

    // Пена у кромки и на перекатах.
    float lace = quickNoise(vec3(a * 2.6, uTime * 0.5)) * 0.6 + quickNoise(vec3(a * 7.0, uTime)) * 0.4;
    float edge = (1.0 - smoothstep(0.02, 0.3, depth)) * smoothstep(0.42, 0.62, lace + sin(uTime * 1.3 + vPlace.x) * 0.05);
    float rapid = vWater.w * smoothstep(0.62 - vWater.w * 0.24, 0.8 - vWater.w * 0.1, lace);
    float foam = clamp(edge * 0.55 + rapid, 0.0, 1.0);
    color = mix(color, vec3(0.95, 0.98, 1.0) * (0.35 + uLight * 0.65), foam);

    // Чем глубже и чем острее угол, тем меньше видно дно: на отмели различимы рыбы и водоросли.
    float path = depth / max(0.3, toEye.y);
    float alpha = smoothstep(0.0, 0.12, depth) * (0.4 + 0.57 * (1.0 - exp(-path * 0.42)));
    alpha = max(alpha, max(foam * 0.8, fresnel * 0.8 * smoothstep(0.0, 0.1, depth)));
    color = mix(color, uFog, smoothstep(uFogNear, uFogFar, vFar));
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function toGeometry({ positions, water, index }: WaterSurface): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aWater', new BufferAttribute(water, 4));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

export function Water() {
  const parts = useMemo(() => waterSurface().map(toGeometry), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader, fragmentShader, transparent: true, depthWrite: false, side: DoubleSide,
        uniforms: {
          uTime: { value: 0 }, uLight: { value: 1 }, uFogNear: { value: 20 }, uFogFar: { value: 200 },
          uSky: { value: new Color() }, uHorizon: { value: new Color() }, uSun: { value: new Color() }, uFog: { value: new Color() },
          uSunDirection: { value: new Vector3() }, uNoise: noiseUniform,
        },
      }),
    [],
  );

  useFrame(({ scene }) => {
    const u = material.uniforms;
    u.uTime!.value = clock.time;
    u.uLight!.value = 1 - daylight.night * 0.72;
    u.uSky!.value.copy(daylight.sky);
    u.uHorizon!.value.copy(daylight.horizon);
    u.uSun!.value.copy(daylight.sun);
    u.uSunDirection!.value.copy(daylight.sunDirection);
    if (scene.fog instanceof Fog) {
      u.uFog!.value.copy(scene.fog.color);
      u.uFogNear!.value = scene.fog.near;
      u.uFogFar!.value = scene.fog.far;
    }
  });

  return (
    <>
      {parts.map((geometry, i) => (
        <mesh key={i} geometry={geometry} material={material} matrixAutoUpdate={false} renderOrder={1} dispose={null} />
      ))}
    </>
  );
}
