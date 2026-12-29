import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BackSide, Color, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, ShaderMaterial, Vector3 } from 'three';
import { TAU, randomRange } from '../game/core/math.ts';
import { daylight } from '../game/systems/daylight.ts';
import { view } from './view.ts';

const vertexShader = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vDirection;
  uniform vec3 uSky, uHorizon, uSunDirection, uSunColor;
  uniform float uNight;

  float hash(vec3 p) {
    return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5);
  }

  void main() {
    vec3 direction = normalize(vDirection);
    float height = pow(clamp(direction.y * 1.35, 0.0, 1.0), 0.55);
    vec3 color = mix(uHorizon, uSky, height);
    // Диск солнца и сияние вокруг него.
    float sun = max(dot(direction, uSunDirection), 0.0);
    color += uSunColor * (pow(sun, 900.0) * 2.0 + pow(sun, 14.0) * 0.28);
    // Звёзды.
    float star = step(0.9985, hash(floor(direction * 170.0)));
    color += star * uNight * smoothstep(0.05, 0.3, direction.y) * 0.8;
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Небесный купол: огромная сфера, которая всегда вокруг камеры. */
export function Sky() {
  const mesh = useRef<Mesh>(null!);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide, depthWrite: false, fog: false, vertexShader, fragmentShader,
        uniforms: {
          uSky: { value: new Color() },
          uHorizon: { value: new Color() },
          uSunDirection: { value: new Vector3() },
          uSunColor: { value: new Color() },
          uNight: { value: 0 },
        },
      }),
    [],
  );

  useFrame(({ camera }) => {
    mesh.current.position.copy(camera.position);
    const { uSky, uHorizon, uSunDirection, uSunColor, uNight } = material.uniforms;
    // Глубоко в пещере вместо неба чернота: она видна там, где ход уходит в темноту.
    const light = view.deep ? 0.012 : 1;
    uSky!.value.copy(daylight.sky).multiplyScalar(light);
    uHorizon!.value.copy(daylight.horizon).multiplyScalar(light);
    uSunDirection!.value.copy(daylight.sunDirection);
    uSunColor!.value.copy(daylight.sun).multiplyScalar(view.deep ? 0 : daylight.isMoon ? 0.35 : 1);
    uNight!.value = view.deep ? 0 : daylight.night;
  });

  return (
    <>
      <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={20} dispose={null}>
        <sphereGeometry args={[560, 24, 14]} />
      </mesh>
      <Clouds />
    </>
  );
}

const CLOUDS = 13;
const PUFFS = 4;

/** Облака из мягких шаров. Все рисуются за один вызов: сначала дальние, потом ближние. */
function Clouds() {
  const mesh = useRef<InstancedMesh>(null!);
  const puffs = useMemo(
    () =>
      Array.from({ length: CLOUDS }, (_, i) => {
        const angle = (i / CLOUDS) * TAU;
        const x = Math.cos(angle) * randomRange(170, 380);
        const y = randomRange(105, 150);
        const z = Math.sin(angle) * randomRange(170, 380);
        return Array.from({ length: PUFFS }, (_, k) => ({
          center: x, y: y + randomRange(-2, 3),
          // Облако вытянуто поперёк взгляда: из двора его видно сбоку, а не с торца.
          dx: -Math.sin(angle) * (k * 13 - 20) + randomRange(-4, 4),
          z: z + Math.cos(angle) * (k * 13 - 20) + randomRange(-4, 4),
          size: randomRange(9, 17),
        }));
      }).flat(),
    [],
  );
  const material = useMemo(() => new MeshLambertMaterial({ fog: false, transparent: true }), []);

  useFrame(({ camera }, delta) => {
    mesh.current.visible = !view.deep;
    if (view.deep) return;
    material.emissive.setHex(0x9aa3aa).multiplyScalar(1 - daylight.night * 0.93);
    material.opacity = 0.9 - daylight.night * 0.45;
    for (const puff of puffs) {
      puff.center += Math.min(delta, 0.05) * 1.1;
      if (puff.center > 420) puff.center = -420;
    }
    const away = (puff: (typeof puffs)[number]): number =>
      (puff.center - camera.position.x) ** 2 + (puff.z - camera.position.z) ** 2;
    puffs.sort((a, b) => away(b) - away(a));
    puffs.forEach(({ center, dx, y, z, size }, i) => {
      mesh.current.setMatrixAt(i, matrix.makeScale(size, size * 0.42, size).setPosition(center + dx, y, z));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, material, CLOUDS * PUFFS]} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 16]} />
    </instancedMesh>
  );
}
const matrix = new Matrix4();
