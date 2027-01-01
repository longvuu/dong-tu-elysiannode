import './addons/linh-dien.js';
import './addons/dao-lu.js';
import './addons/tong-mon.js';
import { missionCombat } from './mission.js';
import { allowedMod, commands, contextActions, familiarOnlyActions, familiarArgCount, ensureEncounter } from './commands.js';

let tt, mission, drafting;
(window.tuTienMods ??= []).push({
  id: 'dong_tu',
  name: 'Đồng Tu · Bản đồ gốc', version: '3.6.14', author: 'longvuu',
  boot(api, mod) {
    tt = api;
    mission = missionCombat(api, mod);
    // Luôn tiêu đúng lượt RNG gốc để bốc lại không làm thay đổi gia thế.
    mod.patch('core/kernel/run', 'randomLinhCan', original => (rng, content, grade, element) => {
      const base = original(rng, content, grade, element);
      if (!drafting) return base;
      drafting.roots = [...content.linhCan.values()].filter(d => (!element || d.thien_menh) && api.core['character/linh_can'].tiLeNac(d, grade) > 0);
      drafting.rollRoot = rng => original(rng, content, grade, element);
      return drafting.root ??= base;
    });
    mod.patch('core/character/kinh_mach', 'chonTheChat', original => (content, origin, rng, bonus, element, banned) => {
      const base = original(content, origin, rng, bonus, element, banned);
      if (!drafting) return base;
      const d = drafting;
      d.bodies = () => [...content.theChat.values()].filter(t => !banned?.includes(t.id) &&
        api.core['character/kinh_mach'].constitutionWeight(t, origin, d.root.he[0]) > 0);
      d.rollBody = rng => original(content, origin, rng, bonus, d.root.he[0], banned);
      return d.body ??= base;
    });
  },
});
const rollLimit = 9999;
const core = key => tt.core[key];
const content = () => tt.game.env.content;
const rootDef = d => core('character/linh_can').linhCanDef(content(), d.root.pham);
const originName = n => core('character/origin_text').originText(content().origins.get(`origin.${n.xuatThan}`), n.gioiTinh).ten || n.xuatThan;
function create(d) {
  drafting = d;
  try {
    const meta = core('kernel/state').createMeta();
    const run = core('kernel/run').createRun(tt.game.env, meta, { seed: d.seed, ten: d.name, gioiTinh: d.gender, difficulty: 'normal', noGateFees: false });
    return { run, meta };
  } finally { drafting = undefined; }
}
export function draft(birth) {
  const d = { rootRoll: 0, bodyRoll: 0, ...birth };
  if (birth.bodyId) d.body = content().theChat.get(birth.bodyId);
  const { run } = create(d);
  d.origin = run.nhanVat.xuatThan;
  return d;
}
export function preview(d, field, target) {
  const isRoot = field === 'root';
  const choices = isRoot ? d.roots : d.bodies();
  const def = () => isRoot ? rootDef(d) : d.body;
  let attempts = 0;
  if (field) {
    if (!['root','body'].includes(field) || (target && !choices.some(t => t.id === target))) throw Error('Mục tiêu không thể bốc với gia thế và hệ hiện tại.');
    const key = field + 'Roll';
    while (d[key] < rollLimit && (!target || def().id !== target)) {
      const rng = core('kernel/rng').Rng.fromSeed(`${d.seed}:${isRoot ? 'linh-can' : 'the-chat'}:${++d[key]}`);
      d[field] = isRoot ? d.rollRoot(rng) : d.rollBody(rng);
      attempts++;
      if (!target) break;
    }
  }
  const ids = items => items.map(t => t.id);
  return { name: d.name, gender: d.gender, origin: d.origin, root: rootDef(d).id, elements: d.root.he, body: d.body.id,
    roots: ids(d.roots), bodies: ids(d.bodies()), attempts, matched: !target || def().id === target,
    rootRoll: d.rootRoll, bodyRoll: d.bodyRoll, limit: rollLimit };
}
export function birth(d, id, playerKey, spawn) {
  const data = create(d), r = data.run;
  if (r.nhanVat.xuatThan !== d.origin || r.nhanVat.theChat !== d.body.id || r.nhanVat.linhCan.pham !== d.root.pham) throw Error('Kết quả khởi tạo không khớp.');
  r.viTri = spawn;
  if (!r.daKhamPha.includes(spawn)) r.daKhamPha.push(spawn);
  const bag = r.nhanVat.tuiDo;
  bag['item.hoi_xuan_dan'] = (bag['item.hoi_xuan_dan'] || 0) + 1;
  r.modData ??= {};
  r.modData.dong_tu = { ...r.modData.dong_tu, multiplayer: { id, playerKey } };
  return data;
}
export function profile(r) {
  const n = r.nhanVat, rules = core('kernel/realms'), c = content();
  const sheet = core('combat/sheet').playerSheet(n, c);
  const strike = sheet.skills.reduce((peak, skill) => ['cong','khong_che'].includes(skill.dang) ? Math.max(peak, skill.uy) : peak, 0);
  const power = Math.round(sheet.maxHp / 4 + 100 * sheet.guard + 4 * (Math.max(sheet.spellPower, sheet.bodyPower ?? 0) + strike) +
    sheet.speed + sheet.sense + sheet.spiritMax + 2 * sheet.spiritPerTurn);
  return { name: n.ten, realm: rules.tenCanhGioi(n.canhGioi,n.tieuCanhGioi), xp: n.tuVi, slot: r.viTri,
    major: n.canhGioi, stage: n.tieuCanhGioi, age: n.tuoi, time: r.nam, stones: n.linhThach, power,
    gender: n.gioiTinh, origin: originName(n), root: core('character/linh_can').linhCanDef(c,n.linhCan.pham).ten,
    body: core('character/kinh_mach').theChatCua(c,n).ten, cap: rules.tuViCan(n.canhGioi,n.tieuCanhGioi),
    dev: !!(r.devUsed || r.dev?.infinite || r.dev?.immortal), difficulty: r.difficulty || 'normal', mods: tt.mods.map(m=>m.id).sort().join(', ') };
}
export function pool(events) {
  return events.flatMap(id => core('world/the_gioi').worldEventCandidates(tt.game.env,content().theCuc.get(id)).slice(0,150).map(slot => ({id, slot})));
}
export function blocked(r) {
  return !r || !!(r.ketThuc || r.tran || r.active || r.realmTrip || r.beQuanDo || r.beQuanTiep || r.longAction || r.contest || r.gateAsk);
}
export function ready(r) {
  return !blocked(r) && r.nhanVat.tuoi + 1 < core('character/character').thoNguyenToiDa(r.nhanVat);
}
// Báo giá chỉ đọc trên ngữ cảnh giả định; mọi thay đổi nhân vật đi qua lệnh game gốc.
const marketDefaults = {capital:60,reserve:100,batch:20,buyYears:3,sellYears:5,lifeReserve:15,minProfit:20};
const marketPlaces = new WeakMap(), marketQuotes = new WeakMap(), marketMetadata = new WeakMap();
function marketMeta(content) {
  let meta = marketMetadata.get(content);
  if (!meta) {
    const defs = [...content.encounters.values()].filter(d=>d.kind === 'cua_hang' && d.tien_ich && !['dau_gia','lua_chon'].includes(d.giao_dien));
    const shops = new Map(defs.map(d=>[d.id,{kind:d.thu_mua===false ? false : d.thu_mua?.kieu ?? 'chuyen',
      kinds:new Set(d.thu_mua?.loai || []),deals:d.choices.some(c=>c.effects?.some(e=>e.ban!==undefined || e.ban_loai!==undefined || e.ban_dac_san!==undefined))}]));
    meta = {defs,shops,items:new Map()};
    marketMetadata.set(content,meta);
  }
  return meta;
}
function marketMaySell(ctx, shop, itemId) {
  const meta = marketMeta(ctx.content), shopInfo = meta.shops.get(shop.id);
  let item = meta.items.get(itemId);
  if (!item) {
    const def = ctx.content.items.get(itemId);
    item = {kind:def?.loai,sellable:!!def && core('encounter/shop/policy').canSellItem(def)};
    meta.items.set(itemId,item);
  }
  return item.sellable && shopInfo && (shopInfo.deals || shopInfo.kind && (shopInfo.kind!=='dung_nghe' || shopInfo.kinds.has(item.kind)));
}
function* marketPrepare(ctx) {
  let catalog = marketPlaces.get(ctx.world);
  if (!catalog) {
    catalog = {places:[],index:0,slots:ctx.world.slots,defs:marketMeta(ctx.content).defs};
    marketPlaces.set(ctx.world,catalog);
  }
  while (catalog.index<catalog.slots.length) {
    const s = catalog.slots[catalog.index++];
    if (!s.an) {
      const ids = catalog.defs.filter(d=>core('encounter/director').matchesPlace(ctx,d,s.id)).map(d=>d.id);
      if (ids.length) catalog.places.push({slot:s.id,ids,name:ctx.world.place(s.dia_danh)?.ten || s.id});
    }
    yield;
  }
}
function marketAdvance(cursor) {
  const start = performance.now();
  let result;
  // Hạn mức mềm: không bắt đầu đơn vị giá tiếp theo sau 12 ms hoặc 16 đơn vị.
  for (let units=0;units<16;units++) {
    result = cursor.next();
    if (result.done || performance.now()-start>=12) break;
  }
  return result;
}
function marketReason(game) {
  const r = game.state.run;
  if (!r || game.stepping || r.ketThuc || r.tran || r.realmTrip || r.beQuanDo || r.beQuanTiep || r.longAction || r.contest || r.gateAsk || r.bienCo) return 'Hãy kết thúc sự kiện, trận đấu hoặc công việc đang làm.';
  if (r.active && !game.shopView()) return 'Hãy xử lý sự kiện trong game rồi bật lại.';
  if (r.thongBao || r.thongBaoDai || r.noticeCouncil) return 'Hãy đọc và đóng thông báo trước.';
  if (r.nhanVat.choCat?.length || Object.values(r.nhanVat.choCat || {}).some(n=>n>0)) return 'Túi đầy: hãy xử lý đồ đang chờ cất trước.';
  if (r.nhanVat.thuongThe > 0) return 'Hãy chữa thương trước khi buôn bán.';
  return '';
}
function marketCtx(ctx, shop, years = 0, itemId, qty) {
  const active = ctx.run.active?.id === shop.id && ctx.run.active?.slot === shop.slot ? ctx.run.active : {id:shop.id,slot:shop.slot,vars:{},nodeFlags:{}};
  const nhanVat = itemId ? {...ctx.run.nhanVat,tuiDo:{...ctx.run.nhanVat.tuiDo,[itemId]:qty}} : ctx.run.nhanVat;
  const run = {...ctx.run,nhanVat,nam:ctx.run.nam+years,viTri:shop.slot,oNoi:shop.slot,active};
  return {...ctx,run,enc:active,noi:shop.slot,readCache:new Map()};
}
function marketNearby(ctx, maxYears) {
  const travel = core('world/travel'), places = marketPlaces.get(ctx.world).places;
  // Hạn mức quét hữu hạn, sắp nơi gần trước; giá/tồn/điều kiện luôn đọc lại từ run hiện tại.
  const near = places.map(s=>({place:s,distance:ctx.world.distance(ctx.run.viTri,s.slot)})).sort((a,b)=>a.distance-b.distance).slice(0,64);
  const shops = [];
  for (const {place:s} of near) {
    const years = travel.travelYears(ctx,s.slot);
    if (!Number.isFinite(years) || years>maxYears) continue;
    for (const id of s.ids) {
      shops.push({slot:s.slot,id,name:s.name,years});
      if (shops.length===256) return shops;
    }
  }
  return shops;
}
function marketSale(ctx, shop, itemId, qty, unitCost, cfg, years = shop.years, perBuy = 1) {
  if (!marketMaySell(ctx,shop,itemId)) return;
  const cc = marketCtx(ctx,shop,years,itemId,qty);
  const policy = core('encounter/shop/policy').shopPolicy(cc);
  if (policy.currency !== 'linh_thach' || policy.treasury) return;
  const sell = core('encounter/shop/view').sellView(cc,itemId,policy);
  if (!sell || sell.locked || sell.lockedReason) return;
  const quote = n=>core('encounter/shop/policy').bestSource(cc,itemId,n,policy)?.total || 0;
  const first = quote(perBuy);
  if (!(first>unitCost*perBuy) || first-unitCost*perBuy<unitCost*perBuy*cfg.minProfit/100) return;
  const cap = Math.min(qty,sell.maxQty,Math.floor(core('world/market_glut').glutRoom(cc,ctx.content.items.get(itemId))));
  let best;
  for (let n=perBuy;n<=cap;n+=perBuy) {
    const revenue = quote(n), cost = unitCost*n;
    if (!(revenue>cost && revenue-cost>=cost*cfg.minProfit/100)) continue;
    const profit = revenue-cost, score = profit/Math.max(.3,years);
    if (!best || score>best.score) best = {sell:shop,qty:n,revenue,cost,profit,score,years};
  }
  return best;
}
function marketOffers(ctx) {
  const policy = core('encounter/shop/policy');
  if (!policy.isShopEncounter(ctx.content,ctx.run) || policy.shopCurrency(ctx) !== 'linh_thach') return [];
  return policy.visibleChoices(ctx).filter(c=>policy.classifyChoice(c.choice)==='offer')
    .map(c=>core('encounter/shop/view').offerView(ctx,c.choice,c.view));
}
function* marketPurchase(ctx, buy, offer, shops, cfg, budget, remaining) {
  const bc = marketCtx(ctx,buy,buy.years), trade = core('encounter/shop/trade');
  const packs = Math.min(Math.floor(cfg.batch/offer.perBuy),offer.maxQty,Math.floor(offer.stock/offer.perBuy));
  const one = trade.shopBuyQuote(bc,offer.index,1);
  if (packs<1 || !(one>0) || one>budget) return;
  const maxPacks = Math.min(packs,Math.floor(budget/one));
  let best;
  for (const sell of shops) {
    yield;
    const years = buy.years+sell.years;
    if (years>remaining-cfg.lifeReserve) continue;
    const sale = marketSale(ctx,sell,offer.itemId,maxPacks*offer.perBuy,one/offer.perBuy,cfg,years,offer.perBuy);
    if (!sale) continue;
    const count = sale.qty/offer.perBuy, cost = trade.shopBuyQuote(bc,offer.index,count);
    if (!(cost>0) || cost>budget || sale.revenue-cost<cost*cfg.minProfit/100) continue;
    const profit = sale.revenue-cost, score = profit/Math.max(.3,years);
    if (!best || score>best.score) best = {...sale,cost,profit,score,packs:count};
  }
  return best;
}
function* marketRouteScan(ctx, scan, cfg, budget, remaining) {
  yield* marketPrepare(ctx);
  scan.shops = marketNearby(ctx,cfg.buyYears);
  yield;
  for (const buy of scan.shops) {
    const bc = marketCtx(ctx,buy,buy.years), offers = marketOffers(bc);
    yield;
    let destinations;
    for (const offer of offers) {
      if (offer.lockedReason || offer.fake || offer.treasure || offer.currency !== 'linh_thach' || offer.perBuy<1 || offer.stock<offer.perBuy || offer.maxQty<1) continue;
      if (!destinations) { destinations = marketNearby({...bc,run:{...bc.run,nam:ctx.run.nam}},cfg.sellYears); yield; }
      const sale = yield* marketPurchase(ctx,buy,offer,destinations,cfg,budget,remaining);
      if (sale && (!scan.best || sale.score>scan.best.score)) scan.best = {...sale,buy,itemId:offer.itemId,item:ctx.content.items.get(offer.itemId).ten,index:offer.index};
      yield;
    }
    scan.index++;
  }
}
function* marketFindSale(ctx, job, have, remaining) {
  const c = job.cargo;
  let best;
  for (const shop of marketNearby(ctx,job.sellYears)) {
    yield;
    if (job.skipped.has(shop.slot+'|'+shop.id) || shop.years>remaining-job.lifeReserve) continue;
    const sale = marketSale(ctx,shop,c.itemId,have,c.cost/c.bought,job);
    if (sale && (!best || sale.score>best.score)) best = sale;
  }
  return best;
}
export function incomeInfo(game, options = {}) {
  const cfg = {...marketDefaults,...options}, r = game.state.run;
  const key = Object.keys(marketDefaults).map(k=>cfg[k]).join('|');
  let scan = marketQuotes.get(r);
  if (scan?.key === key && scan.quote?.pending === false) return scan.quote;
  const remaining = r ? core('character/character').thoNguyenToiDa(r.nhanVat)-r.nhanVat.tuoi : 0;
  const budget = r ? Math.max(0,Math.min(r.nhanVat.linhThach-cfg.reserve,Math.floor(r.nhanVat.linhThach*cfg.capital/100))) : 0;
  let reason = marketReason(game);
  if (!reason && remaining<cfg.lifeReserve) reason = 'Không đủ thọ nguyên dự phòng.';
  if (!reason && budget<1) reason = 'Không đủ vốn sau khi giữ lại linh thạch dự phòng.';
  if (reason) return {reason,remaining,budget};
  if (scan?.key !== key) {
    scan = {key,index:0,shops:[],quote:{reason:'Đang chuẩn bị quét chợ… Chưa mua hàng.',remaining,budget,pending:true,scanned:0,shops:0}};
    scan.cursor = game.read(ctx=>marketRouteScan(ctx,scan,cfg,budget,remaining));
    marketQuotes.set(r,scan);
    return scan.quote;
  }
  const step = marketAdvance(scan.cursor), pending = !step.done;
  if (!pending) scan.cursor = undefined;
  reason = pending ? `Đang quét tiệm ${scan.index}/${scan.shops.length || '?'}… Chưa mua hàng.` : !scan.best ? 'Không có hàng còn bán đủ lãi trong phạm vi, vốn và sức chứa túi đã chọn.' : '';
  return scan.quote = {reason,remaining,budget,route:scan.best,pending,scanned:scan.index,shops:scan.shops.length};
}
export function incomeStep(game, job) {
  const cfg = job, r = game.state.run, reason = marketReason(game);
  if (reason) return reason;
  const remaining = core('character/character').thoNguyenToiDa(r.nhanVat)-r.nhanVat.tuoi;
  if (remaining<cfg.lifeReserve) return 'Đã chạm mức thọ nguyên dự phòng.';
  const command = (name,...args) => {
    const before = game.state.run;
    game.clearError();
    game[name](...args);
    tendFields(game,before);
    if (game.state.error) throw Error(game.state.error);
  };
  const go = shop => {
    if (r.active) {
      if (r.viTri === shop.slot && game.shopView()?.encounterId === shop.id) return true;
      command('leaveShop'); return false;
    }
    if (r.viTri !== shop.slot || r.oNoi !== shop.slot) {
      const years = game.travelYears(shop.slot);
      if (!Number.isFinite(years) || years>remaining-cfg.lifeReserve) throw Error('Không đủ thọ nguyên để đi và giữ dự phòng.');
      command('enterNode',shop.slot);
      if (game.state.run.viTri !== shop.slot && !marketReason(game)) throw Error('Không đi tới được nơi đã chọn.');
      return false;
    }
    const allowed = game.read(ctx=>core('encounter/director').placeActivities(ctx,shop.slot).some(a=>a.id===shop.id && !a.lockedReason));
    if (!allowed) throw Error('Tiệm không còn mở hoặc không đủ điều kiện vào.');
    command('chooseActivity',shop.id);
    if (!game.shopView() && !marketReason(game)) throw Error('Không mở được tiệm.');
    return false;
  };
  if (job.phase === 'plan') {
    const quote = incomeInfo(game,cfg);
    job.quote = quote;
    if (quote.pending) return;
    if (quote.reason) return quote.reason;
    job.route = quote.route; job.phase = 'toBuy'; return;
  }
  if (job.phase === 'toBuy') { if (go(job.route.buy)) job.phase = 'buy'; return; }
  if (job.phase === 'buy') {
    const view = game.shopView(), route = job.route;
    if (!view || view.encounterId !== route.buy.id) return 'Tiệm mua đã thay đổi.';
    const offer = view.offers.find(o=>o.itemId===route.itemId && !o.lockedReason && !o.fake && !o.treasure && o.currency==='linh_thach');
    if (!offer) return 'Hết hàng, túi đầy hoặc không đủ vốn mua.';
    const budget = Math.max(0,Math.min(r.nhanVat.linhThach-cfg.reserve,Math.floor(r.nhanVat.linhThach*cfg.capital/100)));
    if (!job.purchaseScan) {
      job.purchaseScan = game.read(ctx=>marketPurchase(ctx,{...route.buy,years:0},offer,marketNearby(ctx,cfg.sellYears),cfg,budget,remaining));
      return;
    }
    const step = marketAdvance(job.purchaseScan);
    if (!step.done) return;
    job.purchaseScan = undefined;
    const choice = step.value;
    if (!choice || game.shopBuyQuote(offer.index,choice.packs) !== choice.cost) return 'Giá hoặc tồn kho đã đổi: không còn lãi đủ mức, không mua.';
    job.quote = {...job.quote,reason:'',route:{...route,...choice}};
    const baseline = r.nhanVat.tuiDo[route.itemId] || 0, money = r.nhanVat.linhThach;
    // Ghi mốc bảo vệ trước lệnh: nếu lệnh mua ném lỗi sau khi commit, scheduler vẫn lưu run mới.
    job.cargo = {itemId:route.itemId,item:route.item,baseline,bought:0,left:0,cost:0};
    try { command('shopBuy',offer.index,choice.packs); }
    finally {
      const after = game.state.run.nhanVat;
      job.cargo.bought = job.cargo.left = Math.max(0,(after.tuiDo[route.itemId] || 0)-baseline);
      job.cargo.cost = money-after.linhThach;
    }
    if (!job.cargo.bought || job.cargo.cost<=0) return 'Không mua được hàng; đã dừng để kiểm tra túi.';
    job.phase = 'pickSell'; job.skipped = new Set(); return;
  }
  if (job.phase === 'pickSell') {
    const c = job.cargo, have = Math.min(c.left,Math.max(0,(r.nhanVat.tuiDo[c.itemId] || 0)-c.baseline));
    if (have !== c.left) return 'Số hàng trong túi đã thay đổi; giữ nguyên đồ cũ và dừng.';
    if (!job.saleScan) { job.saleScan = game.read(ctx=>marketFindSale(ctx,job,have,remaining)); return; }
    const step = marketAdvance(job.saleScan);
    if (!step.done) return;
    job.saleScan = undefined;
    const best = step.value;
    if (!best) return 'Không còn nơi thu đủ lãi. Hàng đã mua vẫn ở trong túi; hãy tự xử lý.';
    job.route.sell = best.sell; job.sale = best; job.phase = 'toSell';
    job.quote = {...job.quote,reason:'',route:{...job.route,...best}};
    job.skipped.add(best.sell.slot+'|'+best.sell.id); return;
  }
  if (job.phase === 'toSell') { if (go(job.route.sell)) job.phase = 'sell'; return; }
  if (job.phase === 'sell') {
    const c = job.cargo, view = game.shopView();
    if (!view || view.encounterId !== job.route.sell.id || view.currency !== 'linh_thach') return 'Tiệm bán đã thay đổi.';
    if ((r.nhanVat.tuiDo[c.itemId] || 0)<c.baseline+c.left) return 'Túi đã thay đổi; không bán đồ có trước.';
    const sale = game.read(ctx=>marketSale(ctx,{...job.route.sell,years:0},c.itemId,c.left,c.cost/c.bought,cfg,0));
    if (!sale) { job.phase = 'pickSell'; return; }
    const revenue = game.shopSellQuote(c.itemId,sale.qty), cost = c.cost*sale.qty/c.bought;
    if (!(revenue>cost) || revenue-cost<cost*cfg.minProfit/100) { job.phase = 'pickSell'; return; }
    const money = r.nhanVat.linhThach;
    let sold;
    try { command('shopSell',c.itemId,sale.qty); }
    finally {
      const after = game.state.run.nhanVat;
      sold = (r.nhanVat.tuiDo[c.itemId] || 0)-(after.tuiDo[c.itemId] || 0);
      if (sold>0 && sold<=c.left) {
        c.left -= sold;
        job.earned += after.linhThach-money-c.cost*sold/c.bought;
        if (c.left) job.phase = 'pickSell';
        else { job.rounds++; job.cargo = undefined; job.phase = 'plan'; }
      }
    }
    if (sold !== sale.qty) return 'Số hàng bán không khớp; đã dừng để kiểm tra.';
    return;
  }
  return 'Kế hoạch buôn bán không hợp lệ.';
}
export function cultivate(game, level) {
  if (!ready(game.state.run)) return false;
  const start = game.state.run.nam;
  game.act(ctx => core('kernel/effects').sitCultivate(ctx, 1, 1.1 + level * 0.05));
  return Math.abs(game.state.run.nam - start - 1) < .001;
}
export function sync(game, world) {
  const r = game.state.run, marker = r.modData.dong_tu.multiplayer;
  if (r.ketThuc || r.tran || r.active || r.realmTrip || marker.eventAt === world.eventAt && marker.sites === world.sites.length) return;
  const fog = core('world/suong');
  function reveal(run,slot) {
    const { x, y } = game.env.world.slot(slot);
    if (!fog.isRevealed(run,x,y)) {
      if (run.vungDaMo === r.vungDaMo) run.vungDaMo = r.vungDaMo?.slice();
      fog.revealFog(run,x,y,22,'rumor');
    }
  }
  function revealSites(run) {
    for (let i = marker.sites || 0; i < world.sites.length; i++) reveal(run,world.sites[i]);
    run.modData.dong_tu.multiplayer.sites = world.sites.length;
  }
  // Mở đất chung không phải lượt chơi: chỉ thay vùng sáng và mốc đã nhận, giữ nguyên hội thoại và thông báo.
  if (marker.eventAt === world.eventAt) {
    const multiplayer = { ...marker };
    const dong_tu = { ...r.modData.dong_tu, multiplayer };
    const run = { ...r, modData: { ...r.modData, dong_tu } };
    revealSites(run);
    game.store.setState({run});
    return;
  }
  game.act(ctx => {
    const { run } = ctx, old = run.modData.dong_tu.multiplayer;
    revealSites(run);
    const active = run.theGioi.dangDien;
    if (old.created) {
      const i = active.findIndex(e => e.id === old.event && e.slot === old.slot && e.tuNam === old.start && e.denNam === old.end);
      if (i >= 0) active.splice(i,1);
    }
    const { id, slot } = world.event;
    const def = ctx.content.theCuc.get(id), affairs = core('world/the_gioi');
    Object.assign(old,{eventAt:world.eventAt,event:id,slot,created:false});
    if (!active.some(e => e.id === id && e.slot === slot) && affairs.inScope(ctx,def,slot)) {
      // Lượt này đóng theo giờ máy chủ, không do một người bế quan nhanh hơn người khác.
      const end = run.nam + core('character/character').thoNguyenToiDa(run.nhanVat) + 1;
      const e = affairs.startWorldAffair(ctx,def,slot,run.nam,true,end);
      if (e) Object.assign(old,{created:true,start:e.tuNam,end:e.denNam});
    }
    reveal(run,slot);
    return 'khong_tick';
  });
}
export const loadout = r => mission.loadout(r.nhanVat);
export function frame(group,run,request) {
  mission.host(group);
  if (group.aid.battle && !run.tran) return request('endAid',{id:group.aid.id});
  mission.sync(group,{self:group.aid.owner,run},request);
}
function tendFields(game,before) {
  const next = game.state.run;
  if (next && !next.ketThuc && next.nam > before.nam && next.modData?.linh_dien_quan_gia?.nong) {
    game.modAction('linh_dien_quan_gia','cham');
  }
}
const counts = new Set(['useItem','usePendingItem','putInStorage','takeFromStorage','storeInSect','takeFromSect','discardItem','shopBuy','shopOrder','shopSell']);
const amounts = new Set(['sectDonate','adminDeposit','adminWithdraw']);
function validateCommand(name,args,r) {
  if (name === 'deliverDemand' && (args.length < 4 || args.length > 5 ||
      !Number.isSafeInteger(args[0]) || args[0] < 0 || args[0] > 1000 ||
      typeof args[1] !== 'string' || !args[1].length || args[1].length > 200 ||
      !Number.isSafeInteger(args[2]) || args[2] < 1 || args[2] > 1e12 ||
      !core('world/demand_order').DEMAND_MODES.includes(args[3]) ||
      args[4] != null && (typeof args[4] !== 'string' || !args[4].length || args[4].length > 200))) throw Error('Lựa chọn tiếp tế không hợp lệ.');
  if (name === 'startTraining' && (args.length !== 1 || !core('progress/training_room').isTrainingOptions(args[0]))) throw Error('Lựa chọn phòng tập không hợp lệ.');
  if (['restartTraining','stopTraining','closeTraining'].includes(name) && args.length) throw Error('Lệnh phòng tập không hợp lệ.');
  if (name === 'greetAll' && (args.length !== 1 || !Array.isArray(args[0]) || args[0].length > 1000 || !args[0].every(id => typeof id === 'string' && id.length <= 200))) throw Error('Lựa chọn chào hỏi không hợp lệ.');
  const qty = counts.has(name) ? args[1] : name === 'giftTo' ? args[2] : amounts.has(name) ? args[0] : undefined;
  if (qty !== undefined && (!Number.isSafeInteger(qty) || qty < 1 || qty > 1e12)) throw Error('Số lượng không hợp lệ.');
  if (name === 'resume' && !r.active?.waiting) throw Error('Không có lựa chọn đang chờ.');
}
const portraitLayers = new Set(['hat','hairfront','hair','eyes','eyebrows','mouth','nose','head','back','body','facefull','faceleft','npc']);
function validPortraitRecipe(ct) {
  if (typeof ct !== 'string' || ct.length > 400) return false;
  const [artwork, ...parts] = ct.split('~'), seen = new Set();
  if (!['man','woman'].includes(artwork) || !parts.length) return false;
  let layers = 0;
  for (const part of parts) {
    const match = /^([a-z_]+)\.([A-Za-z0-9_-]+)(?:\.(-?\d+))?$/.exec(part);
    if (!match || match[0] !== part || seen.has(match[1])) return false;
    const [,type,id,offset] = match;
    seen.add(type);
    if (type === 'ns') {
      // Các nút chọn bậc nhan sắc có thể vượt ngoài khoảng của thanh kéo.
      if (offset !== undefined || !/^-?\d+$/.test(id) || !Number.isSafeInteger(+id) || Math.abs(+id) > 10000) return false;
    } else {
      if (!portraitLayers.has(type) || !/^[A-Za-z0-9_][A-Za-z0-9_-]*$/.test(id) ||
          offset !== undefined && (!Number.isSafeInteger(+offset) || Math.abs(+offset) > 8)) return false;
      layers++;
    }
  }
  return layers > 0 && (!seen.has('npc') || layers === 1);
}
// Chỉ lưu lựa chọn ngoại hình, không nhận bất kỳ trường chỉ số hay save từ máy khách.
function portraitAction(ctx, action, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error('Ngoại hình không hợp lệ.');
  const d = ctx.run.modData.chan_dung ??= {a:[],n:{}};
  if (action === 'chon') {
    const {ct,g} = payload;
    const gender = ctx.run.nhanVat.gioiTinh === 'nu' ? 'woman' : 'man';
    // g là giới tính thật để gắn lựa chọn với nhân vật; tiền tố ct chỉ là kho tranh.
    if (g !== gender || Object.keys(payload).some(key => key !== 'ct' && key !== 'g') ||
        ct !== null && ct !== '' && !validPortraitRecipe(ct)) {
      throw Error('Công thức tạo hình không hợp lệ.');
    }
    d.chon = ct ? {ct,g} : null;
    return;
  }
  if (action !== 'giu' || !Array.isArray(payload.moi) || payload.moi.length > 32) throw Error('Bộ nhớ chân dung không hợp lệ.');
  const fields = new Set(['g','tuoi','nhom','phai','ta','tong','toc','canhGioi','vai','tang']);
  const known = new Map(d.a.map((value,index)=>[value,index]));
  for (const row of payload.moi) {
    if (!Array.isArray(row) || row.length !== 2) throw Error('Chân dung không hợp lệ.');
    const [id,traits] = row;
    if (typeof id !== 'string' || id !== 'ta' && !Object.hasOwn(ctx.run.npc,id)) continue;
    if (!traits || typeof traits !== 'object' || Array.isArray(traits) ||
        Object.entries(traits).some(([key,value])=>!fields.has(key) ||
          (['ta','tang'].includes(key) ? typeof value !== 'boolean' : ['tuoi','canhGioi'].includes(key) ?
            !Number.isInteger(value) || value < 0 || value > 200 : typeof value !== 'string' || value.length > 80)) ||
        !['man','woman'].includes(traits.g)) throw Error('Đặc điểm chân dung không hợp lệ.');
    const value = JSON.stringify(traits);
    let index = known.get(value);
    if (index === undefined) { index = d.a.length; known.set(value,index); d.a.push(value); }
    d.n[id] = index;
  }
  if (JSON.stringify(d).length > 60000) {
    for (const id of Object.keys(d.n)) if (id !== 'ta' && !ctx.run.npc[id]?.song) delete d.n[id];
    const compact = [], indices = new Map();
    for (const id of Object.keys(d.n)) {
      const old = d.n[id];
      if (!indices.has(old)) { indices.set(old,compact.length); compact.push(d.a[old]); }
      d.n[id] = indices.get(old);
    }
    d.a = compact;
  }
}
export function hasEncounter(game, id) {
  return ensureEncounter(tt,game.env.content,id);
}
export function act(game, name, args, group) {
  const r = game.state.run;
  if (!Array.isArray(args) || args.length > 10 || !r || r.ketThuc) throw Error('Lệnh không hợp lệ.');
  game.clearError();
  mission.host(group);
  if (name === 'modAction' && args[0] === 'chan_dung' && allowedMod(args[0],args[1])) {
    game.act(ctx => {
      if (args.length !== 3) throw Error('Lệnh ngoại hình không hợp lệ.');
      portraitAction(ctx,args[1],args[2]);
      if (r.thongBao !== undefined) ctx.run.thongBao = r.thongBao;
      return 'khong_tick';
    });
  } else if (name === 'modAction' && allowedMod(args[0], args[1])) game.modAction(...args);
  else if (name === 'context') {
    const [path, method, params] = args;
    if (!Object.hasOwn(contextActions,path) || !contextActions[path].split(' ').includes(method) || !Array.isArray(params)) throw Error('Lệnh ngoài danh sách.');
    game.act(ctx => {
      const count = path.startsWith('familiar/') ? familiarArgCount(method) : 0;
      const values = params.slice();
      for (let i=0; i<count; i++) {
        const ref = params[i];
        if (!ref || typeof ref.petId !== 'string' || Object.keys(ref).length !== 1) throw Error('Linh vật không thuộc nhân vật.');
        values[i] = core('familiar/familiar').findFamiliar(ctx.run.nhanVat,ref.petId);
        if (!values[i]) throw Error('Linh vật không thuộc nhân vật.');
      }
      const result = core(path)[method](...(familiarOnlyActions.has(method) ? values : [ctx,...values]));
      const error = typeof result === 'string' ? result : result?.error;
      if (error) throw new (core('kernel/context').PlayerError)(error);
      return 'khong_tick';
    });
  } else {
    if (!commands.has(name)) throw Error('Lệnh không hợp lệ.');
    validateCommand(name,args,r);
    // Bấm bản đồ gửi enterNode một lần. Game tự kiểm tra đường đi, tính thời gian rồi mới vào nơi đó.
    if ((name === 'enterNode' || name === 'travelTo') && !game.env.world.hasSlot(args[0])) {
      game.store.setState({error:'Địa điểm không tồn tại trên bản đồ máy chủ.'});
      return;
    }
    if (name === 'doAction' && !game.canDo(args[0])) throw Error('Không thể mở sự kiện ở đây.');
    if ((['enterSeclusion','enterSeclusionAsync'].includes(name) || name === 'resume' && r.active?.id === 'ev.be_quan') && args[0] != null) {
      const { nam, dan } = args[0];
      if (!Number.isFinite(nam) || nam < 0 || nam > 2000 || !Array.isArray(dan) || dan.length > 2) throw Error('Lựa chọn bế quan không hợp lệ.');
    }
    if (name === 'deliverDemand') game.deliverDemand(...args.slice(0,4),args[4] ?? undefined);
    else if (name === 'enterSeclusionAsync') game.enterSeclusion(args[0]);
    else game[name](...args);
  }
  tendFields(game,r);
}
export function transfer(game, row, out, incoming) {
  const r = game.state.run, old = r.modData.dong_tu.trade;
  if (row.commit !== undefined && (!old?.held || old.id !== row.id)) return !old?.held && (!row.commit || old?.id === row.id);
  if (row.commit === undefined && (blocked(r) || old?.held || old?.id === row.id)) return false;
  game.act(ctx => {
    const n = ctx.run.nhanVat, data = ctx.run.modData.dong_tu;
    const bag = core('character/tui_do'), c = ctx.content;
    if (row.commit === undefined) {
      if (n.linhThach < out.stones) throw Error('Thiếu linh thạch.');
      if (out.item) {
        const base = c.items.get(core('kernel/item_quality').ungradedId(out.item));
        if (!base || !c.items.has(out.item) || !core('encounter/shop/policy').canSellItem(base) || base.theo_kiep || base.pham_cap === 8 ||
          base.tag?.some(tag=>['nhiem_vu','quest','chi_khai_bao','su_kien','khong_ban'].includes(tag)) || bag.oTrangBiCua(c,base.id) ||
          core('character/item_lock').isItemLocked(n,out.item) || bag.soTrongO(n,c,out.item)<out.count) throw Error('Không thể ký gửi.');
        bag.layKhoiTui(ctx,out.item,out.count,true);
      }
      n.linhThach -= out.stones;
      data.trade = {id:row.id,held:true,mine:out,theirs:incoming};
    } else {
      const credit = row.commit ? old.theirs : old.mine;
      n.linhThach += credit.stones;
      if (credit.item) {
        const dest = bag.conCho(n,c,credit.item) ? n.tuiDo : (n.choCat ??= {});
        dest[credit.item] = (dest[credit.item] || 0) + credit.count;
      }
      data.trade = {id:row.id,commit:row.commit};
    }
    return 'khong_tick';
  });
  const current = game.state.run.modData.dong_tu.trade;
  return current?.id === row.id && (row.commit === undefined ? !!current.held : current.commit === row.commit);
}
