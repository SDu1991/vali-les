import * as THREE from 'three';

const bits = new Float32Array(1);
const bitsAsInt = new Int32Array(bits.buffer);

/**
 * Собирает геометрию, в которой одинаковые вершины хранятся один раз.
 * Видеокарта тогда считает каждую вершину однажды, а не до шести раз.
 */
export function weld(attributes: Record<string, { data: number[]; size: number }>): THREE.BufferGeometry {
  const lists = Object.values(attributes);
  const count = lists[0]!.data.length / lists[0]!.size;
  const index = new Uint32Array(count);
  /** Номер вершины в исходном списке для каждой оставленной. */
  const kept = new Uint32Array(count);
  let unique = 0;

  // Хеш-таблица с открытой адресацией: на порядок быстрее Map со строками.
  let capacity = 16;
  while (capacity < count * 2) capacity *= 2;
  const table = new Int32Array(capacity).fill(-1);

  const same = (a: number, b: number): boolean => {
    for (const { data, size } of lists) {
      for (let c = 0; c < size; c++) if (data[a * size + c] !== data[b * size + c]) return false;
    }
    return true;
  };

  for (let i = 0; i < count; i++) {
    let hash = 17;
    for (const { data, size } of lists) {
      for (let c = 0; c < size; c++) {
        bits[0] = data[i * size + c]!;
        hash = Math.imul(hash ^ bitsAsInt[0]!, 0x9e3779b1);
        hash ^= hash >>> 15;
      }
    }
    let slot = hash & (capacity - 1);
    while (table[slot]! >= 0 && !same(kept[table[slot]!]!, i)) slot = (slot + 1) & (capacity - 1);
    if (table[slot]! < 0) {
      table[slot] = unique;
      kept[unique++] = i;
    }
    index[i] = table[slot]!;
  }

  const geometry = new THREE.BufferGeometry();
  for (const [name, { data, size }] of Object.entries(attributes)) {
    const packed = new Float32Array(unique * size);
    for (let i = 0; i < unique; i++) {
      for (let c = 0; c < size; c++) packed[i * size + c] = data[kept[i]! * size + c]!;
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(packed, size));
  }
  geometry.setIndex(new THREE.BufferAttribute(unique < 65536 ? Uint16Array.from(index) : index, 1));
  return geometry;
}
