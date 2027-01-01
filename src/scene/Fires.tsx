import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AddEquation, AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, CustomBlending, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial,
} from 'three';
import { ROAST } from '../data/survival.ts';
import { clock } from '../game/core/clock.ts';
import { solidMaterial } from '../game/models/materials.ts';
import { QUICK_NOISE, noiseUniform } from '../game/models/noiseTexture.ts';
import { supplyModel } from '../game/models/supplyModels.ts';
import { makeCampfire } from '../game/models/yardModel.ts';
import { fireStrength, yardFire } from '../game/systems/fires.ts';
import { useGameStore } from '../store/gameStore.ts';
import { useWorldStore, type Campfire, type Roast } from '../store/worldStore.ts';

/** Высота и ширина коробки, внутри которой горит пламя, м. */
const FLAME = { width: 1.9, height: 2.7 };

const flameVertex = /* glsl */ `
  varying vec3 vPosition;
  varying vec3 vCamera;
  void main() {
    vPosition = position;
    // Камера в координатах костра: из неё пускаем лучи.
    vCamera = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/**
 * Объёмное пламя. Для каждой точки экрана луч проходит сквозь коробку с огнём
 * и по дороге собирает свет: где горячо и густо, там ярче. Шум быстро несётся вверх,
 * поэтому языки отрываются и гаснут, как у настоящего костра.
 */
const flameFragment = /* glsl */ `
  varying vec3 vPosition;
  varying vec3 vCamera;
  uniform float uTime, uStrength, uSeed;
  uniform int uSteps;
  ${QUICK_NOISE}

  float turbulence(vec3 p) {
    float v = quickNoise(p) * 0.55;
    p = p * 2.07 + vec3(0.0, -uTime * 1.1, 0.0);
    v += quickNoise(p) * 0.29;
    p = p * 2.11 + vec3(0.0, -uTime * 1.7, 0.0);
    return v + quickNoise(p) * 0.16;
  }

  /** Насколько горячо в точке, 0…1. */
  float heat(vec3 p) {
    float h = p.y / ${(FLAME.height * 0.88).toFixed(2)};
    if (h < 0.0 || h > 1.0) return 0.0;
    // Пламя покачивается целиком, чем выше, тем сильнее.
    float sway = h * h * 0.55;
    p.x += (quickNoise(vec3(p.y * 1.1 - uTime * 1.5, uSeed, 3.0)) - 0.5) * sway * 1.6;
    p.z += (quickNoise(vec3(7.0, uSeed, p.y * 1.1 - uTime * 1.3)) - 0.5) * sway * 1.6;
    float r = length(p.xz);
    // Внизу очаг широкий, кверху сходится в острые языки.
    float width = 0.56 * pow(1.0 - h, 0.62) * smoothstep(-0.12, 0.13, h) + 0.02;
    // Далеко от языков жара точно нет: шум здесь можно не считать.
    if (r > width * 1.0 + 0.95) return 0.0;
    float n = turbulence(vec3(p.x * 2.5, p.y * 1.35 - uTime * 2.7, p.z * 2.5) + uSeed);
    float body = 1.0 - r / width;
    return clamp(body * 0.95 + (n - 0.52) * (1.15 + h * 2.7) - h * h * 0.5, 0.0, 1.0);
  }

  /** Цвет раскалённого газа: от тёмно-красного через оранжевый к жёлто-белому. */
  vec3 glow(float t) {
    vec3 color = mix(vec3(0.42, 0.03, 0.0), vec3(1.0, 0.2, 0.02), smoothstep(0.0, 0.32, t));
    color = mix(color, vec3(1.0, 0.52, 0.08), smoothstep(0.25, 0.58, t));
    return mix(color, vec3(1.0, 0.87, 0.5), smoothstep(0.55, 0.95, t));
  }

  void main() {
    vec3 direction = normalize(vPosition - vCamera);
    vec3 half3 = vec3(${(FLAME.width / 2).toFixed(2)}, ${(FLAME.height / 2).toFixed(2)}, ${(FLAME.width / 2).toFixed(2)});
    vec3 center = vec3(0.0, half3.y, 0.0);
    vec3 inv = 1.0 / direction;
    vec3 a = (center - half3 - vCamera) * inv;
    vec3 b = (center + half3 - vCamera) * inv;
    vec3 lo = min(a, b);
    vec3 hi = max(a, b);
    float start = max(max(max(lo.x, lo.y), lo.z), 0.0);
    float end = min(min(hi.x, hi.y), hi.z);
    if (end <= start) discard;

    float stepSize = (end - start) / float(uSteps);
    // Случайный сдвиг начала луча убирает полосы.
    float t = start + stepSize * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 light = vec3(0.0);
    float thickness = 0.0;
    for (int i = 0; i < 40; i++) {
      if (i >= uSteps) break;
      vec3 p = vCamera + direction * t;
      float q = heat(p);
      if (q > 0.01) {
        float density = q * q * stepSize;
        // Синеватое основание, где газ только загорается.
        vec3 base = vec3(0.12, 0.2, 0.65) * (1.0 - smoothstep(0.0, 0.3, p.y)) * (1.0 - q) * 0.5;
        light += (glow(q) * (1.0 + q * 2.4) + base) * density * 3.7 * exp(-thickness * 0.9);
        thickness += density * 3.2;
      }
      t += stepSize;
    }
    float alpha = (1.0 - exp(-thickness * 1.25)) * uStrength;
    gl_FragColor = vec4(light * uStrength, alpha * 0.55);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Угли: трещины светятся и медленно «дышат». */
const coalFragment = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime, uStrength, uSeed;
  ${QUICK_NOISE}
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float lumps = quickNoise(vec3(p * 5.5, uSeed));
    float cracks = 1.0 - abs(quickNoise(vec3(p * 9.0, uSeed + 5.0)) * 2.0 - 1.0);
    float breath = 0.65 + 0.35 * quickNoise(vec3(p * 2.2, uTime * 0.45 + uSeed));
    float hot = smoothstep(0.45, 0.95, cracks * 0.7 + (1.0 - r) * 0.62) * breath * uStrength;
    vec3 ash = mix(vec3(0.09, 0.075, 0.07), vec3(0.34, 0.31, 0.29), lumps);
    vec3 color = ash + mix(vec3(1.0, 0.14, 0.02), vec3(1.0, 0.62, 0.2), hot) * hot * 2.4;
    float alpha = 1.0 - smoothstep(0.72, 1.0, r + (lumps - 0.5) * 0.35);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const uvVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/** Искры: каждая сама считает свой путь по времени, процессор не участвует. */
const emberVertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime, uStrength, uScale;
  varying float vLife;
  void main() {
    float life = fract(uTime * (0.22 + aSeed.x * 0.3) + aSeed.y);
    vLife = life;
    float height = 0.35 + life * (1.6 + aSeed.z * 2.6);
    float swirl = life * (3.0 + aSeed.w * 5.0) + aSeed.y * 40.0;
    float spread = 0.12 + life * (0.25 + aSeed.x * 0.75);
    vec3 p = vec3(cos(swirl) * spread + sin(uTime + aSeed.z * 9.0) * life * 0.3, height, sin(swirl) * spread);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = uScale * (0.012 + aSeed.w * 0.018) * (1.0 - life * 0.7) * uStrength / -view.z;
  }`;

const emberFragment = /* glsl */ `
  varying float vLife;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = smoothstep(1.0, 0.0, d);
    vec3 color = mix(vec3(1.0, 0.75, 0.35), vec3(1.0, 0.25, 0.05), vLife);
    gl_FragColor = vec4(color * core * core * 2.6 * (1.0 - vLife * vLife), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Дым: клубы всегда повёрнуты к камере, растут и растворяются. */
const smokeVertex = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime, uRise;
  varying vec2 vUv;
  varying float vLife;
  varying float vSeed;
  void main() {
    float life = fract(uTime * 0.085 * (0.8 + aSeed.x * 0.4) + aSeed.y);
    vLife = life;
    vSeed = aSeed.z * 17.0;
    vUv = uv;
    float lift = life * uRise;
    vec3 center = vec3(
      sin(uTime * 0.3 + aSeed.x * 6.0) * lift * 0.12 + lift * 0.16,
      lift, cos(uTime * 0.26 + aSeed.z * 6.0) * lift * 0.12);
    float size = 0.35 + life * uRise * 0.36;
    float turn = aSeed.y * 6.28 + life * 1.6;
    vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size;
    vec4 view = modelViewMatrix * vec4(center, 1.0);
    view.xy += corner;
    gl_Position = projectionMatrix * view;
  }`;

const smokeFragment = /* glsl */ `
  varying vec2 vUv;
  varying float vLife;
  varying float vSeed;
  uniform float uTime, uStrength;
  ${QUICK_NOISE}
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float cloud = quickNoise(vec3(p * 1.7 + vSeed, uTime * 0.22)) * 0.65 + quickNoise(vec3(p * 4.1 + vSeed, uTime * 0.35)) * 0.35;
    float alpha = smoothstep(1.0, 0.15, length(p) + (0.5 - cloud) * 1.1);
    alpha *= smoothstep(0.0, 0.12, vLife) * pow(1.0 - vLife, 1.6) * 0.3 * uStrength;
    gl_FragColor = vec4(mix(vec3(0.5, 0.47, 0.46), vec3(0.83, 0.84, 0.86), vLife + cloud * 0.3), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const EMBERS = 46;
const PUFFS = 12;

const flameGeometry = new BoxGeometry(FLAME.width, FLAME.height, FLAME.width).translate(0, FLAME.height / 2, 0);
const coalGeometry = new CircleGeometry(0.66, 40).rotateX(-Math.PI / 2);

function createEmbers(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(EMBERS * 3), 3));
  geometry.setAttribute('aSeed', new BufferAttribute(Float32Array.from({ length: EMBERS * 4 }, Math.random), 4));
  return geometry;
}

function createPuffs(): InstancedBufferGeometry {
  const plane = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setAttribute('uv', plane.getAttribute('uv'));
  const seeds = Float32Array.from({ length: PUFFS * 3 }, (_, i) =>
    i % 3 === 1 ? Math.floor(i / 3) / PUFFS : Math.random());
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 3));
  geometry.instanceCount = PUFFS;
  return geometry;
}

