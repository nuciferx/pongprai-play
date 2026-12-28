// valleyWater.js — น้ำของแผนที่ใหญ่ : แม่น้ำกับลำธารเป็นแถบไล่ระดับตามพื้น · อ่างเก็บน้ำเป็นแผ่นเดียว
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, Shape, ShapeGeometry } from 'three';
import { VALLEY_WATER as W } from './configValley.js';
import { groundPattern } from './huntingGround.js';
import { createTownWater } from './townWater.js';
import { LAKES, RIVER, STREAMS } from './valleyLand.js';

/** ผิวอ่าง : ริ้วน้ำจากลายพื้นชุดเดียวกับแม่น้ำ ตามพิกัดโลก */
function lakeMaterial(v) {
  const mat = new MeshStandardMaterial({ color: W.lake.color, roughness: 0.3, side: 2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTile: { value: groundPattern(v) }, uFoam: { value: new Color(W.lake.foam) }, uTime: v.time });
    sh.vertexShader = 'varying vec2 vAt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
    sh.fragmentShader = 'uniform sampler2D uTile; uniform vec3 uFoam; uniform float uTime; varying vec2 vAt;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float a = texture2D(uTile, vAt / 9.0 + vec2(uTime * 0.008, 0.0)).b, b = texture2D(uTile, vAt.yx / 13.0 - vec2(uTime * 0.006, 0.0)).b;
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.28 * a), uFoam, smoothstep(0.05, 0.0, abs(a - b)) * 0.3);`);
  };
  return mat;
}
function lake(v, { pts, y }, mat) {
  const geo = new ShapeGeometry(new Shape(pts.map((p) => ({ x: p.x, y: -p.z })))).rotateX(-Math.PI / 2), mesh = new Mesh(geo, mat);
  mesh.position.y = y; mesh.receiveShadow = true; v.scene.add(mesh);
}
export function createValleyWater(v) {
  const mat = lakeMaterial(v);
  for (const l of LAKES) lake(v, l, mat);
  createTownWater(v, { points: RIVER }, { ...W.river, over: W.over, drop: W.drop });
  for (const points of STREAMS) createTownWater(v, { points }, { ...W.river, over: W.over, drop: W.streamDrop });
}
