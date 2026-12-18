// ฉากรอบบ้าน ใช้แกน +z เป็นหน้าของชิ้นงานก่อนหมุน
import { Bucket, lerp3, mix, noise, rgb, tint, up } from 'quad/mesh.js';
import { broadleaf, pine } from 'quad/props.js';
import { LAND, PLACE, PATH, DITCH } from './config.js';
import { height } from './plot.js';

const wood = rgb('#815334'), bark = rgb('#583c30'), cut = rgb('#e2b373'), iron = rgb('#454746');
const leaf = rgb('#799839'), stone = rgb('#91897a'), rust = rgb('#b35635'), zinc = rgb('#77908b');
const cream = rgb('#ffe1a4'), gold = rgb('#ffb438'), sides = [-1, 1], tau = Math.PI * 2;
const pt = (x, y, z) => ({ x, y, z });
const ground = (x, z, h = 0) => pt(x, height(x, z) + h, z);
const offset = (p, x, y, z) => pt(p.x + x, p.y + y, p.z + z);
const polar = (p, a, r, h = 0) => offset(p, r * Math.cos(a), h, r * Math.sin(a));
const ring = (p, r, n = 10) => Array.from({ length: n }, (_, i) => polar(p, -tau * i / n, r));
const place = (b, m, p, yaw = 0) => b.model({ parts: { m } }, p, 1, yaw);
const huts = [[5.4,-14.4,0.32,rust], [7.5,-15.8,-0.1,zinc], [9,-13.9,-0.36,wood],
  [11.2,-15.7,0.2,rust], [13.7,-14.5,-0.48,rgb('#536f79')]];
const chimney = (x, z, a) => offset(ground(x,z), 0.34*Math.cos(a), 1.53, -0.34*Math.sin(a));
export const SMOKE = huts.map(([x,z,a]) => chimney(x,z,a));
const { fire, gate: entrance, shed: hut } = PLACE;
const line = [[-7.7,-4.2],[-7.4,-6.3]];
const props = [[-6.43,-4.4,0.26],[-6.48,-5.1,0.25],[7.1,-0.65,0.28],
  [-5.62,-3.55,0.17],[-3.57,-3.54,0.17],[-5.52,-2.27,0.17]];
export const YARD_BLOCKS = [[fire.x,fire.z,0.36],[fire.x+0.75,fire.z,0.2],
  ...sides.map(s => [fire.x+0.75,fire.z+s*0.29,0.15]),
  ...line.map(([x,z]) => [x,z,0.08]), ...props].map(([x,z,r]) => ({x,z,r}));

export function borderForest(P) {
  const b = new Bucket(), trees = [], edge = LAND.half - 0.4;
  for (let i = 0; i < 6500; i++) {
    const x = (noise(i,1)*2-1)*edge, z = (noise(i,2)*2-1)*edge;
    if (Math.max(Math.abs(x),Math.abs(z)) <= LAND.plot+0.9 || P.pathOf({x,z}) <= 1.5) continue;
    if (x > 4 && x < 15 && z < -LAND.plot) continue;
    if (trees.some(p => (p.x-x)**2 + (p.z-z)**2 < (z > LAND.plot ? 0.32 : 0.52))) continue;
    const p = ground(x,z), seed = i + P.seed, k = noise(seed,4);
    trees.push(p);
    const low = P.pathOf(p)<2.22 || z > LAND.plot || k < 0.19, fir = noise(seed,5) > 0.42;
    const r = low ? 0.49+k*0.4 : 0.72;
    const rim = ring(p,r,7).map(q => ground(q.x,q.z,0.018));
    rim.forEach((q,j) => b.tri(up(p,0.02),q,rim[(j+1)%7],rgb('#45582c'),rgb('#657237'),rgb('#657237')));
    if (low) b.lump(up(p,-0.08),r,0.42+k*0.65,mix(leaf,rgb('#346249'),noise(seed,8)),seed);
    else (fir ? pine : broadleaf)(b,up(p,-0.11),(2+1.25*k)/(fir ? 1.59 : 1.1),seed);
  }
  return b;
}

