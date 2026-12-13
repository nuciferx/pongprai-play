// hud.js — แถบสถานะ : บนจอมีเฉพาะค่าที่ต้องเห็นตลอด · ค่าอื่นอยู่ในเมนูหมู่บ้าน (ปุ่ม "เมนู")
// ซ้ายบน = นาฬิกา + ปุ่มความเร็ว · เป้าถัดไปหนึ่งบรรทัด · คำเตือน | ขวาบน = อาหาร คน เตียง กองไฟ ไม้ ดิน หิน + ปุ่มเมนู (แท็บ ทรัพยากร เป้าหมาย ผู้คน · พงศาวดาร)
// อ่านจาก snapshot (นาฬิกา อาคาร) และ summary เท่านั้น · ผูก event ใน JS ที่นี่ที่เดียว · ข้อความมาจาก strings.js
import { BUILDINGS, GAME_META, HOMES, HUB, LIFE, POLICIES, RESOURCES, START, UNITS } from '../sim/gameDb.js';
import { icon } from '../../assets/icons/icons.js';
import { SEASON_TEXT, UI, SPEED_TEXT, RES_BAR, GOAL_UI, BUILDING_PURPOSE, WARN_TEXT, WARN_GO, WEATHER_TEXT, POLICY_UI, CHRONICLE_UI, GIFT_UI, APPEAL_UI, RES_INFO, MENU_UI, POP_UI } from './strings.js';

const pad2 = (n) => String(n).padStart(2, '0');
const timeText = (minute) => `${pad2(Math.floor(minute / 60))}:${pad2(minute % 60)}`;
const dateText = (c) => `${UI.year} ${c.year} · ${SEASON_TEXT[c.season]} · ${UI.day} ${c.day}/${GAME_META.daysPerSeason}`;
/** อาหารเหลือน้อยกว่านี้ (วัน) ขึ้นสีเตือน */
const FOOD_WARN_DAYS = 2;
/** ของที่ใช้สร้างแทบทุกอาคาร : จำนวนอยู่บนแถบตลอด (ชนิดอื่นดูในเมนูแท็บทรัพยากร) */
const BAR_RES = Object.freeze(['wood', 'clay', 'stone']);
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
    const b = button('', SPEED_TEXT(n), () => onSpeed(n));
    b.title = n === 0 ? UI.pause : UI.speedLabel(n);
    buttons.set(n, b);
    speedRow.append(b);
  }
  const text = el('div'), panel = el('div', 'panel clock'), last = { time: '', date: '', speed: -1, sun: -1, wx: '' };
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
    }
  }
  return { panel, update };
}

/** ชิปทรัพยากรหนึ่งชนิด : ไอคอนสี (.i-<ชนิด>) + จำนวน */
function resChip(id, n) {
  const c = el('span', 'res-chip'), ico = icon(id);
  c.title = RESOURCES[id].name;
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
    { label: RES_BAR.fire, value: fireText(sum.fire, !!camp), bad: !!camp && !sum.fire.fuel, tip: camp ? RES_BAR.fireTip : RES_BAR.fireNoneTip, at: camp ? camp.tile : -1, run: () => (camp ? go.focus(camp.tile) : go.build(FIRST_FIRE)) },
  ];
}

/** ค่าหนึ่งช่องบนแถบ : ปุ่ม ชื่อจาง + ค่าตัวหนา (สีเตือนเมื่อ bad) */
function vitalChip(v) {
  const chip = button('vital', undefined, v.run);
  chip.classList.toggle('bad', v.bad);
  chip.title = v.tip;
  chip.append(el('small', '', v.label), el('b', '', v.value));
  return chip;
}

