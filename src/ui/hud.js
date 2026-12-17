// hud.js — แถบสถานะ : บนจอมีเฉพาะค่าที่ต้องเห็นตลอด · ค่าอื่นอยู่ในเมนูหมู่บ้าน (ปุ่ม "เมนู")
// ซ้ายบน = นาฬิกา + ปุ่มความเร็ว · เป้าถัดไปหนึ่งบรรทัด · คำเตือน | ขวาบน = อาหาร คน เตียง กองไฟ ไม้ ดิน หิน + ปุ่มเมนู (แท็บ ทรัพยากร เป้าหมาย ผู้คน · พงศาวดาร)
// ตัวช่วยของ state.js (bldgDef resourceIdsOf isPathB) รับ summary แทนโลกได้ เพราะดูแค่ sum.ruleset
// อ่านจาก snapshot (นาฬิกา อาคาร) และ summary เท่านั้น · ผูก event ใน JS ที่นี่ที่เดียว · ข้อความมาจาก strings.js
import { GAME_META, HOMES, HUB, LIFE, POLICIES, START, UNITS } from '../sim/gameDb.js';
import { bldgDef, isPathB, resDef, resourceIdsOf } from '../sim/state.js';
import { isStrip, phoneQuery, subName } from './modal.js';
import { icon } from '../../assets/icons/icons.js';
import { SEASON_TEXT, UI, SPEED_CYCLE, SPEED_TEXT, RES_BAR, GOAL_UI, WARN_TEXT, WARN_GO, WEATHER_TEXT, POLICY_UI, CHRONICLE_UI, GIFT_UI, APPEAL_UI, RES_INFO, MENU_UI, MIGRANT_UI, PATH_B_UI, PIONEER_UI, POP_UI, PROTO_UI, SUB_UI, TOWN_UI, purposeText, resWhatText } from './strings.js';

const pad2 = (n) => String(n).padStart(2, '0');
const timeText = (minute) => `${pad2(Math.floor(minute / 60))}:${pad2(minute % 60)}`;
const dateText = (c) => c.protoDays ? PROTO_UI.head(Math.min(c.day, c.protoDays), c.protoDays) : `${UI.year} ${c.year} · ${SEASON_TEXT[c.season]} · ${UI.day} ${c.day}/${c.daysPerSeason}`;
/** อาหารเหลือน้อยกว่านี้ (วัน) ขึ้นสีเตือน */
const FOOD_WARN_DAYS = 2;
/** ของที่ใช้สร้างแทบทุกอาคาร : จำนวนอยู่บนแถบตลอด (ชนิดอื่นดูในเมนูแท็บทรัพยากร) */
const BAR_RES = Object.freeze({ legacy: ['wood', 'clay', 'stone'], pathB: ['wood', 'stone', 'clothes'], proto: ['wood', 'stone', 'clothes', 'tools'], town: ['wood', 'stone', 'scrap', 'tools'] });
const barResOf = (sum) => (sum.town ? BAR_RES.town : sum.proto ? BAR_RES.proto : isPathB(sum) ? BAR_RES.pathB : BAR_RES.legacy);
const TAB = Object.freeze({ res: 'res', goals: 'goals', people: 'people' });
/** อาคารแรกของเกม : กองไฟ แล้วกระโจม */
const FIRST_FIRE = START.hub, FIRST_BED = 'tent';   // กองไฟของหมู่บ้าน = แคมป์กลาง (K8)

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(cls, text, onClick) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** แถวสองฝั่ง : ชื่อซ้าย ค่าขวา */
function pairRow(name, value, valueCls = '') {
  const row = el('div', 'goal');
  row.append(el('span', '', name), el('span', valueCls, value));
  return row;
}

function clockPanel(onSpeed) {
  const sun = el('div', 'sun'), time = el('b'), date = el('small'), buttons = new Map(), speedRow = el('div', 'speed');
  for (const n of GAME_META.speeds) {
    const b = button(n === 0 ? '' : 'sp-n', SPEED_TEXT(n), () => onSpeed(n));
    b.title = n === 0 ? UI.pause : UI.speedLabel(n);
    buttons.set(n, b);
    speedRow.append(b);
  }
  /** จอมือถือ : ปุ่มเดียววนความเร็วแทนปุ่มตัวเลข (CSS เลือกว่าแสดงชุดไหน) */
  const running = GAME_META.speeds.filter((n) => n > 0), cycle = button('sp-cycle', '', () => onSpeed(last.speed === 0 ? last.run : running[(running.indexOf(last.speed) + 1) % running.length]));
  speedRow.append(cycle);
  const text = el('div'), panel = el('div', 'panel clock'), last = { time: '', date: '', speed: -1, run: 1, sun: -1, wx: '' };
  text.append(time, date);
  panel.append(sun, text, speedRow);
  function paintWeather(wx) {
    const kind = wx.snow ? 'snow' : wx.rain ? 'rain' : '';
    if (kind === last.wx) return;
    last.wx = kind;
    sun.className = kind ? 'sun dim' : 'sun';
    sun.title = kind ? WEATHER_TEXT[kind] : '';
    sun.replaceChildren(...(kind ? [icon(kind)] : []));
  }
  function update(clock, speed, wx) {
    paintWeather(wx);
    const t = timeText(clock.minute), d = dateText(clock), s = Math.round(clock.light * 100);
    if (t !== last.time) { time.textContent = t; last.time = t; }
    if (d !== last.date) { date.textContent = d; last.date = d; }
    if (s !== last.sun) { sun.style.background = `conic-gradient(var(--day) 0 ${s}%, var(--night) ${s}% 100%)`; last.sun = s; }
    if (speed !== last.speed) {
      for (const [n, b] of buttons) b.classList.toggle('on', n === speed);
      last.speed = speed;
      if (speed > 0) last.run = speed;
      cycle.textContent = SPEED_CYCLE(speed);
    }
  }
  return { panel, update };
}