const emberGeometry = createEmbers();
const smokeGeometry = createPuffs();

function createMaterials(seed: number) {
  const uniforms = {
    uTime: { value: 0 }, uStrength: { value: 1 }, uSeed: { value: seed }, uSteps: { value: 26 }, uScale: { value: 900 },
    uNoise: noiseUniform,
  };
  return {
    uniforms,
    flame: new ShaderMaterial({
      uniforms, vertexShader: flameVertex, fragmentShader: flameFragment, transparent: true, depthWrite: false,
      // Огонь прибавляет свет к тому, что за ним, и чуть-чуть его закрывает.
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }),
    coals: new ShaderMaterial({ uniforms, vertexShader: uvVertex, fragmentShader: coalFragment, transparent: true, depthWrite: false }),
    embers: new ShaderMaterial({
      uniforms, vertexShader: emberVertex, fragmentShader: emberFragment, transparent: true, depthWrite: false,
      blending: AdditiveBlending,
    }),
  };
}

function Fire({ fire }: { fire: Campfire }) {
  const root = useRef<Group>(null!);
  const materials = useMemo(() => createMaterials((fire.id % 13) * 3.7), [fire.id]);

  useFrame(({ camera, size, gl }) => {
    const distance = Math.hypot(camera.position.x - fire.x, camera.position.z - fire.z);
    root.current.visible = distance < 110;
    const { uTime, uStrength, uSteps, uScale } = materials.uniforms;
    uTime.value = clock.time;
    uStrength.value = fireStrength(fire);
    // Издалека хватает грубого огня.
    const best = [28, 20, 14, 10][useGameStore.getState().quality]!;
    uSteps.value = distance > 25 ? Math.min(12, best) : best;
    uScale.value = size.height * gl.getPixelRatio();
  });

  return (
    <group position={[fire.x, fire.y, fire.z]} scale={fire.size} dispose={null}>
      <group ref={root}>
        <mesh geometry={coalGeometry} material={materials.coals} position-y={0.07} renderOrder={1} />
        <mesh geometry={flameGeometry} material={materials.flame} position-y={0.06} renderOrder={4} />
        <points geometry={emberGeometry} material={materials.embers} frustumCulled={false} renderOrder={5} />
      </group>
      <Smoke position={[0, 1.7, 0]} rise={7} strength={() => 0.8 * fireStrength(fire)} />
    </group>
  );
}

