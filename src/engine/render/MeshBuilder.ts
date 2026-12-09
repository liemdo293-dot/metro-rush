import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Einheits-Geometrien, die geklont und transformiert werden */
export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cylLow: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  sphere: new THREE.SphereGeometry(0.5, 14, 10),
  sphereLow: new THREE.SphereGeometry(0.5, 8, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
};

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();

/**
 * Sammelt viele Einzelteile und verschmilzt sie pro Material zu einem Mesh.
 * Ein kompletter Streckenabschnitt besteht dadurch nur aus wenigen Draw Calls.
 */
export class MeshBuilder {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number, y: number, z: number,
    sx = 1, sy = 1, sz = 1,
    rx = 0, ry = 0, rz = 0,
    uvScale?: [number, number],
  ): this {
    let g = geo.clone();
    if (g.index) g = g.toNonIndexed();
    if (uvScale) {
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvScale[0], uv.getY(i) * uvScale[1]);
    }
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    tmpP.set(x, y, z);
    tmpS.set(sx, sy, sz);
    tmpM.compose(tmpP, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    let list = this.parts.get(mat);
    if (!list) {
      list = [];
      this.parts.set(mat, list);
    }
    list.push(g);
    return this;
  }

  /** Box mit Mittelpunkt (x,y,z) */
  box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) {
    return this.add(GEO.box, mat, x, y, z, w, h, d, rx, ry, rz);
  }

  /** Box, deren Textur in Weltmaßen kachelt (z. B. Fassaden) */
  boxTiled(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, tile: number) {
    let g = GEO.box.clone().toNonIndexed();
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    // Reihenfolge der Box-Flächen: +x, -x, +y, -y, +z, -z (je 6 Vertices)
    const dims: [number, number][] = [
      [d, h], [d, h], [w, d], [w, d], [w, h], [w, h],
    ];
    for (let f = 0; f < 6; f++) {
      const [u, v] = dims[f];
      for (let i = 0; i < 6; i++) {
        const idx = f * 6 + i;
        uv.setXY(idx, uv.getX(idx) * Math.max(1, Math.round(u / tile)), uv.getY(idx) * Math.max(1, Math.round(v / tile)));
      }
    }
    tmpM.compose(tmpP.set(x, y, z), tmpQ.identity(), tmpS.set(w, h, d));
    g = g.applyMatrix4(tmpM);
    let list = this.parts.get(mat);
    if (!list) {
      list = [];
      this.parts.set(mat, list);
    }
    list.push(g);
    return this;
  }

  cyl(mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, rx = 0, rz = 0, low = false) {
    return this.add(low ? GEO.cylLow : GEO.cyl, mat, x, y, z, r * 2, h, r * 2, rx, 0, rz);
  }

  sphere(mat: THREE.Material, x: number, y: number, z: number, r: number, sy = 1, low = false) {
    return this.add(low ? GEO.sphereLow : GEO.sphere, mat, x, y, z, r * 2, r * 2 * sy, r * 2);
  }

  cone(mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, rx = 0, rz = 0) {
    return this.add(GEO.cone, mat, x, y, z, r * 2, h, r * 2, rx, 0, rz);
  }

  geometry(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.add(geo, mat, x, y, z, 1, 1, 1, rx, ry, rz);
  }

  build(castShadow = false, receiveShadow = false): THREE.Group {
    const group = new THREE.Group();
    for (const [mat, geos] of this.parts) {
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

/** Keil (Rampe): Grundfläche length × width, Höhe steigt in -z Richtung */
export function wedgeGeometry(length: number, height: number, width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(length, 0);
  shape.lineTo(length, height);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  // Shape liegt in XY → so drehen, dass "length" entlang -z verläuft
  g.rotateY(Math.PI / 2);
  g.translate(-width / 2, 0, 0);
  return g;
}
