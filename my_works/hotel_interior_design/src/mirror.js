// A true mirror for a level floor: the room seen from below it, drawn into a picture with softer and softer copies.
import * as THREE from "three";
export function createMirror(renderer, size = 1024) {
  const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 2 });
  const cam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), v = new THREE.Vector3(), n = new THREE.Vector3(0, 1, 0), matrix = new THREE.Matrix4(), look = new THREE.Vector3(), rot = new THREE.Matrix4();
  return {
    target, matrix,
    render(scene, camera, y, hide = []) {
      if (camera.position.y <= y) return;
      cam.position.copy(camera.position); cam.position.y = 2 * y - camera.position.y; rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot); look.y *= -1; v.copy(cam.position).add(look); cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.y *= -1; cam.up.negate(); cam.up.set(0, 1, 0); cam.lookAt(v); cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      plane.setFromNormalAndCoplanarPoint(n, v.set(0, y - 0.01, 0)).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const e = cam.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      for (const o of hide) o.visible = false; const old = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); for (const o of hide) o.visible = true;
    },
  };
}