/** ชิปทรัพยากรหนึ่งชนิด : ไอคอนสี (.i-<ชนิด>) + จำนวน */
function resChip(id, n) {
  const c = el('span', 'res-chip'), ico = icon(id);
  c.title = resDef(id).name;
  c.append(ico, document.createTextNode(String(Math.floor(n))));
  return c;
}

// ====================== แถบสถานะ (ขวาบน) ======================
const fireText = (fire, has) => (!has ? RES_BAR.fireNone : fire.lit ? RES_BAR.fireLit(fire.wood) : fire.fuel ? RES_BAR.fireRest(fire.wood) : RES_BAR.fireOut);

/** ค่าที่ต้องเห็นตลอด : อาหาร (วัน) · คน · เตียง (ว่าง หรือจำนวนคนไร้ที่นอน) · กองไฟ
 *  ทุกช่องแตะได้ (run) : อาหาร คน เตียง = เปิดเมนูที่แท็บของค่านั้น · กองไฟ = พากล้องไปกองไฟ (at = ช่องของกองไฟ) หรือเปิดลิ้นชักสร้างที่กองไฟถ้ายังไม่มี */
function vitalsOf(snap, sum, go) {
  const camp = snap.sites.find((s) => s.type === FIRST_FIRE && s.stage === 'done'), short = sum.pop.unhoused;
  return [
    { label: RES_BAR.food, value: RES_BAR.foodDays(sum.foodDays), bad: sum.foodDays < FOOD_WARN_DAYS, tip: RES_BAR.foodTip(Math.floor(sum.stock.food || 0)), run: () => go.tab(TAB.res) },
    { label: RES_BAR.people, value: String(sum.pop.total), bad: false, tip: RES_BAR.peopleTip, run: () => go.tab(TAB.people) },
    { label: short ? RES_BAR.bedsShort : RES_BAR.bedsFree, value: String(short || sum.beds.free), bad: short > 0, tip: RES_BAR.bedsTip(sum.beds.used, sum.beds.total), run: () => go.tab(TAB.people) },
    { label: RES_BAR.fire, value: fireText(sum.fire, !!camp), short: camp && sum.fire.fuel ? String(sum.fire.wood) : '', bad: !!camp && !sum.fire.fuel, tip: camp ? RES_BAR.fireTip : RES_BAR.fireNoneTip, at: camp ? camp.tile : -1, run: () => (camp ? go.focus(camp.tile) : go.build(FIRST_FIRE)) },
  ];
}

/** ค่าหนึ่งช่องบนแถบ : ปุ่ม ชื่อจาง + ค่าตัวหนา (สีเตือนเมื่อ bad) */
function vitalChip(v) {
  const chip = button('vital', undefined, v.run);
  chip.classList.toggle('bad', v.bad);
  chip.title = v.tip;
  chip.append(el('small', '', v.label), el('b', v.short ? 'wide' : '', v.value), ...(v.short ? [el('b', 'narrow', v.short)] : []));
  return chip;
}

/** แถบสถานะ : ค่าที่ต้องเห็นตลอด + ไม้ ดิน หิน (แตะ = เมนูแท็บทรัพยากร) + ปุ่มเมนู · วาดใหม่เมื่อค่าเปลี่ยนจริง · go = { tab(id), focus(tileIdx), build(id) } */
function statusBar(menuBtn, go) {
  const bar = el('div', 'panel vitals'), box = el('span', 'vital-list'), mats = button('mats', undefined, () => go.tab(TAB.res)), last = { sig: '' };
  mats.title = RES_INFO.tip;
  bar.append(box, mats, menuBtn);
  function update(snap, sum) {
    const rows = vitalsOf(snap, sum, go), ids = barResOf(sum), stock = ids.map((id) => Math.floor(sum.stock[id] || 0)), sig = JSON.stringify([rows, stock]);
    if (sig === last.sig) return;
    last.sig = sig;
    box.replaceChildren(...rows.map(vitalChip));
    mats.replaceChildren(...ids.map((id, i) => resChip(id, stock[i])));
  }
  return { bar, update };
}

// ====================== เมนูหมู่บ้าน : แท็บทรัพยากร ======================
/** แถวตาราง : ไอคอน + ชื่อ · จำนวน · คืออะไร (สั้น) · แตะแถว = หน้าต่างรายละเอียด (onPick) */
function resTableRow(id, n, what, onPick) {
  const row = el('tr', n > 0 ? 'res-row' : 'res-row none'), name = el('td', 'res-name', resDef(id).name);
  name.prepend(icon(id));
  row.tabIndex = 0;
  row.title = RES_INFO.rowTip;
  row.append(name, el('td', 'res-n', String(Math.floor(n))), el('td', 'muted', what));
  row.addEventListener('click', () => onPick(id));
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); } });
  return row;
}

/** แท็บทรัพยากร : ทุกชนิดของโหมดนี้ (ยังไม่มี = จาง) */
function resTab(onPick) {
  return {
    sig: (snap, sum) => resourceIdsOf(sum).map((id) => Math.floor(sum.stock[id] || 0)).join(','),
    nodes(snap, sum) {
      const table = el('table', 'res-table'), head = el('tr');
      for (const h of RES_INFO.cols) head.append(el('th', '', h));
      table.append(head, ...resourceIdsOf(sum).map((id) => resTableRow(id, sum.stock[id] || 0, resWhatText(isPathB(sum), id), onPick)));
      return [table, el('small', 'muted', RES_INFO.close)];
    },
  };
}

