import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Color, DoubleSide, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { clock } from '../game/core/clock.ts';
import { hash2 } from '../game/core/math.ts';
import { cave } from '../game/systems/caves.ts';
import { daylight } from '../game/systems/daylight.ts';
import { groundHeight } from '../game/world/terrain.ts';

/** Лучи солнца, пробившиеся сквозь кроны. Это полупрозрачные ленты, вытянутые к солнцу. */

const COUNT = 26;
const CELL = 11;
const LENGTH = 17;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying float vFade;
  varying float vSeed;
  uniform float uTime;
  void main() {
    vUv = uv;
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vec4 view = viewMatrix * world;
    vSeed = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.19;
    // Вплотную и вдали луч исчезает, чтобы не было видно плоскости.
    float distance = length(view.xyz);
    vFade = smoothstep(2.0, 7.0, distance) * (1.0 - smoothstep(24.0, 40.0, distance));
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  varying float vFade;
  varying float vSeed;
  uniform float uTime, uStrength;
  uniform vec3 uColor;
  void main() {
    float across = sin(vUv.x * 3.14159);
    float streaks = 0.65 + 0.35 * sin(vUv.x * 21.0 + vSeed * 9.0 + sin(uTime * 0.25 + vSeed) * 1.4);
    float along = smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float breathe = 0.6 + 0.4 * sin(uTime * 0.4 + vSeed * 5.0);
    float alpha = across * across * streaks * along * breathe * vFade * uStrength;
    gl_FragColor = vec4(uColor * alpha, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const UP = new Vector3(0, 1, 0);

export function SunShafts() {
  const ref = useRef<InstancedMesh>(null!);
  const planted = useRef({ x: Infinity, z: Infinity, sun: new Vector3() });
  const geometry = useMemo(() => new PlaneGeometry(1, 1), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending,
        side: DoubleSide,
        uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uColor: { value: new Color() } },
      }),
    [],
  );

  useFrame(({ camera }) => {
    const { uTime, uStrength, uColor } = material.uniforms;
    uTime!.value = clock.time;
    uStrength!.value = (1 - daylight.night) * 0.13;
    uColor!.value.copy(daylight.sun);
    ref.current.visible = daylight.night < 0.9 && cave.dark < 0.4;
    const { x, z } = camera.position;
    const moved = Math.hypot(x - planted.current.x, z - planted.current.z) > 4;
    if (!moved && planted.current.sun.distanceTo(daylight.sunDirection) < 0.02) return;
    planted.current = { x, z, sun: daylight.sunDirection.clone() };

    const matrix = new Matrix4();
    const position = new Vector3();
    const tilt = new Quaternion().setFromUnitVectors(UP, daylight.sunDirection);
    const turn = new Quaternion();
    const scale = new Vector3();
    let index = 0;
    const reach = 3;
    const column = Math.floor(x / CELL);
    const row = Math.floor(z / CELL);
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        const roll = hash2(column + i + 400, row + j + 300);
        if (roll > 0.5 || index >= COUNT) continue;
        const sx = (column + i + hash2(column + i, row + j)) * CELL;
        const sz = (row + j + hash2(row + j, column + i)) * CELL;
        if (Math.hypot(sx, sz) < 32) continue; // Во дворе нет крон.
        position.set(sx, groundHeight(sx, sz), sz).addScaledVector(daylight.sunDirection, LENGTH * 0.42);
        turn.setFromAxisAngle(UP, roll * 12.6);
        scale.set(0.8 + roll * 3.4, LENGTH, 1);
        ref.current.setMatrixAt(index++, matrix.compose(position, tilt.clone().multiply(turn), scale));
      }
    }
    ref.current.count = index;
    ref.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geometry, material, COUNT]} frustumCulled={false} dispose={null} />;
}