export function fence(P) {
  const b = new Bucket(), l = LAND.plot, gap = 0.96;
  function run(axis, fixed, lo, hi) {
    const n = Math.round((hi-lo)/1.32);
    let prev;
    for (let i=0; i<=n; i++) {
      const t = i===n ? hi : lo+(hi-lo)*i/n, k = noise(t,fixed+axis), post = fixed===l && axis && t!==l && t!==-l && (i===0 || i===n);
      const p = axis ? ground(fixed,t) : ground(t,fixed), tip = offset(p,post?0:(k-0.5)*0.14,post?0.94:0.46+k*0.19,0);
      if (!axis || Math.abs(t)<l) b.beam(up(p,-0.04),tip,post?0.087:0.049,tint(wood,0.75+k*0.4));
      if (post) b.box(tip,0.21,0.065,0.21,bark,0,cut);
      if (prev) rails(b,prev,tip,k);
      prev = tip;
    }
  }
  for (const s of sides) run(0,s*l,-l,l);
  run(1,-l,-l,l); run(1,l,-l,entrance.z-gap); run(1,l,entrance.z+gap,l);
  return b;
}

function rails(b,a,c,k) {
  for (const h of [0.17,0.39]) {
    const u = pt(a.x,Math.min(a.y-0.08,h),a.z), v = pt(c.x,h+0.09*(k-0.5),c.z);
    if (k < 0.16 && h > 0.3) b.beam(u,up(lerp3(u,v,0.61),-0.27),0.034,wood);
    else if (k > 0.06) b.beam(u,v,0.035,tint(wood,1+k*0.48));
  }
}

export function villageView(P) {
  const b = new Bucket();
  huts.forEach(([x,z,a,color],i) => {
    const m = new Bucket(), wall = mix(cream,wood,noise(x,z)*0.5);
    m.box(pt(0,-0.64,0),1.48,1.45,1.22,wall);
    for (const s of sides) {
      m.tri(pt(-0.74,0.81,s*0.61),pt(0,1.32,s*0.61),pt(0.74,0.81,s*0.61),wall);
      m.quad(pt(0,1.34,-0.76),pt(0,1.34,0.76),pt(s*0.9,0.74,0.76),pt(s*0.9,0.74,-0.76),color);
      for (const t of sides) m.beam(pt(0,1.34,s*0.76),pt(0.9*t,0.74,s*0.76),0.032,bark);
      m.box(pt(s*0.46,0.29,0.62),0.27,0.3,0.03,bark);
      m.box(pt(s*0.46,0.32,0.64),0.21,0.24,0.02,gold);
    }
    m.box(pt(0,0,0.62),0.31,0.59,0.04,wood);
    place(b,m,ground(x,z),a);
    b.box(up(SMOKE[i],-0.57),0.18,0.57,0.18,stone);
    b.box(up(SMOKE[i],-0.08),0.23,0.08,0.23,rust,0,iron);
  });
  const p = ground(12.65,-16.1);
  for (const s of sides) for (const t of sides) {
    b.beam(offset(p,s*0.38,-0.6,t*0.38),offset(p,s*0.26,2,t*0.26),0.047,bark);
    b.beam(offset(p,s*0.34,0.48,t*0.34),offset(p,-s*0.26,1.86,t*0.26),0.026,wood);
  }
  b.prism(ring(up(p,1.9),0.54),0.97,zinc);
  for (const y of [1.9,2.68]) b.prism(ring(up(p,y),0.57),0.075,iron);
  b.cone(up(p,2.87),0.65,0.39,10,rust);
  return b;
}