// ====================== เป้าด่าน : แท็บเป้าหมายของเมนู และแถบเป้าถัดไปใต้นาฬิกา ======================
const KEY_BUILDING = 'building:', KEY_RES = 'res:';
const isRatio = (g) => g.key === 'minRevealedRatio';
const hasFireSite = (snap) => snap.sites.some((x) => x.type === FIRST_FIRE);
const round2 = (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const doneCount = (stage) => stage.goals.filter((g) => g.done).length;

/** ชื่อและไอคอนของแถวเป้า (คีย์ตามที่ summary.stage.goals ส่ง) */
function goalLabel(g, sum) {
  if (g.key === 'minYear') return { text: GOAL_UI.year(g.need) };
  if (g.key === 'minPop') return { text: GOAL_UI.pop };
  if (g.key === 'campLevel') return { text: GOAL_UI.camp(g.need, HUB.levels[g.need - 1].name) };
  if (g.key === 'minRevealedRatio') return { text: GOAL_UI.revealed };
  if (g.key === 'hasCrossing') return { text: GOAL_UI.crossing };
  if (g.key.startsWith(KEY_BUILDING)) return { text: GOAL_UI.building(bldgDef(sum, g.key.slice(KEY_BUILDING.length)).name) };
  const res = g.key.slice(KEY_RES.length);
  return { text: GOAL_UI.resource(resDef(res).name), ico: res };
}

const goalBuilding = (g) => (g.key.startsWith(KEY_BUILDING) ? g.key.slice(KEY_BUILDING.length) : null);

/** เป้าถัดไปที่ทำได้ตอนนี้ : เป้าอาคารแรกที่ยังไม่ครบและปลดแล้ว · ไม่มี = เป้าแรกที่ยังไม่ครบ · ช่วงยังไม่ครบที่นอน = null (ใช้ข้อความนำแทน) */
function nextGoal(sum) {
  const open = sum.shelterFirst ? [] : sum.stage.goals.filter((g) => !g.done);
  return open.find((g) => sum.unlocked.includes(goalBuilding(g))) || open[0] || null;
}

/** แถวเป้า : เป้าอาคารเป็นปุ่มเปิดลิ้นชักสร้างที่อาคารนั้น · เป้าถัดไปมีลูกศรและตัวหนา · brief = ไม่มีบรรทัด "ใช้ทำอะไร" (แถบใต้นาฬิกา) */
function goalRow(g, sum, isNext, onBuild, brief = false) {
  const { text, ico } = goalLabel(g, sum), built = goalBuilding(g), id = built && bldgDef(sum, built).beds && !HOMES.playerPlaces ? null : built, purpose = id ? purposeText(isPathB(sum), id) : '';
  const row = el(id ? 'button' : 'div', `goal${g.done ? ' done' : ''}${isNext ? ' next' : ''}`), name = el('span', 'goal-name');
  if (isNext) name.append(document.createTextNode(GOAL_UI.next));
  if (ico) name.append(icon(ico));
  name.append(document.createTextNode(text));
  const value = g.key === 'campLevel' ? GOAL_UI.count(g.have, g.need) : g.need > 1 || g.key === 'minYear' ? GOAL_UI.count(Math.floor(g.have), g.need) : isRatio(g) ? GOAL_UI.percent(g.have, g.need) : '';
  row.append(name, el('span', '', g.done ? GOAL_UI.done : value));
  if (purpose && !g.done && !brief) row.append(el('small', 'goal-why', GOAL_UI.why(purpose)));
  if (built && !id && !g.done && !brief) row.append(el('small', 'goal-why', GOAL_UI.selfBuilt));   // บ้าน : ชาวบ้านสร้างเอง ไม่มีปุ่มสร้าง
  if (id) {
    row.type = 'button';
    row.title = [purpose, GOAL_UI.openBuild(bldgDef(sum, id).name)].filter(Boolean).join(' · ');
    row.addEventListener('click', () => onBuild(id));
  }
  return row;
}

/** ข้อความนำช่วงเปิดเกม (ยังไม่ครบที่นอน) : แตะแล้วเปิดลิ้นชักที่กองไฟ (ยังไม่มี) หรือกระโจม */
const shelterLead = (hasFire, onBuild) => button('goal goal-lead next', GOAL_UI.next + GOAL_UI.shelterLead, () => onBuild(hasFire ? FIRST_BED : FIRST_FIRE));

function progressBar(stage) {
  const bar = el('div', 'bar'), fill = el('i');
  fill.style.width = `${stage.goals.length ? Math.round((doneCount(stage) / stage.goals.length) * 100) : 100}%`;
  bar.append(fill);
  return bar;
}

/** แท็บเป้าหมาย : ชื่อด่าน + แถบความคืบหน้า + เป้าทุกข้อ (เป้าอาคารแตะแล้วเปิดลิ้นชักสร้าง) */
function goalsTab(onBuild, onFocus) {
  return {
    sig: (snap, sum) => (sum.town ? townSig(sum) : sum.proto ? protoSig(sum.proto) : '') + JSON.stringify([sum.stage, sum.unlocked, sum.shelterFirst, hasFireSite(snap)], round2),
    nodes(snap, sum) {
      if (sum.town) return townRows(sum, onFocus);
      if (sum.proto) return [...protoLead(sum.proto), ...protoHouses(sum.proto, onFocus)];
      const stage = sum.stage, next = nextGoal(sum), total = stage.goals.length;
      const head = el('div', 'menu-head', GOAL_UI.stageTitle(stage.id, stage.name) + (total ? GOAL_UI.progress(doneCount(stage), total) : ''));
      if (!total) return [head, el('div', 'goal', GOAL_UI.noGoals)];
      const lead = sum.shelterFirst ? [shelterLead(hasFireSite(snap), onBuild)] : [];
      return [head, progressBar(stage), ...lead, ...stage.goals.map((g) => goalRow(g, sum, g === next, onBuild))];
    },
  };
}

// ====================== ต้นแบบ 5 วัน : พายุอีกนานไหม ใครรอด ซากไหนยังไม่เลือก ======================
const protoSig = (p) => JSON.stringify([p.day, Math.ceil(p.stormHours), p.storm, p.safe, p.hold, p.risk, p.houses.map((h) => h.state)]);
const protoLead = (p) => [
  el('div', 'menu-head', p.storm ? PROTO_UI.stormNow : PROTO_UI.storm(p.stormHours)),
  pairRow(p.storm ? PROTO_UI.outlookNow : PROTO_UI.outlook, PROTO_UI.safe(p.safe), 'gold'), ...(p.hold ? [pairRow('', PROTO_UI.hold(p.hold))] : []), ...(p.risk ? [pairRow('', PROTO_UI.risk(p.risk), 'bad')] : []),
];
/** ซากทุกหลัง : ชื่อ + สถานะ (แตะ = พากล้องไปที่ซาก) */
const protoHouses = (p, onFocus) => [el('div', 'menu-sub', PROTO_UI.houses), ...p.houses.map((h) => {
  const row = button('goal', undefined, () => onFocus(h.tile));
  row.append(el('span', '', PROTO_UI.find(h.find)), el('span', h.state === 'ruin' ? 'muted' : 'gold', PROTO_UI.states[h.state]));
  return row;
})];

// ====================== ต้นแบบเมือง : ทีมอยู่ไหน ซากรอบเมือง ของที่ติดตั้งแล้ว ======================
/** ข่าวติดตั้งเสร็จค้างบนแถบกี่ tick */
const TOWN_NEWS_TICKS = 60, TOWN_NEWS = Object.freeze(['town_install', 'sub_home']);
const townTeam = (t) => t.team.sub ? SUB_UI.team(t.team, t.team.site === null ? '' : subName(t.suburb.lots, t.team.site, t.team.kind)) : TOWN_UI.team(t.team, TOWN_UI.ruin(t.ruins.find((r) => r.id === t.team.site)?.kind));
/** ข่าวล่าสุด : ของที่เพิ่งติดตั้งเสร็จ หรือทีมชานเมืองเพิ่งกลับ (จากพงศาวดาร) · ไม่มี = undefined */
const townNews = (snap, sum) => sum.history.findLast((e) => TOWN_NEWS.includes(e.type) && snap.tick - e.tick < TOWN_NEWS_TICKS);
const newsText = (e) => (e.type === 'sub_home' ? SUB_UI.home(e.loads.map((l) => `${resDef(l.res).name} ${l.n}`).join(' · ')) : `${resDef(e.item).name} : ${TOWN_UI.items[e.item].now}`);
const townSig = (sum) => JSON.stringify([sum.town.suburb?.lead?.part, sum.town.suburb?.lots.map((x) => x.state), sum.town.team && townTeam(sum.town), sum.town.ruins.map((r) => r.state), sum.town.items, sum.town.water, sum.pop.total]);
/** แถวถนนเก่าที่ยังไปต่อได้ + อาคารชานเมืองที่เห็นแล้ว (แตะ = พากล้องไปแล้วเปิดการ์ด) */
function suburbRows(sub, onFocus) {
  if (!sub) return [];
  const line = (tile, name, state, cls) => { const row = button('goal', undefined, () => onFocus(tile)); row.append(el('span', '', name), el('span', cls, state)); return row; };
  const lots = sub.lots.map((x) => line(x.tile, subName(sub.lots, x.id, x.kind), (isStrip(x.kind) ? SUB_UI.strip : SUB_UI).states[x.state], x.state === 'done' ? 'gold' : 'muted'));
  return [el('div', 'menu-sub', SUB_UI.head), ...(sub.lead ? [line(sub.lead.tile, SUB_UI.leadRow(sub.lead.road), SUB_UI.leadState, 'muted')] : []), ...lots];
}
/** แท็บเป้าหมายของเมือง : ซากทุกแห่งพร้อมสถานะ (แตะ = พากล้องไป) · ของในเมือง · น้ำ (บอกเฉย ๆ ไม่ชี้ว่าต้องไปไหนต่อ) */
function townRows(sum, onFocus) {
  const t = sum.town, ruins = t.ruins.map((r) => {
    const row = button('goal', undefined, () => onFocus(r.tile));
    row.append(el('span', '', TOWN_UI.ruin(r.kind)), el('span', r.state === 'done' ? 'gold' : 'muted', TOWN_UI.states[r.state]));
    return row;
  });
  const items = t.items.length ? t.items.map((x) => { const row = pairRow(resDef(x.item).name, bldgDef(sum, x.building).name, 'gold'); row.firstChild.prepend(icon(x.item)); return row; }) : [el('div', 'muted', TOWN_UI.nothing)];
  return [el('div', 'menu-head', t.team ? townTeam(t) : TOWN_UI.calm), el('div', 'menu-sub', TOWN_UI.head), ...ruins, ...suburbRows(t.suburb, onFocus), el('div', 'menu-sub', TOWN_UI.inTown), ...items, pairRow(TOWN_UI.water, TOWN_UI.waterN(sum.pop.total, t.water), sum.pop.total > t.water ? 'bad' : '')];
}
/** แถบใต้นาฬิกาของเมือง : ทีมรอเลือก (ปุ่มเปิดหน้าเลือก) · ทีมอยู่ไหน · ข่าวล่าสุด · ทีมว่าง = ปุ่มพาไปที่ป้ายทาง */
function townLead(snap, sum, { onFocus, onChoose }) {
  const news = townNews(snap, sum), t = sum.town;
  if (t.team?.sub && t.team.doing === 'ask') return [el('div', 'menu-head', townTeam(t)), button('btn primary lead-btn', SUB_UI.choose, onChoose)];
  if (t.team) return [el('div', 'menu-head', townTeam(t))];
  if (news) return [el('div', 'menu-head', newsText(news))];
  const lead = t.suburb?.lead;
  return [el('div', '', TOWN_UI.calm), ...(lead ? [button('btn lead-btn', lead.road ? SUB_UI.walkRoad : SUB_UI.walkOn, () => onFocus(lead.tile))] : [])];
}

/** แถบเป้าถัดไป (ใต้นาฬิกา) : หัว = ด่าน + ความคืบหน้า (แตะ = เมนูแท็บเป้าหมาย) · หนึ่งบรรทัดของงานที่ควรทำต่อ (เป้าอาคารแตะ = เปิดลิ้นชักสร้าง) */
function nextPanel(onBuild, openGoals, townActs) {
  const panel = el('div', 'panel next-goal goal-bar'), last = { sig: '' };
  panel.addEventListener('click', (e) => { if (!e.target.closest('button')) openGoals(); });
  function update(snap, sum) {
    if (sum.town) {
      const rows = townLead(snap, sum, townActs), sig = JSON.stringify([rows.map((r) => r.textContent), sum.town.suburb?.lead?.tile]);
      if (sig !== last.sig) panel.replaceChildren(...rows);
      last.sig = sig;
      return;
    }
    if (sum.proto) {
      const sig = protoSig(sum.proto);
      if (sig !== last.sig) panel.replaceChildren(...protoLead(sum.proto), ...(sum.proto.ruins ? [el('small', 'muted', PROTO_UI.ruinsLeft(sum.proto.ruins))] : []));
      last.sig = sig;
      return;
    }
    const stage = sum.stage, next = nextGoal(sum), total = stage.goals.length, fire = hasFireSite(snap);
    const sig = JSON.stringify([stage.id, doneCount(stage), total, next, sum.shelterFirst, fire], round2);
    if (sig === last.sig) return;
    last.sig = sig;
    const head = button('next-head', total ? GOAL_UI.short(stage.id, doneCount(stage), total) : GOAL_UI.stageTitle(stage.id, stage.name), openGoals);
    head.title = GOAL_UI.allTip;
    head.append(el('span', 'muted', GOAL_UI.all));
    const row = sum.shelterFirst ? shelterLead(fire, onBuild) : next ? goalRow(next, sum, true, onBuild, true) : null;
    panel.replaceChildren(head, ...(row ? [row] : []), ...(total ? [progressBar(stage)] : []));
  }
  return { panel, update };
}

// ====================== เมนูหมู่บ้าน : แท็บผู้คน (ประชากร · ความน่าอยู่ · ของกำนัลคนป่า) ======================
const pctOf = (x) => Math.round(x * 100);
const TRIBE_FRIENDLY = 'friendly', TILE_SEEN = 1;

/** จำนวนคนตามวัย · เตียง · อาชีพ (มากไปน้อย) */
function popRows(pop, beds) {
  const roles = el('div', 'roles'), byRole = Object.entries(pop.byRole).sort((a, b) => b[1] - a[1]);
  roles.append(...byRole.map(([r, n]) => el('span', 'role', POP_UI.role(UNITS[r].name, n))));
  return [
    el('div', 'menu-head', POP_UI.head(pop.total)), pairRow(POP_UI.ages, POP_UI.agesN(pop.adults, pop.children, pop.elders)),
    pairRow(POP_UI.beds, POP_UI.bedsN(beds.used, beds.total)), ...(pop.unhoused ? [pairRow(POP_UI.unhoused, POP_UI.people(pop.unhoused), 'bad')] : []),
    ...(byRole.length ? [el('div', 'menu-sub', POP_UI.rolesHead), roles] : []),
  ];
}

/** ความน่าอยู่ : ปัจจัยละแถว (ชื่อ + โอกาสที่เพิ่ม) · เงื่อนไขที่ยังไม่ผ่าน · คำแนะนำ */
function appealRows(a) {
  const rows = a.factors.map((f) => pairRow(APPEAL_UI.factors[f.key](f.value), APPEAL_UI.add(f.add), f.add > 0 ? 'gold' : ''));
  const m = LIFE.migration, why = a.blocked === 'beds' ? APPEAL_UI.blocked.beds(a.freeBeds, m.group[0]) : a.blocked === 'food' ? APPEAL_UI.blocked.food(m.minFoodDays) : '';
  return [el('div', 'menu-head', APPEAL_UI.head(a.chance)), ...rows, ...(why ? [el('div', 'note', why)] : []), el('small', 'muted', APPEAL_UI.hint)];
}

const appealSig = (a) => [pctOf(a.chance), a.blocked, a.freeBeds, a.factors.map((f) => [pctOf(f.add), typeof f.value === 'number' ? Math.round(f.value * 10) : f.value])];

/** ของกำนัลคนป่า : show = เห็นค่ายแล้ว (ช่องค่ายอยู่ในที่มองเห็น) และยังไม่เป็นมิตร · lacking = ของที่ยังขาด [ชนิด, จำนวน] · ready = กดมอบได้ตอนนี้ */
function giftState(snap, sum) {
  const t = sum.tribe, show = t.camp !== null && t.relation !== TRIBE_FRIENDLY && snap.vis[t.camp] === TILE_SEEN;
  const lacking = show ? Object.entries(t.cost).map(([r, n]) => [r, n - Math.floor(sum.stock[r] || 0)]).filter(([, n]) => n > 0) : [];
  return { show, lacking, pending: !!t.giftPending, cost: t.cost, ready: show && !t.giftPending && !lacking.length };
}

/** ปุ่มมอบของกำนัล + เหตุผล : ของไม่พอหรือกำลังส่งอยู่ = ปุ่มจาง */
function giftRows(g, ico, onGift) {
  if (!g.show) return [];
  const btn = button(g.ready ? 'gift-btn' : 'gift-btn off', undefined, onGift);
  const why = g.pending ? GIFT_UI.pending : g.lacking.length ? GIFT_UI.lack(g.lacking.map(([r, n]) => `${resDef(r).name} ${n}`).join(' ')) : GIFT_UI.ready;
  btn.disabled = !g.ready;
  btn.append(icon(ico), document.createTextNode(GIFT_UI.label), ...Object.entries(g.cost).map(([r, n]) => resChip(r, n)));
  return [el('div', 'menu-head', GIFT_UI.head), btn, el('small', 'muted', why)];
}

/** สวิตช์หยุด/ขยายหมู่บ้าน (บ้านที่ชาวบ้านสร้างเอง) : แสดงเมื่อบ้านเป็นงานของชาวบ้าน */
function expandRow(sum, onExpand) {
  if (!sum.selfBuilt || sum.proto || sum.town) return [];
  const b = button(`btn${sum.expandStop ? ' bad' : ''}`, sum.expandStop ? POP_UI.expandOff : POP_UI.expandOn, () => onExpand(sum.expandStop));
  b.title = POP_UI.expandTip;
  const row = pairRow(POP_UI.expand, '');
  row.lastChild.replaceWith(b);
  return [row];
}

/** ความน่าอยู่มีผลเฉพาะโหมดเดิม · โลกหลังล่ม : คนเร่ร่อนมาเป็นเหตุการณ์ให้ตอบ */
const joinRows = (sum) => (sum.proto || sum.town ? [] : isPathB(sum) ? [el('small', 'muted', PATH_B_UI.migrantNote)] : appealRows(sum.appeal));
const giftIcon = (sum) => (isPathB(sum) ? 'salt' : 'pottery');

function peopleTab(onGift, onExpand) {
  return {
    sig: (snap, sum) => JSON.stringify([sum.pop, sum.beds, sum.expandStop, appealSig(sum.appeal), giftState(snap, sum)]),
    nodes: (snap, sum) => [...popRows(sum.pop, sum.beds), ...expandRow(sum, onExpand), ...joinRows(sum), ...giftRows(giftState(snap, sum), giftIcon(sum), onGift)],
  };
}

// ====================== เมนูหมู่บ้าน (ปุ่มบนแถบสถานะ + แผงแท็บใต้แถบ) ======================
const MENU_PREVIEW = 'menu';   // ?menu=res|goals|people : กางค้างไว้ (ใช้ถ่ายภาพ)

/** villageMenu(tabs { id: { sig(snap, sum), nodes(snap, sum) } }, onChronicle) → { btn, panel, open(id), close() → เคยเปิดอยู่ไหม, update(snap, sum) }
 *  เปิดทีละแท็บ วาดทันทีที่เปิด (จากโลกล่าสุดที่ update ส่งมา) แล้ววาดใหม่เมื่อ sig ของแท็บนั้นเปลี่ยน · ปิดด้วยปุ่มเมนูซ้ำ ปุ่ม ✕ Esc หรือแตะแผนที่ */
function villageMenu(tabs, onChronicle) {
  const panel = el('div', 'panel menu'), head = el('div', 'tabs'), body = el('div', 'menu-body'), tabBtns = new Map(), S = { tab: null, sig: '', lastTab: TAB.res, world: null };
  function paint() {
    if (!S.tab || !S.world) return;
    const sig = tabs[S.tab].sig(...S.world);
    if (sig === S.sig) return;
    S.sig = sig;
    body.replaceChildren(...tabs[S.tab].nodes(...S.world));
  }
  function open(id) {
    S.tab = id;
    S.sig = '';
    if (id) S.lastTab = id;
    panel.hidden = !id;
    btn.classList.toggle('on', !!id);
    for (const [t, b] of tabBtns) b.classList.toggle('on', t === id);
    paint();
  }
  const close = () => { const was = S.tab !== null; open(null); return was; };
  const btn = button('menu-btn', MENU_UI.open, () => (S.tab ? close() : open(S.lastTab)));
  btn.title = MENU_UI.openTip;
  for (const id of Object.keys(tabs)) tabBtns.set(id, button('', MENU_UI.tabs[id], () => open(id)));
  const book = button('chron-btn push', CHRONICLE_UI.open, onChronicle), x = button('chron-btn', MENU_UI.closeMark, close);
  book.prepend(icon('chronicle'));
  x.title = UI.close;
  head.append(...tabBtns.values(), book, x);
  panel.append(head, body);
  document.addEventListener('pointerdown', (e) => { if (e.target instanceof HTMLCanvasElement || e.target.closest?.('.build-open')) close(); });
  function update(snap, sum) {
    S.world = [snap, sum];
    paint();
  }
  const asked = new URLSearchParams(location.search).get(MENU_PREVIEW);
  open(tabs[asked] ? asked : null);
  return { btn, panel, open, close, update };
}

// ====================== นโยบาย (ล่างซ้าย) ======================
/** ปุ่มนโยบาย + รายการเลือก (เปิดขึ้นด้านบน) : เลือกแล้วเรียก onPolicy(id) · ปิดเมื่อแตะที่อื่น · close() ให้ Esc ใช้ */
function policyPanel(onPolicy) {
  const root = el('div', 'policy'), menu = el('div', 'panel pol-menu'), items = new Map(), last = { id: '' };
  menu.hidden = true;
  const close = () => { const was = !menu.hidden; menu.hidden = true; return was; };
  const btn = button('panel pol-btn', undefined, () => { menu.hidden = !menu.hidden; });
  for (const p of Object.values(POLICIES)) {
    const b = button('pol-item', p.name, () => { close(); onPolicy(p.id); });
    b.prepend(icon(p.id));
    items.set(p.id, b);
    menu.append(b);
  }
  document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target)) close(); });
  root.append(menu, btn);
  function update(id) {
    if (id === last.id) return;
    last.id = id;
    btn.replaceChildren(document.createTextNode(`${POLICY_UI.label} : `), el('b', 'gold', `${POLICIES[id].name} ▾`));
    for (const [pid, b] of items) b.classList.toggle('on', pid === id);
  }
  return { root, update, close };
}

