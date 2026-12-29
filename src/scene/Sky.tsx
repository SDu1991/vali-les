import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BackSide, Color, Group, Mesh, MeshLambertMaterial, ShaderMaterial, Vector3 } from 'three';
import { TAU, randomRange } from '../game/core/math.ts';
import { daylight } from '../game/systems/daylight.ts';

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
    uSky!.value.copy(daylight.sky);
    uHorizon!.value.copy(daylight.horizon);
    uSunDirection!.value.copy(daylight.sunDirection);
    uSunColor!.value.copy(daylight.sun).multiplyScalar(daylight.isMoon ? 0.35 : 1);
    uNight!.value = daylight.night;
  });

  return (
    <>
      <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={-1} dispose={null}>
        <sphereGeometry args={[560, 24, 14]} />
      </mesh>
      <Clouds />
    </>
  );
}

interface Cloud {
  position: [number, number, number];
  puffs: { position: [number, number, number]; size: number }[];
}

function createClouds(): Cloud[] {
  return Array.from({ length: 13 }, (_, i) => {
    const angle = (i / 13) * TAU;
    return {
      position: [
        Math.cos(angle) * randomRange(170, 380), randomRange(105, 150),
        Math.sin(angle) * randomRange(170, 380),
      ],
      puffs: Array.from({ length: 4 }, (_, k) => ({
        position: [k * 13 - 20 + randomRange(-4, 4), randomRange(-2, 3), randomRange(-6, 6)],
        size: randomRange(9, 17),
      })),
    };
  });
}

function Clouds() {
  const group = useRef<Group>(null!);
  const clouds = useMemo(createClouds, []);
  const material = useMemo(
    () => new MeshLambertMaterial({ fog: false, transparent: true }), [],
  );

  useFrame((_, delta) => {
    material.emissive.setHex(0x9aa3aa).multiplyScalar(1 - daylight.night * 0.93);
    material.opacity = 0.9 - daylight.night * 0.45;
    for (const cloud of group.current.children) {
      cloud.position.x += Math.min(delta, 0.05) * 1.1;
      if (cloud.position.x > 420) cloud.position.x = -420;
    }
  });

  return (
    <group ref={group}>
      {clouds.map((cloud, i) => (
        <group key={i} position={cloud.position}>
          {cloud.puffs.map((puff, k) => (
            <mesh key={k} position={puff.position} scale={[1, 0.42, 1]} material={material}>
              <sphereGeometry args={[puff.size, 28, 20]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