export function shed(open) {
  const b = new Bucket(), m = new Bucket(), w = hut.w/2, d = hut.d/2;
  m.box(pt(0,-0.06,0),hut.w,0.12,hut.d,bark);
  m.box(pt(0,0,-d),hut.w,1.62,0.09,wood);
  for (const s of sides) {
    for (let i=0; i<11; i++) m.box(pt(w*s,0,(i-5)*0.2),0.08,1.625+(5-i)*0.026,0.194,tint(wood,0.73+noise(i,s)*0.55));
    for (let i=0; i<3; i++) m.box(pt(s*(0.55+i*0.18),0,d),0.175,1.43,0.08,tint(wood,0.84+i*0.18));
    m.box(pt(0.465*s,0,d+0.04),0.085,1.43,0.12,bark);
    m.box(pt(s*w,-0.03,d),0.14,1.51,0.14,bark);
  }
  m.box(pt(0,1.34,d),2.18,0.11,0.16,bark);
  // แผ่นสังกะสีต่างรุ่นและสันลอน
  const roof = (x,z,y=0) => pt(x,1.63-0.13*z+y,z);
  for (let i=0; i<24; i++) {
    const x = -1.2+i*0.1, end = open ? 0.48 : 1.29+noise(i)*0.06;
    const c = tint(i<4 || (i>=16 && i<20) ? rust : zinc,0.76+0.32*noise(i,8));
    m.quad(roof(x,-1.28),roof(x,end),roof(x+0.1,end),roof(x+0.1,-1.28),c);
    m.beam(roof(x,-1.28),roof(x,end),0.012,tint(c,1.25));
  }
  for (let i=0; i<32; i++) {
    const x = -1.01+noise(i,3)*0.52, y = noise(i,4)*(0.95-x)*0.38;
    m.lump(pt(x,1.51-y,d+0.085),0.11,0.15,tint(leaf,0.52+noise(i,6)*0.66),i,5);
  }
  shedDoor(m,open,d);
  place(b,m,ground(hut.x,hut.z),hut.yaw);
  return b;
}

function shedDoor(m,open,d) {
  const door = new Bucket();
  for (let i=0; i<6; i++) door.box(pt(0.07+i*0.14,0.06,0),0.136,1.27,0.068,tint(zinc,0.53+0.36*noise(i,3)));
  for (const y of [0.2,1.12]) door.box(pt(0.42,y,0.04),0.84,0.09,0.05,wood);
  door.beam(pt(0.05,0.29,0.04),pt(0.78,1.12,0.04),0.041,wood);
  place(m,door,pt(-0.42,0,d+0.08),open ? -1.93 : 0);
  if (!open) {
    m.box(pt(0.36,0.55,d+0.15),0.25,0.09,0.06,iron);
    m.box(pt(0.34,0.48,d+0.19),0.09,0.15,0.04,cream);
    m.box(pt(0.34,0.4,d+0.22),0.16,0.14,0.07,gold);
    m.box(pt(0.34,0.44,d+0.26),0.032,0.06,0.02,bark);
    return;
  }
  for (const y of [0.27,0.67]) {
    m.box(pt(0,y,0.41),1.25,0.06,0.38,cut);
    for (const x of [-0.32,-0.09,0.25]) m.prism(ring(pt(x,y+0.06,0.42),0.085,7),0.22,x>0 ? rust : zinc,cream);
  }
  for (const s of sides) m.box(pt(0.57*s,0,0.37),0.07,0.92,0.16,wood);
}

