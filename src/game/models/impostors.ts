import * as THREE from 'three';
import { SP, SPECIES } from '../../data/species.ts';
import { TAU } from '../core/math.ts';
import { leafTexture } from './leafAtlas.ts';
import { withSoftLook } from './materials.ts';
import { TREE_MODELS } from './treeModels.ts';

/**
 * Далёкие деревья это плоские картинки, снятые с настоящих моделей с нескольких сторон.
 * Вместе с цветом снимаем и нормали, поэтому свет, закат и туман ложатся на них как на объёмные.
 */

const VIEWS = 8;
/** Размер одного снимка. На телефоне меньше, чтобы беречь память. */
const isPhone = matchMedia('(pointer: coarse)').matches;
const CELL_WIDTH = isPhone ? 96 : 128;
const CELL_HEIGHT = CELL_WIDTH * 2;
/** Дед-Дуб один на весь лес, его всегда рисуем целиком. */
const SPECIES_COUNT = SPECIES.filter((_, i) => i !== SP.grandpa).length;

/** Снимает либо цвет, либо нормали. */
const makeShot = (normals: boolean, leaves: boolean): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    vertexColors: true, side: leaves ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { uMap: { value: leafTexture } },
    vertexShader: /* glsl */ `
      varying vec3 vTone, vDirection;
      ${leaves ? 'varying vec2 vPicture;' : ''}
      void main() {
        vTone = color;
        vDirection = normal;
        ${leaves ? 'vPicture = uv;' : ''}
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vTone, vDirection;
      ${leaves ? 'varying vec2 vPicture; uniform sampler2D uMap;' : ''}
      void main() {
        vec4 tone = vec4(vTone, 1.0);
        ${leaves ? 'tone *= texture2D(uMap, vPicture); if (tone.a < 0.34) discard;' : 'tone.rgb *= 0.87;'}
        gl_FragColor = vec4(${normals ? 'normalize(vDirection) * 0.5 + 0.5' : 'min(tone.rgb, vec3(1.0))'}, 1.0);
      }`,
  });

const target = (srgb: boolean): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(VIEWS * CELL_WIDTH, SPECIES_COUNT * CELL_HEIGHT, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, anisotropy: 2,
  });

export interface Impostors {
  material: THREE.Material;
  /** Прямоугольник размером с дерево, свой для каждой породы. */
  geometries: (THREE.BufferGeometry | null)[];
}

let ready: Impostors | null = null;

/** Фотографирует все породы. Нужен рендерер, поэтому вызывается при создании сцены. */
export function getImpostors(gl: THREE.WebGLRenderer): Impostors {
  ready ??= shootAll(gl);
  return ready;
}

function shootAll(gl: THREE.WebGLRenderer): Impostors {
  const colors = target(true);
  const normals = target(false);
  const camera = new THREE.OrthographicCamera();
  const clearColor = gl.getClearColor(new THREE.Color());
  const clearAlpha = gl.getClearAlpha();
  const { autoClear } = gl;
  gl.autoClear = false;

  const frames = SPECIES.map((_, i) => {
    if (i === SP.grandpa) return null;
    const box = new THREE.Box3();
    let reach = 0;
    const { wood, leaves } = TREE_MODELS[i]!.near;
    for (const geometry of [wood, leaves]) {
      if (!geometry) continue;
      geometry.computeBoundingBox();
      box.union(geometry.boundingBox!);
      const p = geometry.getAttribute('position');
      for (let k = 0; k < p.count; k++) reach = Math.max(reach, Math.hypot(p.getX(k), p.getZ(k)));
    }
    return { reach: reach * 1.02, bottom: Math.max(-0.2, box.min.y), top: box.max.y * 1.01 };
  });

  for (const [buffer, isNormal] of [[colors, false], [normals, true]] as const) {
    const barkShot = makeShot(isNormal, false);
    const leafShot = makeShot(isNormal, true);
    buffer.scissorTest = true;
    let row = 0;
    frames.forEach((frame, species) => {
      if (!frame) return;
      const { wood, leaves } = TREE_MODELS[species]!.near;
      const scene = new THREE.Scene();
      scene.add(new THREE.Mesh(wood, barkShot));
      if (leaves) scene.add(new THREE.Mesh(leaves, leafShot));
      const { reach, bottom, top } = frame;
      Object.assign(camera, { left: -reach, right: reach, bottom: (bottom - top) / 2, top: (top - bottom) / 2, near: 0.1, far: 200 });
      camera.updateProjectionMatrix();
      for (let v = 0; v < VIEWS; v++) {
        const angle = (v / VIEWS) * TAU;
        const middle = (bottom + top) / 2;
        camera.position.set(Math.cos(angle) * 100, middle, Math.sin(angle) * 100);
        camera.lookAt(0, middle, 0);
        buffer.viewport.set(v * CELL_WIDTH, row * CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT);
        buffer.scissor.copy(buffer.viewport);
        gl.setRenderTarget(buffer);
        gl.setClearColor(0x000000, 0);
        gl.clear();
        gl.render(scene, camera);
      }
      row++;
    });
    barkShot.dispose();
    leafShot.dispose();
  }
  gl.setRenderTarget(null);
  gl.setClearColor(clearColor, clearAlpha);
  gl.autoClear = autoClear;

  let row = 0;
  const geometries = frames.map((frame) => {
    if (!frame) return null;
    const { reach, bottom, top } = frame;
    const plane = new THREE.PlaneGeometry(reach * 2, top - bottom).translate(0, (bottom + top) / 2, 0);
    const uv = plane.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, (row + uv.getY(i)) / SPECIES_COUNT);
    row++;
    return plane;
  });
  return { material: createMaterial(colors.texture, normals.texture), geometries };
}

