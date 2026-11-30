import * as THREE from "three";

export class RibbonTrail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly points: THREE.Vector3[] = [];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly segmentCount: number;
  private baseWidth: number;
  private readonly headColor = new THREE.Color(0xfff4b0);
  private readonly tailColor = new THREE.Color(0xffb838);

  constructor(segmentCount = 24, baseWidth = 0.28) {
    this.segmentCount = segmentCount;
    this.baseWidth = baseWidth;

    const vertexCount = segmentCount * 2;
    this.positions = new Float32Array(vertexCount * 3);
    this.colors = new Float32Array(vertexCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < segmentCount - 1; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));
    geometry.setIndex(indices);

    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < segmentCount; i += 1) {
      this.points.push(new THREE.Vector3(0, -100, 0));
    }
  }

  reset(x: number, y: number, z: number): void {
    for (const pt of this.points) {
      pt.set(x, y, z);
    }
    this.syncGeometry();
  }

  setStyle(headHex: number, tailHex: number, width: number, opacity: number): void {
    this.headColor.setHex(headHex);
    this.tailColor.setHex(tailHex);
    this.baseWidth = width;
    this.mesh.material.opacity = opacity;
  }

  update(headX: number, headY: number, headZ: number, worldDeltaZ: number): void {
    for (let i = this.segmentCount - 1; i > 0; i -= 1) {
      this.points[i].copy(this.points[i - 1]);
      this.points[i].z += worldDeltaZ;
    }
    this.points[0].set(headX, headY, headZ);
    this.syncGeometry();
  }

  private syncGeometry(): void {
    const tmpColor = new THREE.Color();
    for (let i = 0; i < this.segmentCount; i += 1) {
      const t = i / (this.segmentCount - 1);
      const halfWidth = this.baseWidth * (1 - t) * (1 - t * 0.35);
      const p = this.points[i];
      const idx = i * 6;
      this.positions[idx] = p.x - halfWidth;
      this.positions[idx + 1] = p.y;
      this.positions[idx + 2] = p.z;
      this.positions[idx + 3] = p.x + halfWidth;
      this.positions[idx + 4] = p.y;
      this.positions[idx + 5] = p.z;

      const fade = (1 - t) * (1 - t);
      tmpColor.copy(this.headColor).lerp(this.tailColor, t).multiplyScalar(fade);
      this.colors[idx] = tmpColor.r;
      this.colors[idx + 1] = tmpColor.g;
      this.colors[idx + 2] = tmpColor.b;
      this.colors[idx + 3] = tmpColor.r;
      this.colors[idx + 4] = tmpColor.g;
      this.colors[idx + 5] = tmpColor.b;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}
