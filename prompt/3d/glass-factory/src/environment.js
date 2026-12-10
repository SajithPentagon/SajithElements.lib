// Lightweight reflection environment: a factory-hall "light box" built only from unlit
// MeshBasicMaterials (gradient walls, warm floor bounce, bright high-bay and window panels).
// Same role as RoomEnvironment but far cheaper to compile, so PMREM generation is fast at startup.
import * as THREE from "three";

export function createEnvironmentScene() {
  const scene = new THREE.Scene();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  // room shell with a vertical gradient (vertex colours): dark-warm floor -> light walls -> bright ceiling
  const shell = new THREE.BoxGeometry(40, 16, 40, 1, 8, 1);
  const pos = shell.attributes.position, col = new Float32Array(pos.count * 3);
  const floor = new THREE.Color(0x4a4640), wall = new THREE.Color(0x9aa2ad), ceil = new THREE.Color(0xc9d1db), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 8) / 16;
    if (t < 0.5) c.copy(floor).lerp(wall, t * 2); else c.copy(wall).lerp(ceil, (t - 0.5) * 2);
    col.set([c.r, c.g, c.b], i * 3);
  }
  shell.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panel = (color, k, x, y, z, sx, sy, sz) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    scene.add(m);
  };
  for (let x = -12; x <= 12; x += 8) for (const z of [-10, 0, 10]) panel(0xfff4e6, 9, x, 7.6, z, 2.2, 0.1, 2.2);   // high-bay lamps
  panel(0xdfeaff, 5, 0, 4, -19.8, 30, 3, 0.1);                                                                     // window band
  panel(0xdfeaff, 3.5, 19.8, 4, 0, 0.1, 3, 30);
  panel(0xfff0dc, 2.5, -19.8, 3, 0, 0.1, 5, 14);                                                                   // open front glow
  return scene;
}