// ====================== แจ้งเตือน ======================
/** ไอคอนของคำเตือน (คีย์ของ assets/icons/icons.js) */
const WARN_ICON = { fire_out: 'evening', food_low: 'food', no_bed: 'build', water_short: 'pottery', clothes_short: 'clothes', soil_poor: 'farmer', foe: 'defense', stalled: 'build', short_hands: 'builder', ore_missed: 'copper_ore', store_full: 'build', policy_idle: 'food' };
const warnIcon = (kind, sum) => (kind === 'water_short' && isPathB(sum) ? 'water' : WARN_ICON[kind]);
/** ข้อความของคำเตือน : แบบคงที่ หรือฟังก์ชันที่รับชื่อไทยของอาคาร ของ และอาชีพ */
function warnText(w, sum) {
  const t = (isPathB(sum) && PATH_B_UI.warn[w.kind]) || WARN_TEXT[w.kind];
  if (typeof t === 'string') return t;
  if (w.kind === 'store_full') return t(w.state, w.stage);
  if (w.kind === 'policy_idle') return t(POLICIES[w.policy].name, w.why);
  if (w.roles) return t(w.roles.map((r) => UNITS[r].name));
  return t(bldgDef(sum, w.building).name, resDef(w.res).name, w.why, bldgDef(sum, w.from).name);
}