// ท่อนซุงหน้าตัดสองสี วางตามแกน x
function timber(b,p,len,r) {
  const end = (s,i,k=1) => offset(p,s*(len/2+(1-k)*0.012),r*k*Math.cos(i*tau/8),r*k*Math.sin(i*tau/8));
  for (let i=0; i<8; i++) {
    b.quad(end(-1,i),end(-1,i+1),end(1,i+1),end(1,i),i%2 ? wood : bark);
    for (const s of sides) {
      b.tri(offset(p,s*len/2,0,0),end(s,i),end(s,i+1),cut);
      b.tri(offset(p,s*(len/2+0.006),0,0),end(s,i,0.61),end(s,i+1,0.61),tint(cut,0.75));
    }
  }
}
export function log(seed) {
  const b = new Bucket();
  timber(b,pt(0,0.14,0),1.31,0.16);
  b.beam(pt(0.13,0.21,0),pt(0.32,0.4,noise(seed)-0.5),0.056,bark);
  return b;
}
export function gate(open) {
  const m = new Bucket(), b = new Bucket();
  m.prism(ring(pt(-1.45,-0.05,-0.37),0.31,8),0.46,bark,cut);
  if (open) {
    for (const [y,z] of [[0.12,0],[0.12,0.27],[0.34,0.13]]) timber(m,pt(-1.59,y,z),0.85,0.135);
  } else {
    timber(m,pt(0,0.26,-0.24),2.75,0.275);
    for (const s of sides) m.beam(pt(0.6,0.24,-0.24),pt(1.24,0.58,s*0.43),0.085,bark);
    for (let i=0; i<8; i++) m.lump(pt(1.42+noise(i)*0.74,0.18,noise(i,7)-0.68),0.42,0.53,tint(leaf,0.6+noise(i)),i);
  }
  place(b,m,ground(entrance.x,entrance.z),-Math.PI/2);
  return b;
}

export function ditch(P,wet) {
  const b = new Bucket(), bed = wet ? rgb('#51bdb7') : rgb('#956642');
  DITCH.slice(1).forEach(([x,z],i) => {
    const [u,v] = DITCH[i], a = Math.atan2(z-v,x-u)+Math.PI/2;
    const at = (t,r,h) => polar(ground(u+(x-u)*t,v+(z-v)*t),a,r,h);
    for (let j=0; j<8; j++) {
      const t = j/8, e = t+0.125, y = wet ? 0.068 : 0.033;
      b.quad(at(t,-0.16,y),at(t,0.16,y),at(e,0.16,y),at(e,-0.16,y),tint(bed,0.91+0.16*noise(i,j)));
      for (const s of sides) b.lump(at(t,s*0.19,0.02),0.116,0.08+noise(j,s)*0.067,tint(stone,0.8+noise(i,j)*0.5),j,5);
      const r = noise(j,i)*0.16-0.08;
      b.tri(at(t,r,y+0.004),at(e,wet?r:r+0.08,y+0.004),at(e,r-0.016,y+0.004),wet?cream:bark);
    }
  });
  return b;
}

function laundry(b) {
  const [a,c] = line.map(([x,z]) => ground(x,z,1.03));
  for (const p of [a,c]) b.box(up(p,-1.08),0.068,1.16,0.068,wood);
  const rope = t => up(lerp3(a,c,t),-0.12*Math.sin(t*Math.PI));
  for (let i=0; i<8; i++) b.beam(rope(i/8),rope((i+1)/8),0.009,bark);
  [cream,zinc,rust,cream].forEach((color,i) => {
    const l = rope(0.08+i*0.22), r = rope(0.24+i*0.22), h = -0.34-0.16*(i%2);
    const hem = p => offset(p,0.09,h,0.03);
    b.quad(l,r,hem(r),hem(l),color);
    b.quad(hem(l),hem(r),up(hem(r),0.05),up(hem(l),0.05),tint(color,0.68));
    for (const p of [l,r]) b.box(up(p,-0.04),0.025,0.085,0.028,cut);
  });
}