/** แถบสถานะ : ค่าที่ต้องเห็นตลอด + ไม้ ดิน หิน (แตะ = เมนูแท็บทรัพยากร) + ปุ่มเมนู · วาดใหม่เมื่อค่าเปลี่ยนจริง · go = { tab(id), focus(tileIdx), build(id) } */
function statusBar(menuBtn, go) {
  const bar = el('div', 'panel vitals'), box = el('span', 'vital-list'), mats = button('mats', undefined, () => go.tab(TAB.res)), last = { sig: '' };
  mats.title = RES_INFO.tip;
  bar.append(box, mats, menuBtn);
  function update(snap, sum) {
    const rows = vitalsOf(snap, sum, go), stock = BAR_RES.map((id) => Math.floor(sum.stock[id] || 0)), sig = JSON.stringify([rows, stock]);
    if (sig === last.sig) return;
    last.sig = sig;
    box.replaceChildren(...rows.map(vitalChip));
    mats.replaceChildren(...BAR_RES.map((id, i) => resChip(id, stock[i])));
  }
  return { bar, update };
}

// ====================== เมนูหมู่บ้าน : แท็บทรัพยากร ======================
/** แถวตาราง : ไอคอน + ชื่อ · จำนวน · คืออะไร (สั้น) · แตะแถว = หน้าต่างรายละเอียด (onPick) */
function resTableRow(id, n, onPick) {
  const row = el('tr', n > 0 ? 'res-row' : 'res-row none'), name = el('td', 'res-name', RESOURCES[id].name), what = el('td', 'muted', RES_INFO.what[id] || '');
  name.prepend(icon(id));
  row.tabIndex = 0;
  row.title = RES_INFO.rowTip;
  row.append(name, el('td', 'res-n', String(Math.floor(n))), what);
  row.addEventListener('click', () => onPick(id));
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); } });
  return row;
}

