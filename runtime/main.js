import './addons/linh-dien.js';
import './addons/dao-lu.js';
import './addons/tong-mon.js';
import { missionCombat } from './mission.js';
import { allowedMod, commands, contextActions } from './commands.js';

let tt, mission, drafting;
(window.tuTienMods ??= []).push({
  id: 'dong_tu',
  name: 'Đồng Tu · Bản đồ gốc', version: '3.6.3', author: 'longvuu',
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
// Tiền công mới của Đồng Tu, dùng cùng đơn vị kinh tế và lượt thời gian gốc.
export function incomeInfo(game) {
  const r = game.state.run, n = r?.nhanVat;
  const remaining = n ? core('character/character').thoNguyenToiDa(n) - n.tuoi : 0;
  const unavailable = reason => ({reason,remaining,wage:0});
  if (blocked(r) || game.stepping) return unavailable('Hãy kết thúc sự kiện hoặc trận đang làm.');
  if (r.thongBao || r.thongBaoDai || r.noticeCouncil) return unavailable('Hãy đọc và đóng thông báo trước.');
  if (n.thuongThe > 0) return unavailable('Hãy chữa thương trước khi làm công.');
  const world = game.env.world, slot = world.slot(r.viTri), place = slot.dia_danh && world.place(slot.dia_danh);
  if (r.oNoi !== r.viTri || !['thon','tran','thanh','kinh_do'].includes(place?.loai)) {
    return unavailable('Vào một thôn, trấn, thành hoặc kinh đô rồi bật làm công.');
  }
  const wage = game.read(ctx => {
    const scale = core('kernel/realms'), effects = core('kernel/effects');
    const level = Math.min(n.canhGioi, core('kernel/context').jobLevel(ctx));
    return Math.max(1, Math.floor(effects.stoneRewardAmount(ctx,18) * scale.standardStones(level) / scale.standardStones(0)));
  });
  if (!Number.isSafeInteger(n.linhThach + wage)) return unavailable('Số dư đã chạm giới hạn.');
  return {wage,remaining,reason:''};
}
export function workIncome(game, reserve) {
  const q = incomeInfo(game);
  if (q.reason || q.remaining - 0.5 < reserve) return {paid:0,elapsed:0,line:q.reason || 'Đã giữ đủ mức thọ nguyên đã chọn.'};
  const before = game.state.run;
  let paid = 0;
  game.clearError();
  game.act(ctx => {
    const sat = core('kernel/effects').sitCultivate(ctx,0.5,0.5,false,undefined,true);
    if (!ctx.run.ketThuc && sat >= 0.5 - 1e-6) {
      paid = q.wage;
      core('kernel/effects').addStones(ctx,paid);
      core('kernel/context').log(ctx,`Làm công Đồng Tu: nhận ${paid} linh thạch sau nửa năm.`);
    }
    return 'khong_tick';
  });
  tendFields(game,before);
  const elapsed = game.state.run.nam - before.nam;
  const line = game.state.error || incomeInfo(game).reason || (!paid ? 'Công việc bị gián đoạn, chưa nhận tiền công.' : '');
  return {paid,elapsed,line};
}
export function cultivate(game, level) {
  if (!ready(game.state.run)) return false;
  const start = game.state.run.nam;
  game.act(ctx => core('kernel/effects').ngoiTuLuyen(ctx, 1, 1.1 + level * 0.05));
  return Math.abs(game.state.run.nam - start - 1) < .001;
}
export function sync(game, world) {
  const r = game.state.run, marker = r.modData.dong_tu.multiplayer;
  if (r.ketThuc || r.tran || r.active || r.realmTrip || marker.eventAt === world.eventAt && marker.sites === world.sites.length) return;
  const fog = core('world/suong');
  function reveal(run,slot) {
    const { x, y } = game.env.world.slot(slot);
    if (!fog.daMo(run,x,y)) {
      if (run.vungDaMo === r.vungDaMo) run.vungDaMo = r.vungDaMo.slice();
      fog.moSuong(run,x,y,22,'rumor');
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
    if (!active.some(e => e.id === id && e.slot === slot) && affairs.trongPhamVi(ctx,def,slot)) {
      // Lượt này đóng theo giờ máy chủ, không do một người bế quan nhanh hơn người khác.
      const end = run.nam + core('character/character').thoNguyenToiDa(run.nhanVat) + 1;
      const e = affairs.batDauTheCuc(ctx,def,slot,run.nam,true,end);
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
      const values = params.map(x => x?.petId ? core('familiar/familiar').findFamiliar(ctx.run.nhanVat,x.petId) : x);
      if (path.startsWith('familiar/') && !['upgradeFamiliarCapacity','startRitual'].includes(method)) {
        const count = ['swapFamiliar','devourKin','possessFamiliar'].includes(method) ? 2 : 1;
        for (let i=0; i<count; i++) if (!params[i]?.petId || !values[i]) throw Error('Linh vật không thuộc nhân vật.');
      }
      core(path)[method](ctx,...values);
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
    if (name === 'enterSeclusionAsync') game.enterSeclusion(args[0]);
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
