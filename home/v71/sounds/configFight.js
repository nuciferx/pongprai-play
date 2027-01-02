// configFight.js — เสียงฉากต่อสู้ : เสียงร้องและคำพูดของคนเฝ้าลัง เสียงร้องของเรา เสียงอาวุธโดนตัว และจังหวะที่เขาโวยวายเอง · ไฟล์สร้างจาก tools/sound/cut_sounds.py
const f = Object.freeze, set = (file, n, loud, sway = 0.03) => f({ file, n, loud, sway });
/** id → ไฟล์ (รูปแบบเดียวกับ SAMPLES ใน configSounds.js) */
export const FIGHT_SAMPLES = f({
  whoosh: set('whoosh', 3, 0.9, 0.08), punch: set('punch', 2, 1, 0.06), flesh: set('flesh', 5, 1, 0.05), clubbed: set('clubbed', 4, 1, 0.05), block: set('block', 4, 0.95, 0.05),
  shoved: set('shoved', 1, 1, 0.05), thud: set('thud', 1, 1, 0.06), fall: set('fall', 1, 1), clubDrop: set('drop', 1, 0.9), pry: set('pry', 4, 0.8, 0.05), crateOpen: set('crate', 2, 1),
  foeTalk: set('talk', 5, 1), foeMutter: set('mutter', 3, 1), foeBeg: set('beg', 3, 1), foeRage: set('rage', 4, 1), foeBark: set('bark', 3, 1),
  foeHeave: set('heave', 5, 0.95), foeOof: set('oof', 4, 1, 0.05), foeCry: set('cry', 5, 1, 0.04), foeAgony: set('agony', 4, 1), foeDie: set('dying', 3, 1),
  myHeave: set('myheave', 4, 0.8, 0.05), myOof: set('myoof', 3, 1, 0.05), myDie: set('mydying', 1, 1),
});
/** ประโยคบนจอ (FOE_TEXT) → น้ำเสียง [id, ความสำคัญ] : สำคัญกว่าตัดเสียงเดิมของเขา เท่ากันหรือน้อยกว่ารอให้จบ */
export const SAY = f({
  who: f(['foeTalk', 2]), warn: f(['foeTalk', 2]), again: f(['foeBark', 2]), bar: f(['foeBark', 2]), shove: f(['foeBark', 3]), mad: f(['foeRage', 3]), calm: f(['foeMutter', 1]),
  quit: f(['foeRage', 3]), beg: f(['foeBeg', 3]), empty: f(['foeRage', 3]), hurt: f(['foeCry', 4]), spared: f(['foeMutter', 2]),
});
/** ร้องตามสิ่งที่เกิด : ฟาด · โดนช้ำ · โดนคม · โดนยิง · ตาย */
export const CRY = f({ swing: f(['foeHeave', 3]), bruise: f(['foeOof', 4]), cut: f(['foeCry', 5]), shot: f(['foeAgony', 6]), dead: f(['foeDie', 9]) });
/** โวยวายเองระหว่างนั้น : modes ของ foeRules.js · every = เว้นกี่วินาที [น้อยสุด มากสุด] */
export const RANT = f([
  f({ modes: f(['warn', 'look']), id: 'foeTalk', every: f([4, 6.5]) }), f({ modes: f(['bar']), id: 'foeBark', every: f([2.4, 4]) }),
  f({ modes: f(['close', 'back', 'hold']), id: 'foeRage', every: f([1.2, 2.8]) }), f({ modes: f(['flee']), id: 'foeRage', every: f([1, 2.2]) }), f({ modes: f(['yield']), id: 'foeBeg', every: f([0.6, 1.4]) }),
]);
/** pry = งัดลังเว้นกี่วินาที · step = ก้าวละกี่หน่วยเกม [เดิน วิ่ง] ความดังเท้า · hear = ได้ยินไกลสุด · soft = ใกล้กว่านี้เสียงอยู่กลาง */
export const FOE_EAR = f({ pry: f([1.1, 2.4]), pryLoud: 0.55, step: f([0.3, 0.52]), stepLoud: f([0.4, 0.8]), runs: 1.2, hear: 15, floor: 0.06, soft: 4, gap: 0.12 });