function alertPill(w, sum, onFocus) {
  const pill = el('span', 'alert');
  pill.append(icon(warnIcon(w.kind, sum)), document.createTextNode(warnText(w, sum)));
  if (w.tile !== undefined) pill.append(button('go', WARN_GO, () => onFocus(w.tile)));
  return pill;
}

/** แถบแจ้งเตือน : หนึ่งแถบต่อคำเตือนที่ยืนอยู่ · ปุ่มไปดูพากล้องไปช่องที่เกิดเหตุ */
function alertsPanel(onFocus) {
  const box = el('div', 'alerts'), last = { sig: '' };
  box.addEventListener('click', (e) => { if (!e.target.closest('button')) box.classList.toggle('all'); });   // จอมือถือเห็นอันแรก แตะ = กางทั้งหมด
  function update(warnings, sum) {
    const sig = warnings.map((w) => `${w.kind}@${w.tile ?? ''}:${warnText(w, sum)}`).join(',');
    if (sig === last.sig) return;
    last.sig = sig;
    box.replaceChildren(...warnings.map((w) => alertPill(w, sum, onFocus)));
    if (warnings.length > 1) box.firstChild.append(el('b', 'more', `+${warnings.length - 1}`));
  }
  return { box, update };
}

/** คำเตือนโอ่งน้ำแสดงเมื่อมีเตาเผาสร้างเสร็จแล้ว (ก่อนนั้นผู้เล่นยังแก้ไม่ได้) · โลกหลังล่มแก้ได้ตั้งแต่ต้น (หอเก็บน้ำฝน) จึงแสดงเสมอ */
const hasKiln = (snap) => snap.sites.some((s) => s.type === 'kiln' && s.stage === 'done');
/** คำเตือนที่ต้นแบบ 5 วันไม่ใช้ : ทำนายพายุอยู่บนแถบแล้ว และไม่ถึงหน้าแล้ง */
const PROTO_MUTE = Object.freeze(['water_short', 'no_bed', 'clothes_short', 'soil_poor', 'ore_missed', 'policy_idle']);
/** เมือง : เหลือเฉพาะอาหารน้อย ไม่มีที่นอน ไฟดับ งานค้าง */
const TOWN_MUTE = Object.freeze(['water_short', 'clothes_short', 'soil_poor', 'ore_missed', 'policy_idle', 'short_hands']);
const visibleWarnings = (snap, sum) => sum.warnings.filter((w) => sum.town ? !TOWN_MUTE.includes(w.kind) : sum.proto ? !PROTO_MUTE.includes(w.kind) : w.kind !== 'water_short' || isPathB(sum) || hasKiln(snap));