interface SmokeProps {
  position: [number, number, number];
  /** На какую высоту поднимается, м. */
  rise: number;
  strength: () => number;
}

/** Столб дыма: над костром и из печных труб. */
export function Smoke({ position, rise, strength }: SmokeProps) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uStrength: { value: 1 }, uRise: { value: rise }, uNoise: noiseUniform },
        vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true, depthWrite: false,
      }),
    [rise],
  );
  useFrame(() => {
    material.uniforms.uTime!.value = clock.time;
    material.uniforms.uStrength!.value = strength();
  });
  return (
    <mesh geometry={smokeGeometry} material={material} position={position} frustumCulled={false} renderOrder={3} dispose={null} />
  );
}

/** Мясо на вертеле: румянится, а потом чернеет. */
function RoastView({ roast }: { roast: Roast }) {
  const meat = useRef<Mesh>(null!);
  const { fire, slot } = roast;
  const angle = slot * (Math.PI / 2) + 0.5;
  useFrame(() => {
    const stage = roast.time >= ROAST.burnt ? 'burntMeat' : roast.time >= ROAST.done * 0.7 ? (roast.what === 'rawFish' ? 'friedFish' : 'friedMeat') : roast.what;
    meat.current.geometry = supplyModel(stage);
    meat.current.rotation.x = fire.fuel > 0 ? roast.time * 1.4 : 0;
  });
  return (
    <group
      position={[fire.x + Math.cos(angle) * 0.42, fire.y + 0.62, fire.z + Math.sin(angle) * 0.42]}
      rotation-y={-angle} dispose={null}
    >
      <mesh material={solidMaterial} geometry={supplyModel('stick')} scale={[1.7, 0.35, 0.25]} position={[0.45, -0.26, 0]} rotation-z={-0.7} />
      <mesh ref={meat} geometry={supplyModel(roast.what)} material={solidMaterial} scale={0.62} castShadow />
    </group>
  );
}

/** Все костры: вечный во дворе и разведённые игроком. */
export function Fires() {
  const campfires = useWorldStore((s) => s.campfires);
  const roasts = useWorldStore((s) => s.roasts);
  const wood = useMemo(makeCampfire, []);
  return (
    <>
      <Fire fire={yardFire} />
      {roasts.map((roast) => <RoastView key={roast.id} roast={roast} />)}
      {campfires.map((fire) => (
        <group key={fire.id}>
          <mesh
            geometry={wood} material={solidMaterial} position={[fire.x, fire.y, fire.z]} scale={fire.size}
            castShadow receiveShadow dispose={null}
          />
          <Fire fire={fire} />
        </group>
      ))}
    </>
  );
}
