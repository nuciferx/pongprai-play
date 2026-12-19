// garageSite.js — แผนที่ปั๊มน้ำมันเก่า : ต่อผัง ภาพ และเครื่องปั่นไฟตามข้อตกลงของ siteMain.js · วาดของที่ยังไม่ถูกค้น
import { Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { Bucket } from 'quad/mesh.js';
import { ISLANDS, LIFT, M, TIRES, makeGarage } from './garagePlan.js';
import * as art from './garageArt.js';
import { garageRig } from './garageRig.js';

/** ภาพของที่ค้นได้ : look → (โมเดล ชิ้น จุดวาง) · ไดชาร์จอยู่บนรถบนลิฟต์ ยางในพาดบนตั้งยางสูงสุด ฝาตู้พิงข้างเกาะ */
const LOOK = {
  valve: (f) => ['finds', 'valve', f.x, f.z, {}],
  alternator: () => ['sedan_lift', 'alternator', LIFT.x, LIFT.z, { dy: LIFT.rise }],
  tube: () => ['finds', 'tube', TIRES.x - 0.45 * M, TIRES.z - 0.05 * M, {}],
  panel: (f) => ['finds', 'panel', f.x, f.z, { yaw: f.yaw }],
  cover: () => ['finds', 'cover', ISLANDS[0].x - 0.8 * M, ISLANDS[0].z, {}],
  wire: (f) => ['finds', 'wire', f.x, f.z, { yaw: f.yaw }],
};

function skirt(v) {
  const m = new Mesh(new PlaneGeometry(160, 160), new MeshStandardMaterial({ color: '#56653a', roughness: 1 }));
  m.rotation.x = -Math.PI / 2; m.position.y = -0.3; m.receiveShadow = true; v.scene.add(m);
}
function scenes(v, S, g, all) {
  const set = all.bl_garage;
  skirt(v);
  v.put('floor', art.floor(), { cast: false }); v.put('marks', art.marks(), { cast: false });
  v.put('solids', art.solids(set)); v.put('shells', art.shells(set), { mat: v.seeThrough(2.2) });
  v.put('trees', art.trees(), { mat: v.seeThrough(3) });
  const finds = () => {
    const b = new Bucket(), got = g.sites[S.id].got;
    S.finds.forEach((f, i) => {
      if (!got[i]) return;
      const [key, part, x, z, opt] = LOOK[f.look](f);
      art.place(b, set, key, x, z, { ...opt, only: [part] });
    });
    v.put('finds', b);
  };
  finds();
  return { update() {}, finds };
}

export const SITE = Object.freeze({
  id: 'garage',
  view: { fog: [18, 42], shade: 1, haze: '#d9cdae' },
  make: makeGarage,
  scenes,
  rigs: { generator: garageRig },
  hello: 'ปั๊มน้ำมันเก่าริมทางหลวง หลังคายังไม่พัง อู่ซ่อมรถกับร้านค้าน่าจะมีอะไหล่เหลืออยู่',
});
