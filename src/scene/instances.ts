import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type BufferGeometry, type Material } from 'three';

/**
 * Список копий, который каждый раз заполняется заново: clear, push, push, flush.
 * Несколько сеток (ствол и листва) пользуются одними и теми же матрицами.
 */
export class InstanceList {
  readonly meshes: InstancedMesh[];
  private readonly matrices: InstancedBufferAttribute;
  private readonly colors: InstancedBufferAttribute | null;
  private count = 0;

  constructor(parts: [geometry: BufferGeometry, material: Material][], readonly capacity: number, colored = false) {
    this.matrices = new InstancedBufferAttribute(new Float32Array(capacity * 16), 16).setUsage(DynamicDrawUsage);
    this.colors = colored
      ? new InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3).setUsage(DynamicDrawUsage) : null;
    this.meshes = parts.map(([geometry, material]) => {
      const mesh = new InstancedMesh(geometry, material, 0);
      mesh.instanceMatrix = this.matrices;
      if (this.colors) mesh.instanceColor = this.colors;
      mesh.count = 0;
      mesh.visible = false;
      // Невидимое мы отсеяли сами, повторно проверять не нужно.
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      return mesh;
    });
  }

  clear(): void {
    this.count = 0;
  }

  /** Копирует матрицу (и цвет) номер index из большого общего массива. */
  push(matrices: Float32Array, index: number, colors?: Float32Array): void {
    if (this.count >= this.capacity) return;
    const target = this.matrices.array;
    for (let from = index * 16, to = this.count * 16, end = from + 16; from < end; from++, to++) {
      target[to] = matrices[from]!;
    }
    if (colors && this.colors) {
      for (let c = 0; c < 3; c++) this.colors.array[this.count * 3 + c] = colors[index * 3 + c]!;
    }
    this.count++;
  }

  /** Отправляет на видеокарту только заполненную часть. */
  flush(): void {
    for (const attribute of [this.matrices, this.colors]) {
      if (!attribute || !this.count) continue;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    for (const mesh of this.meshes) {
      mesh.count = this.count;
      mesh.visible = this.count > 0;
    }
  }
}
