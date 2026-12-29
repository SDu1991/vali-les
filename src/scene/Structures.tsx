import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import { BatchedMesh, CanvasTexture, DoubleSide, Group, Matrix4, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { outdoorMaterial } from '../game/models/materials.ts';
import { debris, rubble, type Debris } from '../game/systems/destruction.ts';
import '../game/world/forestBuildings.ts';
import { doorMotion } from '../game/systems/buildings.ts';
import { daylight } from '../game/systems/daylight.ts';
import { doors, parts, signParts, structures, type Part } from '../game/world/structures.ts';
import { SIGNS, type SignInfo } from '../game/world/yard.ts';
import { requestShadows } from './shadowPass.ts';
import { view } from './view.ts';

const matrix = new Matrix4();
const ONE = new Vector3(1, 1, 1);
/** Сколько вторых половинок досок может лежать одновременно. */
const SPARE = 260;

/**
 * Все постройки двора рисует один BatchedMesh: у каждой детали своё место,
 * но видеокарта получает их одной командой и сама пропускает то, что за кадром.
 */
export function Structures() {
  const batch = useMemo(createBatch, []);
  const seen = useRef(-1);

  const seenDoors = useRef(-1);
  const seenView = useRef(-1);

  useFrame(() => {
    if (seenView.current !== view.stamp) {
      seenView.current = view.stamp;
      batch.hideFar();
    }
    if (seen.current === rubble.version && seenDoors.current === doorMotion.version) return;
    seen.current = rubble.version;
    seenDoors.current = doorMotion.version;
    batch.refresh();
    requestShadows();
  });

  return (
    <>
      <primitive object={batch.mesh} dispose={null} />
      {SIGNS.map((sign, i) => (
        <Follow key={sign.text + i} part={signParts[i]!}>
          <SignText {...sign} />
        </Follow>
      ))}
    </>
  );
}

/** Мелочи внутри и снаружи построек издалека не видны, м. */
const SMALL_DISTANCE = 48;

function createBatch(): { mesh: BatchedMesh; refresh: () => void; hideFar: () => void } {
  const unique = [...new Set(parts.map((p) => p.geometry))];
  const vertices = unique.reduce((sum, g) => sum + g.getAttribute('position').count, 0);
  const indices = unique.reduce((sum, g) => sum + g.index!.count, 0);
  const mesh = new BatchedMesh(parts.length + SPARE, vertices, indices, outdoorMaterial);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.sortObjects = false;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const ids = new Map(unique.map((geometry) => [geometry, mesh.addGeometry(geometry)]));
  const shapes = parts.map((part) => ids.get(part.geometry)!);
  const instances = shapes.map((shape) => mesh.addInstance(shape));
  /** Вторые половинки: создаём, когда доска сломалась, и убираем, когда её починили. */
  const halves = new Map<Part, number>();
  parts.forEach((part, i) => mesh.setMatrixAt(instances[i]!, matrix.compose(part.home, part.homeTurn, ONE)));

  /** Для каждой постройки: рисуется ли она и видны ли её мелкие детали. */
  const shown = structures.map(() => 2);
  const hideFar = (): void => {
    structures.forEach((structure, i) => {
      const distance = Math.hypot(structure.x - view.x, structure.z - view.z) - structure.radius;
      const level = structure.underground ? (distance < 45 ? 2 : 0) : view.deep ? 0 : distance > daylight.viewDistance + 15 ? 0 : distance > SMALL_DISTANCE ? 1 : 2;
      if (level === shown[i]) return;
      shown[i] = level;
      for (const part of structure.parts) {
        mesh.setVisibleAt(instances[part.id]!, level === 2 || (level === 1 && part.half.length() > 0.62));
      }
      if (level) requestShadows();
    });
  };

  const disturbed = new Set<Part>();
  const refresh = (): void => {
    for (const { part } of doors) {
      if (part.state === 'whole') mesh.setMatrixAt(instances[part.id]!, matrix.compose(part.home, part.homeTurn, ONE));
    }
    // Починенные детали возвращаем на место.
    for (const part of disturbed) {
      if (part.state !== 'whole') continue;
      mesh.setMatrixAt(instances[part.id]!, matrix.compose(part.home, part.homeTurn, ONE));
      disturbed.delete(part);
      const half = halves.get(part);
      if (half !== undefined) mesh.deleteInstance(half);
      halves.delete(part);
    }
    for (const body of debris) {
      disturbed.add(body.part);
      place(body);
    }
  };
  const place = ({ part, piece, position, turn, scale }: Debris): void => {
    matrix.compose(position, turn, scale);
    if (piece === 0) {
      mesh.setMatrixAt(instances[part.id]!, matrix);
      return;
    }
    let half = halves.get(part);
    if (half === undefined) {
      if (halves.size >= SPARE) return;
      half = mesh.addInstance(shapes[part.id]!);
      halves.set(part, half);
    }
    mesh.setMatrixAt(half, matrix);
  };
  return { mesh, refresh, hideFar };
}

/** Держит детей на детали: сломалась вывеска, вместе с ней упала и надпись. */
export function Follow({ part, children }: { part: Part; children: ReactNode }) {
  const group = useRef<Group>(null!);
  const seen = useRef(-1);
  useFrame(() => {
    if (seen.current === rubble.version) return;
    seen.current = rubble.version;
    const body = part.state === 'whole' ? undefined : debris.find((d) => d.part === part);
    group.current.position.copy(body?.position ?? part.home);
    group.current.quaternion.copy(body?.turn ?? (part.homeTurn as Quaternion));
    group.current.scale.copy(body?.scale ?? ONE);
  });
  return <group ref={group}>{children}</group>;
}

function drawSign({ text, subtitle, width, height, background, color }: SignInfo): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round((512 * height) / width);
  const context = canvas.getContext('2d')!;
  const ink = color ?? '#4a5f55';
  // Табличка со скруглёнными углами.
  const corner = Math.min(44, canvas.height * 0.24);
  context.beginPath();
  context.roundRect(2, 2, canvas.width - 4, canvas.height - 4, corner);
  context.fillStyle = background ?? '#fffaf0';
  context.fill();
  context.beginPath();
  context.roundRect(14, 14, canvas.width - 28, canvas.height - 28, corner * 0.72);
  context.strokeStyle = ink;
  context.lineWidth = 7;
  context.stroke();
  context.fillStyle = ink;
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  /** Уменьшает шрифт, пока строка не влезет в табличку. */
  const write = (line: string, y: number, maxSize: number, font: string): void => {
    let size = maxSize;
    do {
      size -= 3;
      context.font = `${size}px ${font}`;
    } while (context.measureText(line).width > 440);
    context.fillText(line, canvas.width / 2, y);
  };
  const titleY = canvas.height * (subtitle ? 0.4 : 0.53);
  write(text, titleY, Math.min(110, canvas.height * 0.55), '"Russo One", sans-serif');
  if (subtitle) write(subtitle, canvas.height * 0.74, 54, '"Rubik Variable", sans-serif');

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function SignText(props: SignInfo) {
  const texture = useMemo(() => drawSign(props), [props.text]);
  return (
    <mesh position-z={0.045}>
      <planeGeometry args={[props.width, props.height]} />
      <meshLambertMaterial
        map={texture} side={DoubleSide} alphaTest={0.5}
        emissive={0xffffff} emissiveMap={texture} emissiveIntensity={0.25}
      />
    </mesh>
  );
}
