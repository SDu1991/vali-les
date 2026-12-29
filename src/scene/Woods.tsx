import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { clock } from '../game/core/clock.ts';
import { makeBoulders } from '../game/models/forestProps.ts';
import { leafMaterial, solidMaterial, stoneMaterial, swayBarkMaterial } from '../game/models/materials.ts';
import { makeStake } from '../game/models/neighbourModels.ts';
import { UP } from '../game/models/ModelBuilder.ts';
import { TREE_MODELS } from '../game/models/treeModels.ts';
import { guideline, type FellPlan } from '../game/systems/fellPlan.ts';
import { MAX_ROCKS, rocks } from '../game/systems/landslides.ts';
import { player } from '../game/systems/player.ts';
import { groundHeight, waterLevelAt } from '../game/world/terrain.ts';
import { useWorldStore, type Sapling } from '../store/worldStore.ts';
import { InstanceList } from './instances.ts';

/** Живой лес: растущие саженцы, камни оползня и дорожка, по которой упадёт дерево. */
export function Woods() {
  return (
    <>
      <Saplings />
      <Rocks />
      <Guideline />
    </>
  );
}

const SAPLING_DISTANCE = 75;

function Saplings() {
  const saplings = useWorldStore((s) => s.saplings);
  const stake = useMemo(makeStake, []);
  return (
    <group dispose={null}>
      {saplings.map((sapling) => <Growing key={sapling.tree.id} sapling={sapling} stake={stake} />)}
    </group>
  );
}

function Growing({ sapling, stake }: { sapling: Sapling; stake: BufferGeometry }) {
  const root = useRef<Group>(null!);
  const plant = useRef<Group>(null!);
  const { tree, species } = sapling;
  const { wood, leaves } = TREE_MODELS[species]!.middle;
  useFrame(() => {
    root.current.visible = Math.hypot(tree.x - player.x, tree.z - player.z) < SAPLING_DISTANCE;
    // Сначала тянется вверх быстро, потом медленнее.
    plant.current.scale.setScalar(tree.scale * (0.07 + 0.93 * sapling.growth ** 0.8));
  });
  return (
    <group ref={root} position={[tree.x, tree.y, tree.z]} rotation-y={tree.rotation}>
      <mesh geometry={stake} material={solidMaterial} castShadow />
      <group ref={plant}>
        <mesh geometry={wood} material={swayBarkMaterial} castShadow />
        {leaves && <mesh geometry={leaves} material={leafMaterial} castShadow />}
      </group>
    </group>
  );
}

const matrix = new Matrix4();
const turn = new Quaternion();
const spin = new Quaternion();
const position = new Vector3();
const size = new Vector3();
const AXIS_X = new Vector3(1, 0, 0);

function Rocks() {
  const list = useMemo(() => {
    const result = new InstanceList([[makeBoulders()[0]!.far, stoneMaterial]], MAX_ROCKS, true);
    result.meshes[0]!.castShadow = result.meshes[0]!.receiveShadow = true;
    return result;
  }, []);
  const matrices = useMemo(() => new Float32Array(MAX_ROCKS * 16), []);
  const colors = useMemo(() => {
    const array = new Float32Array(MAX_ROCKS * 3);
    for (let i = 0; i < MAX_ROCKS; i++) new Color(0xa89a86).multiplyScalar(0.85 + (i % 5) * 0.06).toArray(array, i * 3);
    return array;
  }, []);
  const drawn = useRef(0);
  useFrame(() => {
    if (!rocks.length && !drawn.current) return;
    drawn.current = rocks.length;
    list.clear();
    rocks.forEach((rock, i) => {
      turn.setFromAxisAngle(UP, rock.yaw).multiply(spin.setFromAxisAngle(AXIS_X, rock.rolled));
      // Отлежавшись, камень уходит в землю.
      const sink = Math.min(1, rock.life);
      matrix.compose(position.set(rock.x, rock.y - (1 - sink) * rock.size, rock.z), turn, size.setScalar(rock.size * sink)).toArray(matrices, i * 16);
      list.push(matrices, i, colors);
    });
    list.flush();
  });
  return <primitive object={list.meshes[0]!} dispose={null} />;
}

/* ---------- Дорожка падения ---------- */

const STEPS = 26;
const COLORS = { good: new Color(0x3fd04a), bad: new Color(0xff5a4a), plain: new Color(0xffd98a) };

/** Полоса лежит на земле и повторяет её изгибы, на конце стрелка. */
function Guideline() {
  const ref = useRef<Mesh>(null!);
  const seen = useRef(-1);
  const { geometry, material } = useMemo(() => {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array((STEPS + 1) * 2 * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < STEPS; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    shape.setIndex(index);
    return {
      geometry: shape,
      material: new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, fog: false }),
    };
  }, []);
  useFrame(() => {
    const { plan, version } = guideline;
    ref.current.visible = plan !== null;
    if (!plan) return;
    if (seen.current !== version) {
      seen.current = version;
      lay(geometry, plan);
      material.color.copy(COLORS[plan.mood]);
    }
    const pulse = plan.mood === 'bad' ? 0.14 * Math.sin(clock.time * 9) : 0.05 * Math.sin(clock.time * 3);
    material.opacity = (plan.ready ? 0.6 : 0.3) + pulse;
  });
  return <mesh ref={ref} geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={8} />;
}

function lay(geometry: BufferGeometry, { tree, x: dx, z: dz }: FellPlan): void {
  const points = geometry.getAttribute('position');
  const length = tree.height * 0.78;
  const body = Math.max(0.16, tree.radius);
  const head = Math.max(0.7, tree.radius * 2.2);
  for (let i = 0; i <= STEPS; i++) {
    // Последние три шага это наконечник: два ряда точек стоят в одном месте, и стрелка сразу расширяется.
    const shaft = STEPS - 3;
    const t = i <= shaft ? (i / shaft) * 0.88 : 0.88 + ((i - shaft - 1) / 2) * 0.12;
    const half = i <= shaft ? body : head * (1 - (i - shaft - 1) / 2);
    const along = tree.radius + 0.3 + length * t;
    for (const side of [0, 1]) {
      const x = tree.x + dx * along - dz * half * (side ? 1 : -1);
      const z = tree.z + dz * along + dx * half * (side ? 1 : -1);
      points.setXYZ(i * 2 + side, x, Math.max(groundHeight(x, z), waterLevelAt(x, z)) + 0.13, z);
    }
  }
  points.needsUpdate = true;
}