// ====================== คนเร่ร่อนขอเข้าหมู่บ้าน (โลกหลังล่ม) ======================
/** การ์ดใต้เป้าถัดไป : อาชีพ ฝีมือ อาหารตอนนี้ → ถ้ารับ เตียงว่าง เวลาที่เหลือ · ปุ่มรับ/ปฏิเสธ · ไม่มีใครรอ = ซ่อน */
function migrantPanel(onMigrants) {
  const panel = el('div', 'panel next-goal'), last = { sig: null };
  function rows(m, me) {
    const acts = el('div', 'row acts');
    acts.append(button('btn primary', MIGRANT_UI.accept, () => onMigrants(true)), button('btn', MIGRANT_UI.reject, () => onMigrants(false)));
    return [
      el('div', 'menu-head', MIGRANT_UI.head(m.size, me)), pairRow(MIGRANT_UI.who, MIGRANT_UI.whoN(UNITS[m.role].name, m.skill)),
      pairRow(MIGRANT_UI.food, MIGRANT_UI.foodN(m.foodDaysNow, m.foodDaysIfAccepted), m.foodDaysIfAccepted < FOOD_WARN_DAYS ? 'bad' : ''),
      pairRow(MIGRANT_UI.beds, String(m.bedsFreeNow), m.bedsFreeNow < m.size ? 'bad' : ''), el('small', 'muted', MIGRANT_UI.daysLeft(m.daysLeft)), acts,
    ];
  }
  /** me = ชื่อตัวฉัน */
  function update(m, me) {
    const sig = m ? JSON.stringify([me, m.id, m.daysLeft, m.bedsFreeNow, MIGRANT_UI.foodN(m.foodDaysNow, m.foodDaysIfAccepted)]) : '';
    if (sig === last.sig) return;
    last.sig = sig;
    panel.hidden = !m;
    panel.replaceChildren(...(m ? rows(m, me) : []));
  }
  return { panel, update };
}