/** แท็บทรัพยากร : ทุกชนิดในเกม (ยังไม่มี = จาง) */
function resTab(onPick) {
  const ids = Object.keys(RESOURCES);
  return {
    sig: (snap, sum) => ids.map((id) => Math.floor(sum.stock[id] || 0)).join(','),
    nodes(snap, sum) {
      const table = el('table', 'res-table'), head = el('tr');
      for (const h of RES_INFO.cols) head.append(el('th', '', h));
      table.append(head, ...ids.map((id) => resTableRow(id, sum.stock[id] || 0, onPick)));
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
function goalLabel(g) {
  if (g.key === 'minYear') return { text: GOAL_UI.year(g.need) };
  if (g.key === 'minPop') return { text: GOAL_UI.pop };
  if (g.key === 'campLevel') return { text: GOAL_UI.camp(g.need, HUB.levels[g.need - 1].name) };
  if (g.key === 'minRevealedRatio') return { text: GOAL_UI.revealed };
  if (g.key === 'hasCrossing') return { text: GOAL_UI.crossing };
  if (g.key.startsWith(KEY_BUILDING)) return { text: GOAL_UI.building(BUILDINGS[g.key.slice(KEY_BUILDING.length)].name) };
  const res = g.key.slice(KEY_RES.length);
  return { text: GOAL_UI.resource(RESOURCES[res].name), ico: res };
}

const goalBuilding = (g) => (g.key.startsWith(KEY_BUILDING) ? g.key.slice(KEY_BUILDING.length) : null);

/** เป้าถัดไปที่ทำได้ตอนนี้ : เป้าอาคารแรกที่ยังไม่ครบและปลดแล้ว · ไม่มี = เป้าแรกที่ยังไม่ครบ · ช่วงยังไม่ครบที่นอน = null (ใช้ข้อความนำแทน) */
function nextGoal(sum) {
  const open = sum.shelterFirst ? [] : sum.stage.goals.filter((g) => !g.done);
  return open.find((g) => sum.unlocked.includes(goalBuilding(g))) || open[0] || null;
}

/** แถวเป้า : เป้าอาคารเป็นปุ่มเปิดลิ้นชักสร้างที่อาคารนั้น · เป้าถัดไปมีลูกศรและตัวหนา · brief = ไม่มีบรรทัด "ใช้ทำอะไร" (แถบใต้นาฬิกา) */
function goalRow(g, isNext, onBuild, brief = false) {
  const { text, ico } = goalLabel(g), built = goalBuilding(g), id = built && BUILDINGS[built].beds && !HOMES.playerPlaces ? null : built, purpose = id ? BUILDING_PURPOSE[id] : '';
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
    row.title = [purpose, GOAL_UI.openBuild(BUILDINGS[id].name)].filter(Boolean).join(' · ');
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
function goalsTab(onBuild) {
  return {
    sig: (snap, sum) => JSON.stringify([sum.stage, sum.unlocked, sum.shelterFirst, hasFireSite(snap)], round2),
    nodes(snap, sum) {
      const stage = sum.stage, next = nextGoal(sum), total = stage.goals.length;
      const head = el('div', 'menu-head', GOAL_UI.stageTitle(stage.id, stage.name) + (total ? GOAL_UI.progress(doneCount(stage), total) : ''));
      if (!total) return [head, el('div', 'goal', GOAL_UI.noGoals)];
      const lead = sum.shelterFirst ? [shelterLead(hasFireSite(snap), onBuild)] : [];
      return [head, progressBar(stage), ...lead, ...stage.goals.map((g) => goalRow(g, g === next, onBuild))];
    },
  };
}

/** แถบเป้าถัดไป (ใต้นาฬิกา) : หัว = ด่าน + ความคืบหน้า (แตะ = เมนูแท็บเป้าหมาย) · หนึ่งบรรทัดของงานที่ควรทำต่อ (เป้าอาคารแตะ = เปิดลิ้นชักสร้าง) */
function nextPanel(onBuild, openGoals) {
  const panel = el('div', 'panel next-goal'), last = { sig: '' };
  function update(snap, sum) {
    const stage = sum.stage, next = nextGoal(sum), total = stage.goals.length, fire = hasFireSite(snap);
    const sig = JSON.stringify([stage.id, doneCount(stage), total, next, sum.shelterFirst, fire], round2);
    if (sig === last.sig) return;
    last.sig = sig;
    const head = button('next-head', total ? GOAL_UI.short(stage.id, doneCount(stage), total) : GOAL_UI.stageTitle(stage.id, stage.name), openGoals);
    head.title = GOAL_UI.allTip;
    head.append(el('span', 'muted', GOAL_UI.all));
    const row = sum.shelterFirst ? shelterLead(fire, onBuild) : next ? goalRow(next, true, onBuild, true) : null;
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
function giftRows(g, onGift) {
  if (!g.show) return [];
  const btn = button(g.ready ? 'gift-btn' : 'gift-btn off', undefined, onGift);
  const why = g.pending ? GIFT_UI.pending : g.lacking.length ? GIFT_UI.lack(g.lacking.map(([r, n]) => `${RESOURCES[r].name} ${n}`).join(' ')) : GIFT_UI.ready;
  btn.disabled = !g.ready;
  btn.append(icon('pottery'), document.createTextNode(GIFT_UI.label), ...Object.entries(g.cost).map(([r, n]) => resChip(r, n)));
  return [el('div', 'menu-head', GIFT_UI.head), btn, el('small', 'muted', why)];
}

/** สวิตช์หยุด/ขยายหมู่บ้าน (บ้านที่ชาวบ้านสร้างเอง) : แสดงเมื่อบ้านเป็นงานของชาวบ้าน */
function expandRow(sum, onExpand) {
  if (!sum.selfBuilt) return [];
  const b = button(`btn${sum.expandStop ? ' bad' : ''}`, sum.expandStop ? POP_UI.expandOff : POP_UI.expandOn, () => onExpand(sum.expandStop));
  b.title = POP_UI.expandTip;
  const row = pairRow(POP_UI.expand, '');
  row.lastChild.replaceWith(b);
  return [row];
}

function peopleTab(onGift, onExpand) {
  return {
    sig: (snap, sum) => JSON.stringify([sum.pop, sum.beds, sum.expandStop, appealSig(sum.appeal), giftState(snap, sum)]),
    nodes: (snap, sum) => [...popRows(sum.pop, sum.beds), ...expandRow(sum, onExpand), ...appealRows(sum.appeal), ...giftRows(giftState(snap, sum), onGift)],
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
  document.addEventListener('pointerdown', (e) => { if (e.target instanceof HTMLCanvasElement) close(); });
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
const WARN_ICON = { fire_out: 'evening', food_low: 'food', no_bed: 'build', water_short: 'pottery', foe: 'defense', stalled: 'build', short_hands: 'builder', ore_missed: 'copper_ore', store_full: 'build', policy_idle: 'food' };
/** ข้อความของคำเตือน : แบบคงที่ หรือฟังก์ชันที่รับชื่อไทยของอาคาร ของ และอาชีพ */
function warnText(w) {
  const t = WARN_TEXT[w.kind];
  if (typeof t === 'string') return t;
  if (w.kind === 'store_full') return t(w.state, w.stage);
  if (w.kind === 'policy_idle') return t(POLICIES[w.policy].name, w.why);
  if (w.roles) return t(w.roles.map((r) => UNITS[r].name));
  return t(BUILDINGS[w.building].name, RESOURCES[w.res].name, w.why, BUILDINGS[w.from].name);
}

function alertPill(w, onFocus) {
  const pill = el('span', 'alert');
  pill.append(icon(WARN_ICON[w.kind]), document.createTextNode(warnText(w)));
  if (w.tile !== undefined) pill.append(button('go', WARN_GO, () => onFocus(w.tile)));
  return pill;
}

/** แถบแจ้งเตือน : หนึ่งแถบต่อคำเตือนที่ยืนอยู่ · ปุ่มไปดูพากล้องไปช่องที่เกิดเหตุ */
function alertsPanel(onFocus) {
  const box = el('div', 'alerts'), last = { sig: '' };
  function update(warnings) {
    const sig = warnings.map((w) => `${w.kind}@${w.tile ?? ''}:${warnText(w)}`).join(',');
    if (sig === last.sig) return;
    last.sig = sig;
    box.replaceChildren(...warnings.map((w) => alertPill(w, onFocus)));
  }
  return { box, update };
}

/** คำเตือนโอ่งน้ำแสดงเมื่อมีเตาเผาสร้างเสร็จแล้ว (ก่อนนั้นผู้เล่นยังแก้ไม่ได้) */
const hasKiln = (snap) => snap.sites.some((s) => s.type === 'kiln' && s.stage === 'done');
const visibleWarnings = (snap, warnings) => warnings.filter((w) => w.kind !== 'water_short' || hasKiln(snap));

/** createHud(mountLeft, mountRight, mountPolicy, { onSpeed(n), onFocus(tileIdx), onPolicy(id), onChronicle(), onGift(), onBuild(id), onResource(id) }) → { update(snap, summary, speed), escape() → ปิดรายการนโยบายหรือเมนูที่เปิดอยู่ (จริง = ปิดไปหนึ่งอย่าง) } */
export function createHud(mountLeft, mountRight, mountPolicy, { onSpeed, onFocus, onPolicy, onExpand, onChronicle, onGift, onBuild, onResource }) {
  const build = (id) => { menu.close(); onBuild(id); };
  const menu = villageMenu({ [TAB.res]: resTab(onResource), [TAB.goals]: goalsTab(build), [TAB.people]: peopleTab(onGift, onExpand) }, onChronicle);
  const clock = clockPanel(onSpeed), status = statusBar(menu.btn, { tab: menu.open, focus: onFocus, build }), next = nextPanel(build, () => menu.open(TAB.goals)), alerts = alertsPanel(onFocus), policy = policyPanel(onPolicy);
  mountLeft.replaceChildren(clock.panel, next.panel, alerts.box);
  mountRight.replaceChildren(status.bar, menu.panel);
  mountPolicy.replaceChildren(policy.root);
  return {
    escape: () => policy.close() || menu.close(),
    update(snap, sum, speed) {
      clock.update(snap.clock, speed, snap.weather);
      next.update(snap, sum);
      alerts.update(visibleWarnings(snap, sum.warnings));
      status.update(snap, sum);
      menu.btn.classList.toggle('dot', giftState(snap, sum).ready);   // จุดบนปุ่มเมนู = มอบของกำนัลได้ตอนนี้
      menu.update(snap, sum);
      policy.update(sum.policy);
    },
  };
}