function createMaterial(colors: THREE.Texture, normals: THREE.Texture): THREE.Material {
  const material = withSoftLook(
    new THREE.MeshPhongMaterial({ map: colors, alphaTest: 0.4, specular: 0x1b2016, shininess: 18 }),
    { surface: 'leaf', rim: 0.5, leafUp: 'photoUp' },
  );
  const softLook = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    softLook.call(material, shader, renderer);
    shader.uniforms.uNormals = { value: normals };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vTurn;')
      .replace(
        '#include <begin_vertex>',
        `// Поворачиваем картинку к камере и выбираем снимок с нужной стороны.
        float size = length(instanceMatrix[0].xyz);
        vec2 axisX = instanceMatrix[0].xz / size;
        vec2 axisZ = instanceMatrix[2].xz / size;
        vTurn = vec4(axisX, axisZ);
        vec2 toCamera = normalize(cameraPosition.xz - instanceMatrix[3].xz);
        vec2 local = vec2(dot(toCamera, axisX), dot(toCamera, axisZ));
        float shot = mod(floor(atan(local.y, local.x) / ${TAU.toFixed(5)} * ${VIEWS}.0 + 0.5), ${VIEWS}.0);
        vMapUv.x = (shot + uv.x) / ${VIEWS}.0;
        vec3 transformed = vec3(local.y * position.x, position.y, -local.x * position.x);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vTurn;\nuniform sampler2D uNormals;')
      .replace(
        '#include <map_fragment>',
        `vec4 photo = texture2D(map, vMapUv);
        // Фон снимка чёрный и прозрачный: делим на непрозрачность, чтобы у силуэта не было тёмной каймы.
        diffuseColor = vec4(diffuseColor.rgb * photo.rgb / max(photo.a, 0.02), photo.a);
        // На мелких копиях картинки края тают, поэтому усиливаем их: крона не худеет вдали.
        vec2 texel = vMapUv * vec2(${VIEWS * CELL_WIDTH}.0, ${SPECIES_COUNT * CELL_HEIGHT}.0);
        float level = 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel))));
        diffuseColor.a *= 1.0 + max(0.0, level) * 0.3;
        vec4 photoTurn = texture2D(uNormals, vMapUv);
        float photoUp = photoTurn.y / max(photoTurn.a, 0.02) * 2.0 - 1.0;`,
      )
      .replace(
        'normal = normalize(vNormal);',
        `vec4 photoNormal = texture2D(uNormals, vMapUv);
        vec3 baked = photoNormal.xyz / max(photoNormal.a, 0.02) * 2.0 - 1.0;
        vec3 turned = vec3(vTurn.x * baked.x + vTurn.z * baked.z, baked.y, vTurn.y * baked.x + vTurn.w * baked.z);
        normal = normalize((viewMatrix * vec4(turned, 0.0)).xyz);`,
      );
  };
  material.customProgramCacheKey = () => 'soft-impostor';
  return material;
}