// ====================== ตัวฉัน (โลกหลังล่ม) ======================
/** งานที่สั่งไว้แบบสั้น : ช่วยที่อาคาร หรือเก็บของที่ช่อง · ไม่มี = ว่าง */
function orderText(snap, sum) {
  const o = sum.pioneer.order;
  if (!o) return '';
  if (o.kind === 'tile') return PIONEER_UI.orderTile(PIONEER_UI.goods[o.mode]);
  const site = snap.sites.find((s) => s.id === o.site);
  return site ? PIONEER_UI.orderSite(bldgDef(sum, site.type).name) : '';
}

/** แถบใต้นาฬิกา : ชื่อตัวฉัน (แตะ = การ์ด) + ปุ่มตามฉัน · มีงานที่สั่งไว้ = บอกงาน + ปุ่มปล่อยอิสระ · ไม่มีตัวฉัน (โหมดเดิม หรือรอผู้สืบทอด) = ซ่อน */
function pioneerPanel({ onMe, onFollow, onFree }) {
  const panel = el('div', 'panel next-goal me-bar'), last = { sig: null };
  function rows(name, order, following) {
    const top = el('div', 'row between'), me = button('btn', undefined, onMe), follow = button(following ? 'btn primary' : 'btn', following ? PIONEER_UI.followOn : PIONEER_UI.follow, onFollow);
    me.title = PIONEER_UI.openCard;
    me.append(el('small', 'muted', `${PIONEER_UI.me} `), el('b', 'gold', name));
    follow.title = PIONEER_UI.followTip;
    follow.setAttribute('aria-pressed', String(following));
    top.append(me, follow);
    if (!order) return [top];
    const job = el('div', 'row between'), free = button('btn', PIONEER_UI.free, onFree);
    free.title = PIONEER_UI.freeTip;
    job.style.marginTop = '4px';
    job.append(el('span', 'muted', order), free);
    return [top, job];
  }
  function update(snap, sum, following) {
    const me = sum.pioneer, show = !!me && me.alive, order = show ? orderText(snap, sum) : '', sig = show ? JSON.stringify([me.name, order, following]) : '';
    if (sig === last.sig) return;
    last.sig = sig;
    panel.hidden = !show;
    panel.replaceChildren(...(show ? rows(me.name, order, following) : []));
  }
  return { panel, update };
}