function supplies(b,art) {
  const [barrel,crate,tire,...pots] = props.map(([x,z]) => ground(x,z));
  b.prism(ring(barrel,0.243),0.52,wood,cut);
  for (const y of [0.07,0.41]) b.prism(ring(up(barrel,y),0.25),0.048,iron);
  b.model(art.tools.tool_crate,crate,1.42,0.27);
  const outer = ring(tire,0.28,12), inner = ring(tire,0.15,12);
  outer.forEach((p,i) => {
    const j = (i+1)%12, q = outer[j], u = inner[i], v = inner[j];
    b.quad(p,q,up(q,0.14),up(p,0.14),iron);
    b.quad(u,v,up(v,0.14),up(u,0.14),iron);
    b.quad(up(p,0.14),up(q,0.14),up(v,0.14),up(u,0.14),tint(iron,0.73));
  });
  for (const p of pots.slice(0,2)) {
    b.prism(ring(p,0.13),0.19,rust);
    b.prism(ring(up(p,0.19),0.16),0.052,rust,bark);
    b.lump(up(p,0.26),0.14,0.16,leaf,p.x);
    place(b,flower(p.z),up(p,0.28));
  }
  const post = pots[2];
  b.box(post,0.079,0.64,0.079,wood);
  b.box(up(post,0.58),0.28,0.22,0.36,rust);
  b.box(up(post,0.8),0.32,0.036,0.4,iron);
  b.box(offset(post,0,0.71,0.185),0.2,0.032,0.02,bark);
  b.box(offset(post,0.152,0.68,0),0.028,0.27,0.035,cream);
  b.box(offset(post,0.152,0.89,0.056),0.031,0.075,0.13,gold);
}

export function yard(P,art) {
  const b = new Bucket(), p = ground(fire.x,fire.z);
  ring(p,0.31,11).forEach((q,i) => b.lump(q,0.104,0.14,tint(stone,0.67+noise(i)*0.57),i));
  b.prism(ring(p,0.28),0.035,iron);
  for (const s of sides) b.beam(offset(p,-0.18,0.07,s*0.12),offset(p,0.18,0.13,-s*0.12),0.047,bark);
  const seat = new Bucket();
  timber(seat,pt(0,0.14,0),0.83,0.15);
  place(b,seat,offset(p,0.75,0,0),1.39);
  laundry(b); supplies(b,art);
  PATH.slice(1).forEach(([x,z],i) => {
    const [u,v] = PATH[i], n = Math.round(Math.hypot(x-u,z-v)/0.57);
    for (let j=0; j<n; j++) {
      const t = (j+0.36)/n, q = ground(u+(x-u)*t,v+(z-v)*t+0.18*(noise(i,j)-0.5),-0.018);
      if (q.x > LAND.plot || Math.hypot(q.x-fire.x,q.z-fire.z)<0.62 || noise(j,i)<0.15) continue;
      b.prism(ring(q,0.17+noise(j,5)*0.09,5+i%3),0.056,stone,mix(stone,cream,noise(j,i)*0.45));
    }
  });
  return b;
}

export function rock(seed) {
  const b = new Bucket(), c = tint(stone,0.84+noise(seed)*0.31);
  b.lump(pt(-0.06,0,0),0.36,0.43+noise(seed,1)*0.18,c,seed,7);
  b.lump(pt(0.24,0,0.11),0.19,0.26,tint(c,0.83),seed+1);
  return b;
}
export function tuft(seed) {
  const b = new Bucket(), base = rgb('#536527'), tip = mix(rgb('#c9cd50'),cut,noise(seed)*0.63);
  for (let i=0; i<14; i++) {
    const a = seed+i*2.4, k = noise(seed,i), p = polar(pt(0,-0.018,0),a,0.1*k);
    b.tri(polar(p,a+1.57,0.036),polar(p,a-1.57,0.036),polar(p,a,0.055+k*0.088,0.48-0.23*k),base,base,tip);
  }
  return b;
}
export function flower(seed) {
  const b = new Bucket(), color = noise(seed)>0.5 ? cream : gold;
  for (let i=0; i<3; i++) {
    const a = seed+i*2.094, p = polar(pt(0,0,0),a,0.045), q = polar(p,a,0.052,0.15+noise(seed,i)*0.075);
    b.tri(p,polar(p,a+1.57,0.019),q,leaf);
    for (let j=0; j<5; j++) b.tri(q,polar(q,j*tau/5,0.053,0.024),polar(q,(j+1)*tau/5,0.053,0.024),rust,color,color);
  }
  return b;
}