/** จอยเดินของมุมมองตัวละคร (จอสัมผัส) + บรรทัดบอกเหตุใต้จอ · onStick(x, y) : ขวา/หน้า −1..1 · แสดงด้วย body.pov ใน CSS */
const STICK = Object.freeze({ reach: 44, dead: 0.15, sayMs: 3500 });
function walkPad(onStick) {
  const pad = el('div', 'stick'), knob = el('div', 'stick-knob'), say = el('div', 'walk-say'), st = { id: null, timer: 0 };
  pad.append(knob);
  say.hidden = true;
  document.body.append(pad, say);
  const push = (x, y) => {
    const len = Math.hypot(x, y), k = len > 1 ? 1 / len : 1;
    knob.style.transform = `translate(${x * k * STICK.reach}px, ${y * k * STICK.reach}px)`;
    onStick(len < STICK.dead ? 0 : x * k, len < STICK.dead ? 0 : -y * k);
  };
  const aim = (e) => { const r = pad.getBoundingClientRect(); push((e.clientX - r.left - r.width / 2) / STICK.reach, (e.clientY - r.top - r.height / 2) / STICK.reach); };
  const drop = (e) => { if (e && e.pointerId !== st.id) return; st.id = null; push(0, 0); };
  pad.addEventListener('pointerdown', (e) => { if (st.id !== null) return; e.preventDefault(); st.id = e.pointerId; pad.setPointerCapture(e.pointerId); aim(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === st.id) aim(e); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, drop);
  window.addEventListener('blur', () => drop());
  return {
    release: () => drop(),
    say(text) {
      say.textContent = text;
      say.hidden = !text;
      clearTimeout(st.timer);
      st.timer = setTimeout(() => { say.hidden = true; }, STICK.sayMs);
    },
  };
}

/** createHud(mountLeft, mountRight, mountPolicy, { onSpeed(n), onFocus(tileIdx), onHouse(tileIdx), onChoose(), onPolicy(id), onChronicle(), onGift(), onMigrants(accept), onBuild(id), onResource(id), onMe(), onFollow(), onFree() }) → { update(snap, summary, speed, following), escape() → ปิดรายการนโยบายหรือเมนูที่เปิดอยู่ (จริง = ปิดไปหนึ่งอย่าง) } */
export function createHud(mountLeft, mountRight, mountPolicy, { onSpeed, onFocus, onHouse, onChoose, onPolicy, onExpand, onChronicle, onGift, onMigrants, onBuild, onResource, onMe, onFollow, onFree, onPov, onStick }) {
  const build = (id) => { menu.close(); onBuild(id); };
  const menu = villageMenu({ [TAB.res]: resTab(onResource), [TAB.goals]: goalsTab(build, (tile) => { menu.close(); onHouse(tile); }), [TAB.people]: peopleTab(onGift, onExpand) }, onChronicle);
  const clock = clockPanel(onSpeed), status = statusBar(menu.btn, { tab: menu.open, focus: onFocus, build }), next = nextPanel(build, () => menu.open(TAB.goals), { onFocus: (tile) => { menu.close(); onHouse(tile); }, onChoose }), alerts = alertsPanel(onFocus), guests = migrantPanel(onMigrants), mine = pioneerPanel({ onMe, onFollow, onFree }), policy = policyPanel(onPolicy);
  mountLeft.replaceChildren(clock.panel, mine.panel, next.panel, guests.panel, alerts.box);
  mountRight.replaceChildren(status.bar, menu.panel);
  const pad = walkPad(onStick);
  const me = button('btn me-btn', MENU_UI.me, () => { menu.close(); onMe(); });
  const pov = button('btn me-btn', '', () => { menu.close(); onPov(); });
  pov.title = PIONEER_UI.povTip;
  /** จอมือถือ : แถวล่าง = เมนู + ฉัน + มุมมอง (+ ปุ่มสร้างของ buildMenu) · นโยบายย้ายเข้าท้ายเมนู · จอใหญ่ = ที่เดิม */
  function arrange() {
    const phone = phoneQuery.matches;
    (phone ? menu.panel : mountPolicy).append(policy.root);
    if (phone) mountPolicy.replaceChildren(menu.btn, me, pov);
    else { me.remove(); pov.remove(); mine.panel.after(pov); status.bar.append(menu.btn); }
  }
  arrange();
  phoneQuery.addEventListener('change', arrange);
  return {
    escape: () => policy.close() || menu.close(),
    say: pad.say, dropStick: pad.release,
    update(snap, sum, speed, following = false, inPov = null) {
      clock.update(snap.clock, speed, snap.weather);
      next.update(snap, sum);
      alerts.update(visibleWarnings(snap, sum), sum);
      guests.update(sum.pendingMigrants, sum.pioneer?.name);
      mine.update(snap, sum, following);
      me.hidden = !sum.pioneer?.alive;
      pov.hidden = me.hidden || inPov === null;   // null = ภาพ 2D ไม่มีมุมนี้
      pov.textContent = inPov ? PIONEER_UI.povOff : PIONEER_UI.povOn;
      status.update(snap, sum);
      menu.btn.classList.toggle('dot', giftState(snap, sum).ready);   // จุดบนปุ่มเมนู = มอบของกำนัลได้ตอนนี้
      menu.update(snap, sum);
      policy.update(sum.policy);
    },
  };
}
