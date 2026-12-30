// Tông Môn Mở Rộng · Đồng Tu · Vạn Kiếp Tu Tiên 0.3.6f
const ID = 'tong_mon_mo_rong';
const DEFAULTS = { toc_do: 'vua', mo_rong: true, suc_chua: 'x100', tu_cap: '2', quyen_tong_chu: true };
const VAULT_CAP = 1000;
const RANK = { inner_disciple: 1, core_disciple: 2, guardian: 3, elder: 4, vice_leader: 5, leader: 6, ancestor: 7 };
const RANK_NAME = { inner_disciple: 'Nội môn', core_disciple: 'Chân truyền', guardian: 'Hộ pháp', elder: 'Trưởng lão', vice_leader: 'Phó tông chủ', leader: 'Tông chủ', ancestor: 'Lão tổ' };
const KINDS = [
  { key: 'linh_duoc', name: 'Linh dược', types: ['linh_duoc'], weight: 3 },
  { key: 'yeu_tai', name: 'Tài liệu yêu thú', types: ['yeu_tai'], weight: 3 },
  { key: 'nguyen_lieu', name: 'Nguyên liệu', types: ['nguyen_lieu'], weight: 2 },
  { key: 'dan_duoc', name: 'Đan dược', types: ['dan_duoc'], weight: 1.5 },
  { key: 'phap_khi', name: 'Pháp khí', types: ['phap_khi'], weight: 1, gear: true },
  { key: 'cong_phap', name: 'Công pháp', types: ['cong_phap'], weight: 1, gear: true, wide: true },
  { key: 'phu_tran', name: 'Bùa chú và trận bàn', types: ['phu_luc', 'tran_ban'], weight: 0.8, wide: true },
  { key: 'do_pho', name: 'Đồ phổ', types: ['don_phuong'], weight: 0.5, wide: true },
];
const kindsFor = mod => mod.options?.mo_rong === false ? KINDS.filter(k => !k.wide) : KINDS;
const kindOf = (kinds, it) => it && kinds.find(k => k.types.includes(it.loai));
const eligible = it => it && it.gia > 0 && (it.pham_cap ?? 1) <= 7 && !it.thuoc && !it.fake_of && !it.id.includes('~') &&
  !it.tag?.some(t => ['chi_khai_bao', 'rieng_bi_canh', 'chi_luyen', 'nhiem_vu', 'quest'].includes(t));
const isGear = it => it.loai === 'phap_khi' || it.loai === 'cong_phap';
const rankOf = n => RANK[n.factionRank] ?? 0;
const canWork = (n, year) => year - n.namSinh >= 16 && !(n.injuredUntil > year || n.expeditionUntil > year) &&
  (!n.modJob || n.modJob.mod === ID || n.modJob.until <= year);

function admin(tt, ctx) {
  const info = tt.core['admin/view'].adminAdminOf(ctx, 'sect');
  return info?.st.kind === 'sect' && (info.st.role === 'head' || info.st.role === 'ancestor') ? info : undefined;
}
function inSect(tt, ctx, key, n) {
  return n?.song && n.theLuc && (n.theLuc === key || tt.core['world/faction'].factionKeyOf(ctx, n.theLuc) === key);
}
function members(tt, ctx, key) {
  return Object.keys(ctx.run.npc).filter(id => {
    const n = ctx.run.npc[id];
    return rankOf(n) < 6 && inSect(tt, ctx, key, n);
  }).sort();
}

// Dữ liệu cũ dùng trực tiếp vault/supply. Giữ nguyên cho tông đầu, tách riêng khi đổi tông.
function dataFor(run, key, write = false) {
  const root = run.modData?.[ID];
  if (!write) return !root?.sectKey || root.sectKey === key ? root : root.otherSects?.[key];
  const data = (run.modData ??= {})[ID] ??= {};
  data.sectKey ??= key;
  return data.sectKey === key ? data : ((data.otherSects ??= {})[key] ??= {});
}

if (typeof window !== 'undefined' && !window.tuTienMods?.some(m => m.id === ID)) (window.tuTienMods ??= []).push({
  id: ID,
  name: 'Tông Môn Mở Rộng',
  version: '0.7.12',
  author: 'ChatGPT',
  apiVersion: 1,
  devices: ['mobile', 'desktop'],
  options: DEFAULTS,

  boot(tt, mod) {
    const C = tt.core;
    const { log, PlayerError } = C['kernel/context'];
    const faction = C['world/faction'];
    const bag = C['character/bag'];
    const goods = C['admin/goods'];
    const law = C['progress/sect_law'];
    const kinds = kindsFor(mod);
    const rate = ({ it: 0.06, vua: 0.12, nhieu: 0.24 })[mod.options?.toc_do] ?? 0.12;
    const issueLimit = Number(mod.options?.tu_cap ?? DEFAULTS.tu_cap);
    const fail = text => { throw new PlayerError(text); };
    const own = (ctx, key, st) => {
      const info = admin(tt, ctx);
      return info && info.key === key && info.st === st;
    };

    // Mọi thao tác dùng chính run của giao dịch, kể cả khi máy chủ lần lượt chạy nhiều người chơi.
    function action(name, apply) {
      mod.addAction(name, (ctx, args = {}) => {
        const info = admin(tt, ctx);
        if (!info) fail('Chỉ Tông Chủ hoặc Lão Tổ mới có quyền điều hành tông môn.');
        const r = ctx.run;
        if (r.ketThuc || r.tran || r.active || r.realmTrip) fail('Hãy kết thúc hoạt động hiện tại trước khi điều hành tông môn.');
        if (!args || typeof args !== 'object' || Array.isArray(args)) fail('Lệnh tông môn không hợp lệ.');
        apply(ctx, args, info, dataFor(r, info.key, true));
        return 'khong_tick';
      });
    }

    const EXPEL = 'Trục xuất khỏi tông';
    const canExpel = (ctx, n) => !C['character/bond_rules'].isPlayerPupil(n) && !(n.sectLeniency >= ctx.run.nam);
    action('resolve_family_case', (ctx, { id, decision }, { key, st }, data) => {
      const item = data.cases?.find(c => c.id === id && c.status === 'pending');
      const n = ctx.run.npc[item?.npcId];
      if (!item || item.sect !== ctx.run.tongMon?.slot || (item.adminKey && item.adminKey !== key) ||
          !inSect(tt, ctx, key, n) || rankOf(n) >= 6) fail('Vụ việc không còn chờ giải quyết ở tông này.');
      if (!['uphold', 'reduce', 'pardon'].includes(decision) && !(decision === 'retrial' && item.severity === 'normal')) {
        fail('Quyết định không hợp lệ.');
      }
      item.status = 'resolved';
      item.decision = decision;
      item.resolvedYear = ctx.run.nam;
      if (decision === 'pardon') {
        const cost = item.severity === 'major' ? 2 : 1;
        st.prestige = Math.max(0, st.prestige - cost);
        item.result = `Được miễn hình phạt; uy danh tông môn giảm ${cost} điểm.`;
      } else if (decision === 'reduce') {
        item.result = 'Tông Chủ/Lão Tổ chấp thuận giảm nhẹ hình phạt.';
      } else if (decision === 'retrial') {
        item.result = 'Yêu cầu Chấp pháp đường xét xử lại.';
      } else if (item.sentence === EXPEL && item.severity === 'major') {
        if (canExpel(ctx, n)) {
          faction.expelMember(ctx, item.npcId, { silent: true });
          if (ctx.run.tongMon.recommended?.includes(item.npcId)) law.addGuilt(ctx, 'vouch');
          item.result = 'Giữ nguyên án trục xuất khỏi tông môn.';
        } else {
          if (n.sectLeniency >= ctx.run.nam) delete n.sectLeniency;
          item.result = 'Được bảo hộ, thay án trục xuất bằng diện bích.';
        }
      } else item.result = `Giữ nguyên phán quyết: ${item.sentence}.`;
      faction.addSectNews(ctx, item.sect, `${item.name}: ${item.result}`, { who: item.npcId, verdict: true });
    });

    // Tách thân thuộc khỏi lượt xét xử tự động. Không đổi cờ sống/chết hay RNG thế giới.
    mod.patch('core/progress/sect_law', 'npcVerdicts', original => (ctx, tm) => {
      const run = ctx.run;
      const key = faction.ownSect(ctx);
      if (!key || tm.hall === 'law') return original(ctx, tm);
      const leaders = [], others = [];
      for (const id of Object.keys(run.npc)) {
        const n = run.npc[id];
        if (inSect(tt, ctx, key, n)) (rankOf(n) >= 6 ? leaders : others).push(id);
      }
      if (admin(tt, ctx)) leaders.push('player');
      if (!leaders.length) return original(ctx, tm);
      const kin = others.filter(id => leaders.some(leader =>
        C['character/family_kin'].sameLine(run, id, leader) || (leader === 'player'
          ? run.npc[id].danhPhan === 'dao_lu'
          : C['character/npc_bonds'].bondKind(ctx, run.npc[id], leader) === 'consort'))).sort();
      if (!kin.length) return original(ctx, tm);
      const places = kin.map(id => run.npc[id].theLuc);
      for (const id of kin) delete run.npc[id].theLuc;
      try { original(ctx, tm); }
      finally { kin.forEach((id, i) => { run.npc[id].theLuc = places[i]; }); }

      const reasons = law.verdictReasons(ctx);
      if (!reasons.length) return;
      const rolls = Math.max(1, Math.round(C['kernel/time'].beatYears(ctx)));
      const year = Math.floor(run.nhipCuoi ?? run.nam);
      const chance = 0.1 * (law.lawHooks.verdictMult?.(ctx) ?? 1);
      for (let y = year - rolls + 1; y <= year; y++) {
        const rng = C['kernel/rng'].Rng.fromSeed(`${run.seed}|family-sect-verdict|${tm.slot}|${y}`);
        if (!rng.chance(chance)) continue;
        const npcId = rng.pick(kin), offenseId = rng.pick(reasons);
        const n = run.npc[npcId], name = n.ten ?? npcId;
        const id = `${tm.slot}:${npcId}:${offenseId}:${y}`;
        const data = dataFor(run, key, true);
        if (data.cases?.some(c => c.id === id) || data.reminders?.some(r => r.id === id)) continue;
        const offense = law.ruleName(offenseId);
        const weight = C['balance/sect'].SECT_CODE.find(r => r.id === offenseId)?.weight ?? 15;
        const major = weight > 30;
        let text;
        if (weight <= 10) {
          text = 'Được nhắc nhở riêng; không áp dụng hình phạt.';
          data.reminders = (data.reminders ?? []).filter(r => r.year >= y - 5);
          data.reminders.push({ id, name, offense, year: y, text });
        } else {
          const sentence = major && rng.chance(0.2) && canExpel(ctx, n) ? EXPEL : rng.pick(major
            ? ['Phạt diện bích nặng', 'Thụ hình', 'Phạt cống hiến nặng']
            : ['Phạt diện bích', 'Chịu thụ hình', 'Phạt cống hiến']);
          text = major ? 'Vụ việc nghiêm trọng, chờ người đứng đầu phê chuẩn.' : `Chấp pháp đường tuyên: ${sentence.toLowerCase()}; có quyền kháng nghị.`;
          const cases = data.cases ??= [];
          cases.push({ id, sect: tm.slot, adminKey: key, npcId, name, offense, offenseId, weight, year: y,
            sentence, severity: major ? 'major' : 'normal', status: 'pending' });
          if (cases.length > 30) cases.splice(0, cases.length - 30);
        }
        faction.addSectNews(ctx, tm.slot, `${name}: ${offense}. ${text}`, { who: npcId, year: y, verdict: weight > 10 });
      }
    }, { expect: '78d0f3e3' });

    mod.patch('core/admin/goods', 'capOf', original => (ctx, key) => {
      const cap = original(ctx, key);
      return admin(tt, ctx)?.key === key ? cap * 100 : cap;
    }, { expect: 'b981b0e7' });

    const free = mod.options?.quyen_tong_chu !== false;
    mod.patch('core/admin/view', 'goodsView', original => (ctx, key, st) => {
      const view = original(ctx, key, st);
      if (view && own(ctx, key, st)) {
        // goodsCap của game là bí danh giữ hàm gốc, không đi qua capOf đã bọc.
        view.cap = goods.capOf(ctx, key);
        if (free) {
          view.taken = 0;
          view.takeCap = 999999;
          for (const item of view.stored) item.price = 0;
        }
      }
      return view;
    }, { expect: '32764a83' });

    if (free) {
      // takePrice không có tham số tông/nhà. Chỉ miễn phí trên đúng kho tông đang quản lý.
      mod.patch('core/admin/goods', 'takeBlock', original => (ctx, st, index) => {
        if (st.kind !== 'sect' || admin(tt, ctx)?.st !== st) return original(ctx, st, index);
        const item = Number.isSafeInteger(index) && st.goods?.[index];
        if (!item) return 'Không có vật phẩm này.';
        if (!bag.roomLeft(ctx.run.nhanVat, ctx.content, item.id)) return 'Túi đầy.';
      }, { expect: '93c2f888' });
      mod.patch('core/admin/goods', 'takeGoods', original => (ctx, st, index) => {
        if (st.kind !== 'sect' || admin(tt, ctx)?.st !== st) return original(ctx, st, index);
        const block = goods.takeBlock(ctx, st, index);
        if (block) return block;
        const item = st.goods[index];
        st.goods.splice(index, 1);
        bag.receiveToBag(ctx, item.id, 1, 'shop');
      }, { expect: 'a88851d7' });
      // Lão Tổ bị chặn ở lớp lệnh chung. Chỉ mở đúng thao tác lấy sản phẩm, vẫn kiểm tra nơi xử việc.
      mod.patch('core/admin/actions', 'doTakeGoods', original => (ctx, index, clan = false) => {
        const info = !clan && admin(tt, ctx);
        if (!info || info.st.role !== 'ancestor') return original(ctx, index, clan);
        const { key, st } = info;
        C['admin/stats'].syncAdmin(ctx, key);
        return C['admin/core'].placeBlock(ctx, key, st) ?? goods.takeGoods(ctx, st, index);
      }, { expect: 'c3ea21e7' });

      // 0.3.6a kiểm tra hạn mức ngay trong exchangePlan, trước khi trừ tiền. Không miễn cho lệnh rút tiền mặt.
      mod.patch('core/progress/sect', 'exchangePlan', original => (ctx, price, count = 1) =>
        admin(tt, ctx) ? { congHien: 0, stones: 0, penalty: false } : original(ctx, price, count), { expect: '9eefb5ac' });
      mod.patch('core/encounter/shop/view', 'buildShopView', original => ctx => {
        const view = original(ctx);
        if (view?.treasury && admin(tt, ctx)) {
          view.treasury.penalty = false;
          view.treasury.free = view.treasury.room = Number.MAX_SAFE_INTEGER;
          for (const offer of view.offers) if (offer.treasuryStones != null) offer.unitPrice = offer.treasuryStones = 0;
        }
        return view;
      }, { expect: '713097ef' });

      mod.patch('core/progress/sect_storage', 'takeFromSect', original => (ctx, id, qty = 1) => {
        const tm = ctx.run.tongMon;
        if (!tm || tm.slot !== ctx.run.flags.mon_phai || !admin(tt, ctx) || ctx.run.viTri === tm.slot) return original(ctx, id, qty);
        if (!Number.isSafeInteger(qty) || qty < 1 || !ctx.content.items.has(id) || !tm.storage?.[id]) return 'Kho không có vật phẩm này.';
        const result = C['progress/cave_dwelling'].withdrawFromStorage(ctx, tm.storage, id, qty);
        if (!Object.keys(tm.storage).length) delete tm.storage;
        return result;
      }, { expect: '0f0d8f71' });
    }

    function supplyRng(seed) {
      let h = 1779033703 ^ seed.length;
      for (let i = 0; i < seed.length; i++) {
        h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
      }
      let a = h >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    // Chỉ nhớ danh mục nội dung tĩnh, không giữ NPC, run hay kết quả tìm của người chơi.
    const poolCache = new WeakMap();
    function poolsFor(items, realm) {
      let byRealm = poolCache.get(items);
      if (!byRealm) poolCache.set(items, byRealm = new Map());
      if (byRealm.has(realm)) return byRealm.get(realm);
      const pools = new Map();
      for (const it of items.values()) {
        const kind = kindOf(kinds, it);
        if (!kind || !eligible(it) || !fits(it, kind, realm)) continue;
        let pool = pools.get(kind);
        if (!pool) pools.set(kind, pool = { entries: [], total: 0 });
        pool.total += 1 / (1 + (it.pham_cap ?? 1));
        pool.entries.push({ id: it.id, end: pool.total });
      }
      byRealm.set(realm, pools);
      return pools;
    }
    function fits(it, kind, realm) {
      return (it.pham_cap ?? 1) <= 1 + realm + (realm >= 3 ? 1 : 0) && (!kind.gear || (it.canh_gioi ?? 0) <= realm);
    }
    function gather(ctx, data, workers, year, force) {
      const vault = data.vault ??= [];
      const items = ctx.content.items;
      const order = data.supply?.order ?? 'auto';
      const wanted = order === 'item' && items.get(data.supply.item);
      const desiredKind = eligible(wanted) && kindOf(kinds, wanted);
      let needed = data.supply?.amount ?? 1;
      const stock = new Map();
      for (const g of vault) {
        if (g.id === wanted?.id) needed--;
        const k = kindOf(kinds, items.get(g.id));
        stock.set(k, (stock.get(k) ?? 0) + 1);
      }
      const min = Math.min(...kinds.filter(k => !k.wide).map(k => stock.get(k) ?? 0));
      const weight = k => k.weight * (order === 'auto' || order === 'item'
        ? !k.wide && (stock.get(k) ?? 0) === min ? 3 : 1 : order === k.key ? 8 : 1);
      data.supplyCount = (data.supplyCount ?? 0) + 1;
      const rand = supplyRng(`${ctx.run.seed}|sect-supply|${data.sectKey ?? faction.ownSect(ctx)}|${year}|${data.supplyCount}`);
      let added = 0, swapped = 0, worst = -1;
      const price = id => items.get(id)?.gia ?? 0;
      for (const id of workers) {
        const realm = ctx.run.npc[id].canhGioi ?? 0;
        if (!force && rand() >= rate * (0.5 + 0.35 * realm)) continue;
        let found;
        if (needed > 0 && desiredKind && fits(wanted, desiredKind, realm) && rand() < 0.5) found = wanted.id;
        else {
          const pools = poolsFor(items, realm);
          let total = 0;
          for (const kind of pools.keys()) total += weight(kind);
          let r = rand() * total;
          for (const [kind, pool] of pools) {
            if ((r -= weight(kind)) >= 0) continue;
            const pick = rand() * pool.total;
            found = pool.entries.find(x => x.end > pick).id;
            break;
          }
        }
        if (!found) continue;
        if (vault.length < VAULT_CAP) vault.push({ id: found, year });
        else {
          if (worst < 0) {
            worst = 0;
            for (let i = 1; i < vault.length; i++) if (price(vault[i].id) < price(vault[worst].id)) worst = i;
          }
          if (price(found) <= price(vault[worst].id)) continue;
          if (vault[worst].id === wanted?.id) needed++;
          vault[worst] = { id: found, year };
          worst = -1;
          swapped++;
        }
        if (found === wanted?.id) needed--;
        added++;
      }
      if (added) log(ctx, `Đệ tử mang về ${added} món nhập Bảo khố${swapped ? `, thay ${swapped} món giá trị thấp` : ''}.`);
      return added;
    }

    function useful(ctx, n, it) {
      if (!it || n.bag?.[it.id] || (it.canh_gioi ?? 0) > n.canhGioi) return false;
      if (it.loai === 'dan_duoc') return goods.pillCount(ctx, n) < 3;
      if (!isGear(it)) return true;
      if (!C['character/npc_items'].carriableGear(it, n.canhGioi)) return false;
      const same = C['kernel/item_quality'].sameItem;
      // Đệ tử thông thường dùng gear; chỉ thân thuộc có stash. Không chuyển chế độ trang bị của NPC.
      if (!n.stash) return (n.gear?.length ?? 0) < C['balance/social'].NPC_GEAR_MAX && !n.gear?.some(id => same(id, it.id));
      if (n.stash.length >= C['balance/nurture'].STASH_MAX || n.stash.some(s => same(s.id, it.id))) return false;
      const stash = C['character/stash'];
      const carry = stash.kinCarry(ctx.content, n, stash.schoolOfNpc(ctx.content, n));
      const slot = stash.isSkillItem(it) ? 'skill' : 'passive';
      return carry[slot].length < carry.slots[slot];
    }
    function report(ctx, key, data, recipientId, it, year) {
      const n = ctx.run.npc[recipientId];
      let target = 8, supervisorId;
      const playerRank = ctx.run.admin[key].role === 'head' ? 6 : 7;
      for (const id in ctx.run.npc) {
        const other = ctx.run.npc[id], rank = rankOf(other);
        if (rank <= rankOf(n) || rank > target || (rank === target && id >= supervisorId) || !inSect(tt, ctx, key, other)) continue;
        target = rank;
        supervisorId = id;
      }
      if (target >= playerRank) supervisorId = '__player__';
      const reports = data.managerReports ??= {};
      const entries = reports[supervisorId] ??= [];
      entries.push({ year, recipientId, recipientName: n.ten ?? recipientId, recipientRank: n.factionRank,
        supervisorId, itemId: it.id, itemName: it.ten, qty: 1 });
      if (entries.length > 20) entries.splice(0, entries.length - 20);
      // Giới hạn số báo cáo lưu lại khi người quản lý thay đổi qua nhiều đời.
      const managers = Object.keys(reports);
      if (managers.length > 20) delete reports[managers.find(id => id !== supervisorId && id !== '__player__')];
      if (supervisorId === '__player__') faction.addSectNews(ctx, ctx.run.tongMon?.slot ?? key,
        `${n.ten ?? recipientId} (${RANK_NAME[n.factionRank] ?? 'Đệ tử'}) được cấp ${it.ten} từ Kho Tông.`, { who: recipientId, year });
    }
    function give(ctx, key, data, npcId, it, index, year) {
      const n = ctx.run.npc[npcId];
      if (!isGear(it)) (n.bag ??= {})[it.id] = 1;
      else if (!n.stash) (n.gear ??= []).push(it.id);
      else {
        const name = ctx.run.factionOverlay?.[key]?.name ?? key;
        if (!C['character/npc_items'].stashAdd(ctx, n, it.id, 'sect', `sect:${name}`, year)) fail('Không thể cấp trang bị cho đệ tử.');
      }
      data.vault.splice(index, 1);
      report(ctx, key, data, npcId, it, year);
    }
    function autoIssue(ctx, key, data, ids, year) {
      if (issueLimit <= 0 || !data.vault?.length) return;
      if (data.issueYear !== year) {
        data.issueYear = year;
        data.issuedByNpc = {};
        data.issued = 0;
      }
      if (data.issued >= issueLimit) return;
      const candidates = ids.filter(id => {
        const n = ctx.run.npc[id], rank = rankOf(n);
        return n.canhGioi >= 1 && rank >= 1 && rank <= 4;
      });
      const skipped = new Set(), done = [];
      for (let i = 0; candidates.length && i < data.vault.length && data.issued < issueLimit;) {
        const id = data.vault[i].id;
        const it = ctx.content.items.get(id);
        if (skipped.has(id) || !it || (it.loai !== 'dan_duoc' && !isGear(it))) { i++; continue; }
        let recipient, least = Infinity;
        for (const npcId of candidates) {
          const n = ctx.run.npc[npcId];
          if ((data.issuedByNpc[npcId] ?? 0) >= (rankOf(n) === 1 ? 1 : 2) || !useful(ctx, n, it)) continue;
          const count = it.loai === 'dan_duoc' ? goods.pillCount(ctx, n) : (n.stash ?? n.gear)?.length ?? 0;
          if (count < least) { recipient = npcId; least = count; }
          if (!least) break;
        }
        if (!recipient) { skipped.add(id); i++; continue; }
        give(ctx, key, data, recipient, it, i, year);
        data.issuedByNpc[recipient] = (data.issuedByNpc[recipient] ?? 0) + 1;
        data.issued++;
        done.push(`${ctx.run.npc[recipient].ten} nhận ${it.ten}`);
      }
      if (done.length) log(ctx, `Bảo khố tự cấp phát: ${done.join('; ')}.`);
    }
    function supply(ctx, key, data, year, force) {
      const ids = members(tt, ctx, key);
      const workers = ids.filter(id => canWork(ctx.run.npc[id], force ? ctx.run.nam : year));
      if (force && !workers.length) fail('Không có đệ tử đủ điều kiện đi tìm vật phẩm.');
      const count = workers.length ? gather(ctx, data, workers, year, force) : 0;
      autoIssue(ctx, key, data, ids, year);
      return count;
    }
    mod.patch('core/admin/goods', 'produceGoods', original => (ctx, key, st, year) => {
      const result = original(ctx, key, st, year);
      if (st.kind === 'sect' && own(ctx, key, st)) supply(ctx, key, dataFor(ctx.run, key, true), Math.floor(year), false);
      return result;
    }, { expect: '7a10fbb0' });

    function quantity(n) {
      if (!Number.isSafeInteger(n) || n < 1 || n > VAULT_CAP) fail(`Số lượng phải từ 1 đến ${VAULT_CAP}.`);
      return n;
    }
    for (const name of ['sect_vault_take', 'sect_vault_delete']) {
      action(name, (ctx, { id, qty }, info, { vault }) => {
        quantity(qty);
        if (!ctx.content.items.has(id) || !vault) fail('Vật phẩm không còn trong kho.');
        let have = 0;
        for (const g of vault) if (g.id === id && ++have === qty) break;
        if (have < qty) fail('Không còn đủ số lượng đã chọn trong kho.');
        if (name === 'sect_vault_take') {
          if (!bag.roomLeft(ctx.run.nhanVat, ctx.content, id)) fail('Túi đầy.');
          bag.receiveToBag(ctx, id, qty, 'mod');
        }
        let removed = 0;
        for (let i = 0; i < vault.length; i++) {
          if (removed < qty && vault[i].id === id) removed++;
          else if (removed) vault[i - removed] = vault[i];
        }
        vault.length -= removed;
      });
    }
    function recipient(ctx, key, id) {
      const n = typeof id === 'string' && ctx.run.npc[id];
      if (!inSect(tt, ctx, key, n) || rankOf(n) >= 6) fail('Đệ tử không còn thuộc tông môn này.');
      return n;
    }
    action('sect_manual_issue', (ctx, { npcId, id }, { key }, data) => {
      const n = recipient(ctx, key, npcId);
      const index = data.vault?.findIndex(g => g.id === id) ?? -1;
      if (index < 0) fail('Vật phẩm không còn trong kho.');
      const it = ctx.content.items.get(id);
      if (!useful(ctx, n, it)) fail('Vật phẩm trùng, không phù hợp cảnh giới hoặc đệ tử không còn chỗ.');
      give(ctx, key, data, npcId, it, index, Math.floor(ctx.run.nam));
    });
    action('sect_auto_issue_two', (ctx, { npcId }, { key }, data) => {
      const n = recipient(ctx, key, npcId);
      const vault = data.vault ?? [];
      // Chỉ mô phỏng hành trang, không nhân bản cả NPC. Phải chọn đủ hai món trước khi ghi.
      const preview = { canhGioi: n.canhGioi, carry: n.carry, school: n.school, bag: { ...n.bag }, stash: n.stash?.slice(), gear: n.gear?.slice() };
      const selected = [];
      for (let i = 0; i < vault.length && selected.length < 2; i++) {
        const it = ctx.content.items.get(vault[i].id);
        if (!useful(ctx, preview, it)) continue;
        selected.push({ it, i });
        if (!isGear(it)) preview.bag[it.id] = 1;
        else if (preview.stash) preview.stash.push({ id: it.id, src: 'sect' });
        else (preview.gear ??= []).push(it.id);
      }
      if (selected.length !== 2) fail('Kho chưa có đủ hai món khác nhau mà đệ tử có thể nhận.');
      selected.forEach(({ it, i }, j) => give(ctx, key, data, npcId, it, i - j, Math.floor(ctx.run.nam)));
    });
    function orderFor(ctx, { mode, item, amount }) {
      if (mode === 'item') {
        const it = ctx.content.items.get(item);
        if (!eligible(it) || !kindOf(kinds, it)) fail('Không thể giao tìm vật phẩm này.');
        return { order: 'item', item, amount: quantity(amount) };
      }
      if (mode !== 'auto' && !kinds.some(k => k.key === mode)) fail('Loại yêu cầu không hợp lệ.');
      return { order: mode };
    }
    action('sect_supply_order', (ctx, args, info, data) => { data.supply = orderFor(ctx, args); });
    action('sect_supply_now', (ctx, args, { key }, data) => {
      const year = Math.floor(ctx.run.nam);
      if (Math.floor(data.lastSupply?.year) === year) fail('Năm nay đã điều động đệ tử.');
      if (args.mode !== undefined) data.supply = orderFor(ctx, args);
      const count = supply(ctx, key, data, year, true);
      data.lastSupply = { year, count };
    });
  },

  ready(tt, mod) {
    if (typeof document === 'undefined' || window.dongTuHost || !mod.ui?.kit) return;
    const kit = mod.ui.kit;
    const fmt = (n) => Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString('vi-VN') : '—';
    const pct = (n) => Number.isFinite(Number(n)) ? `${Number(n).toFixed(1)}%` : '—';

    const kinds = kindsFor(mod);
    const button = (text, onClick, disabled = false, kind = 'secondary') => kit.button({ text, onClick, disabled, kind, size: 'md' });
    const command = (name, ...args) => {
      try { tt.game[name](...args); }
      catch (e) { mod.ui.toast(e.message); }
    };
    const act = (name, args) => command('modAction', ID, name, args);
    function node(tag, parent, cls) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      parent.append(el);
      return el;
    }
    function input(parent, label, type, value, max) {
      const el = node('input', parent);
      el.type = type;
      el.value = value;
      el.placeholder = label;
      el.setAttribute('aria-label', label);
      if (max) { el.min = '1'; el.max = String(max); el.inputMode = 'numeric'; }
      return el;
    }
    function select(parent, label, options, value) {
      const el = node('select', parent);
      el.setAttribute('aria-label', label);
      for (const [id, name] of options) el.add(new Option(name, id));
      if (value != null) el.value = value;
      return el;
    }

    function addText(parent, text, cls = '') {
      const p = document.createElement('div');
      p.textContent = text == null ? '' : String(text);
      if (cls) p.className = cls;
      p.style.cssText = 'margin:3px 0;line-height:1.5;white-space:normal;overflow-wrap:anywhere;';
      parent.append(p);
      return p;
    }

    function addCard(parent, title, body) {
      const card = document.createElement('section');
      card.className = 'tm-card';
      const h = document.createElement('h3');
      h.className = 'tm-card-title';
      h.textContent = title;
      card.append(h);
      if (body) addText(card, body, 'hud-phu');
      parent.append(card);
      return card;
    }

    function render(el, ctx) {
      const view = ctx.run && tt.game.adminView('sect');
      if (!view) {
        addCard(el, 'Chưa có quyền quản lý tông môn', 'Bảng điều hành chỉ hoạt động khi nhân vật đang giữ quyền Tông Chủ hoặc Lão Tổ của một tông môn có hệ thống quản lý. Nếu bạn đang là đệ tử/trưởng lão, hãy tiếp tục con đường chức vị trong game gốc.');
        el.append(kit.button({ text: 'Mở bảng nhân vật', kind: 'phu', onClick: () => mod.ui.gamePanel('character', true) }));
        return;
      }

      const top = addCard(el, `${view.name} · ${view.tierName}`, `${view.seat}  |  Năm ${fmt(view.year)}  |  Hội đồng: ${view.trust.yes}/${view.trust.total} đồng thuận`);
      if (view.lock) addText(top, `Trạng thái: ${view.lock.text}`, 'hud-phu');
      if (view.alerts?.length) {
        const alert = addCard(el, 'Cảnh báo tông môn', 'Có vấn đề cần người đứng đầu xem xét.');
        for (const a of view.alerts) {
          const label = ({ crisis: 'Khủng hoảng', plot: 'Âm mưu / hợp mưu', regent: 'Nhiếp chính', streak: 'Vắng mặt kéo dài' })[a.kind] || a.kind;
          addText(alert, `• ${label}${a.stats?.length ? `: ${a.stats.join(', ')}` : ''}${a.leader ? ` — ${a.leader}` : ''}`);
        }
      }

      const stats = addCard(el, 'Thực lực và tình trạng tông môn', 'Các chỉ số được lấy trực tiếp từ màn quản lý gốc.');
      for (const s of view.stats || []) {
        const trend = s.trend > 0 ? ` (+${s.trend.toFixed(1)})` : s.trend < 0 ? ` (${s.trend.toFixed(1)})` : '';
        addText(stats, `${s.label}: ${fmt(s.value)}${s.stat === 'wealth' ? '' : '/100'}${trend}`);
      }
      addText(stats, `Ngân khố: ${fmt(view.treasury.stones)} linh thạch · Thu/chi ròng mỗi năm: ${fmt(view.treasury.net)}`);
      const money = node('div', stats, 'tm-row');
      const amount = input(money, 'Số linh thạch', 'number', '100', 1e12);
      function transfer(name) {
        if (!amount.value || !amount.checkValidity()) return mod.ui.toast('Số linh thạch không hợp lệ.');
        command(name, amount.valueAsNumber, false);
      }
      money.append(button('Nộp vào kho', () => transfer('adminDeposit'), !!view.treasury.depositBlock),
        button('Rút khỏi kho', () => transfer('adminWithdraw'), !!view.lock));
      if (view.treasury.depositBlock) addText(stats, view.treasury.depositBlock, 'hud-phu');
      if (mod.options?.quyen_tong_chu !== false) {
        const stored = view.goods?.stored;
        if (stored?.length) {
          const box = addCard(el, 'Kho sản phẩm', `${stored.length}/${view.goods.cap} món · Lấy miễn phí, không giới hạn lượt.`);
          const picker = select(box, 'Món dự trữ', stored.map(g => [g.index, `${g.name} · ${g.pham}`]));
          box.append(button('Lấy về túi', () => {
            const item = stored[picker.selectedIndex];
            if (item.block) return mod.ui.toast(item.block);
            command('adminTakeGoods', item.index, false);
          }));
        }
        const storage = Object.entries(ctx.run.tongMon?.storage ?? {});
        if (storage.length) {
          const box = addCard(el, 'Tĩnh thất', 'Có thể lấy đồ khi đang ở xa sơn môn.');
          const picker = select(box, 'Vật phẩm cất trong tĩnh thất', storage.map(([id, count]) => [id, `${ctx.content.items.get(id)?.ten ?? id} ×${count}`]));
          const row = node('div', box, 'tm-row');
          const qty = input(row, 'Số lượng trong tĩnh thất', 'number', '1', storage[0][1]);
          picker.onchange = () => { qty.max = String(storage[picker.selectedIndex][1]); qty.value = '1'; };
          row.append(button('Lấy từ tĩnh thất', () => {
            if (!qty.value || !qty.checkValidity()) return mod.ui.toast('Số lượng không hợp lệ.');
            command('takeFromSect', picker.value, qty.valueAsNumber);
          }));
        }
      }

      const council = addCard(el, 'Hội đồng trưởng lão', `Kỳ nghị sự: ${fmt(view.council.year)} · Kỳ tiếp theo: năm ${fmt(view.council.next)} · Việc đang chờ: ${fmt(view.council.open)}`);
      for (const m of (view.council.matters || []).slice(0, 8)) {
        const line = document.createElement('div');
        line.style.cssText = 'padding:6px 0;border-top:1px solid var(--ui-line,var(--vien-hud));';
        addText(line, m.name || m.title || m.id || 'Việc nghị sự');
        if (m.block) addText(line, `Chưa thể xử lý: ${m.block}`, 'hud-phu');
        else for (const c of m.choices) {
          addText(line, `${c.text} · Thuận ${c.votes.for.length} · Chống ${c.votes.against.length}`, 'hud-phu');
        }
        council.append(line);
      }

      const familyLaw = addCard(el, 'Chấp pháp & thân thuộc', 'Người thân của Tông Chủ/Lão Tổ được xét theo ba mức: lỗi nhẹ nhắc nhở; lỗi thường được kháng nghị sau phán quyết; lỗi nghiêm trọng chờ người đứng đầu quyết định trước khi thi hành.');
      const familyData = dataFor(ctx.run, view.key) ?? {};
      const reminders = familyData.reminders || [];
      if (reminders.length) {
        addText(familyLaw, 'Nhắc nhở gần đây:');
        for (const r of reminders.slice(-5).reverse()) addText(familyLaw, `• ${r.name}: ${r.offense} (năm ${r.year}) — ${r.text}`, 'hud-phu');
      }
      const cases = (familyData.cases ?? []).filter(c => {
        const n = ctx.run.npc[c.npcId];
        return c.status === 'pending' && c.sect === ctx.run.tongMon?.slot && (!c.adminKey || c.adminKey === view.key) &&
          inSect(tt, ctx, view.key, n) && rankOf(n) < 6;
      });
      if (!cases.length) addText(familyLaw, 'Không có vụ việc thân thuộc đang chờ giải quyết.', 'hud-phu');
      for (const c of cases) {
        const row = document.createElement('div');
        row.style.cssText = 'border-top:1px solid var(--ui-line,var(--vien-hud));padding:8px 0;';
        addText(row, `${c.name} · ${c.severity === 'major' ? 'Lỗi nghiêm trọng — cần quyết định trước khi thi hành' : 'Đã xét xử — có quyền kháng nghị'}`);
        addText(row, `Vi phạm: ${c.offense} · Năm ${c.year} · ${c.sentence || ''}`, 'hud-phu');
        const actions = node('div', row, 'tm-row');
        const decide = async decision => {
          if (decision === 'uphold' && c.sentence === 'Trục xuất khỏi tông' && !await mod.ui.confirm({
            title: 'Trục xuất khỏi tông', text: `Xác nhận trục xuất ${c.name}?`, ok: 'Trục xuất',
          })) return;
          act('resolve_family_case', { id: c.id, decision });
        };
        actions.append(kit.button({ text: 'Giữ nguyên án', kind: 'phu', onClick: () => decide('uphold') }));
        actions.append(kit.button({ text: 'Giảm nhẹ', kind: 'phu', onClick: () => decide('reduce') }));
        actions.append(kit.button({ text: 'Miễn phạt', kind: 'phu', onClick: () => decide('pardon') }));
        if (c.severity === 'normal') actions.append(kit.button({ text: 'Xét xử lại', kind: 'phu', onClick: () => decide('retrial') }));
        familyLaw.append(row);
      }

      const offices = addCard(el, 'Nhân sự và chức vụ', 'Có thể bổ nhiệm hoặc bãi chức bằng danh sách ứng viên hợp lệ của game.');
      for (const office of (view.offices || [])) {
        const row = document.createElement('div');
        row.style.cssText = 'padding:8px 0;border-top:1px solid var(--ui-line,var(--vien-hud));';
        addText(row, `${office.name}${office.holder ? ` — hiện tại: ${office.holder.name}` : ' — đang khuyết'}`);
        const options = [{ value: '', label: '— Bãi chức / chưa bổ nhiệm —' }, ...(office.options || []).map(o => ({ value: o.id, label: `${o.name}${o.holds ? ` (đang giữ ${o.holds})` : ''} · hệ số ${Number(o.coef).toFixed(1)}` }))];
        let selectedId = office.holder?.id || '';
        const select = kit.select({ options, value: selectedId, placeholder: 'Chọn người', onChange: (v) => { selectedId = v; } });
        const assign = kit.button({ text: 'Xác nhận chức vụ', kind: 'phu', onClick: () => {
          command('adminAssignOffice', office.id, selectedId || undefined, false);
        }});
        row.append(select, assign);
        offices.append(row);
      }

      const policies = addCard(el, 'Chính sách tông môn', 'Điều chỉnh các chính sách có sẵn. Một số chính sách chỉ được đổi một lần trong mỗi kỳ nghị sự.');
      for (const p of (view.policies || [])) {
        const row = document.createElement('div');
        row.style.cssText = 'padding:8px 0;border-top:1px solid var(--ui-line,var(--vien-hud));';
        addText(row, `${p.name} · hiện tại: ${p.levels?.[p.level]?.name ?? p.level}`);
        const opts = (p.levels || []).map((v, i) => ({ value: String(i), label: v.name || `Mức ${i + 1}` }));
        let selectedLevel = String(p.level);
        const select = kit.select({ options: opts, value: selectedLevel, onChange: (v) => { selectedLevel = v; } });
        const btn = kit.button({ text: 'Đổi chính sách', kind: 'phu', disabled: !!p.block, tip: p.block || '', onClick: () => {
          command('adminSetPolicy', p.id, Number(selectedLevel), false);
        }});
        row.append(select, btn);
        if (p.block) addText(row, p.block, 'hud-phu');
        policies.append(row);
      }

      const works = addCard(el, 'Công trình tông môn', 'Nâng cấp theo danh sách công trình mà game gốc cho phép.');
      for (const w of (view.works || [])) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--ui-line,var(--vien-hud));';
        const label = document.createElement('div');
        label.style.flex = '1 1 12rem';
        label.textContent = `${w.name}: cấp ${w.level}/${w.max}${w.building ? ` · đang xây đến cấp ${w.building.level}, còn ${w.building.yearsLeft} năm` : ''}`;
        row.append(label);
        row.append(kit.button({ text: 'Nâng cấp', kind: 'nho', disabled: !!w.block || !!w.building, tip: w.block || '', onClick: () => {
          command('adminBuild', w.id, false);
        }}));
        works.append(row);
      }

      if (view.sectHeir) {
        const heir = addCard(el, 'Kế vị tông chủ', `Người kế hiện tại: ${ctx.run.npc[view.sectHeir.heir]?.ten ?? 'Chưa chỉ định'}`);
        const options = [{ value: '', label: '— Chưa chỉ định —' }, ...(view.sectHeir.options || []).map(p => ({ value: p.id, label: `${p.name} · ${p.realm}` }))];
        let selectedHeir = view.sectHeir.options?.some(p => p.id === view.sectHeir.heir) ? view.sectHeir.heir : '';
        const select = kit.select({ options, value: selectedHeir, onChange: (v) => { selectedHeir = v; } });
        heir.append(select, kit.button({ text: 'Chỉ định người kế', kind: 'phu', onClick: () => {
          command('adminSetHeir', selectedHeir || undefined, false);
        }}));
      }

      if (view.ancestor) {
        const anc = addCard(el, 'Quyền Lão Tổ', `Tình trạng: ${view.ancestor.present ? 'Có mặt tại sơn môn' : 'Đang vắng mặt'} · Tông chủ hiện tại: ${view.ancestor.head?.name || '—'} · Lượt lấy Tàng Kinh Các miễn phí: ${view.ancestor.picksLeft ?? 0}`);
        if (view.ancestor.lectureBlock) addText(anc, `Chưa thể giảng đạo: ${view.ancestor.lectureBlock}`, 'hud-phu');
        else anc.append(kit.button({ text: 'Giảng đạo', kind: 'phu', onClick: async () => {
          const ok = await mod.ui.confirm({ title: 'Lão Tổ giảng đạo', text: 'Giảng đạo sẽ tiêu tốn thời gian và có thể làm thời gian tu luyện bị giảm. Tiếp tục?', ok: 'Giảng đạo' });
          if (!ok) return;
          command('adminLecture');
        }}));
        if (view.ancestor.deposeChoices?.length) {
          const opts = [{ value: '', label: '— Chọn người thay thế —' }, ...view.ancestor.deposeChoices.map(p => ({ value: p.id, label: `${p.name} · ${p.realm}` }))];
          let selectedDepose = '';
          const select = kit.select({ options: opts, onChange: (v) => { selectedDepose = v; } });
          anc.append(select, kit.button({ text: 'Phế truất tông chủ', kind: 'phu', disabled: !!view.ancestor.deposeBlock, tip: view.ancestor.deposeBlock || '', onClick: async () => {
            if (!selectedDepose) return mod.ui.toast('Hãy chọn người thay thế.');
            const ok = await mod.ui.confirm({ title: 'Phế truất tông chủ', text: 'Đây là quyết định lớn, có thể làm giảm uy danh và gây bất mãn trong hội đồng. Xác nhận?', ok: 'Phế truất' });
            if (!ok) return;
            command('adminDepose', selectedDepose, false);
          }}));
        }
      }

      if (view.self) {
        const self = addCard(el, 'Tông môn tự lập', `Quy mô đệ tử: ${pct(view.self.growth * 100)} · Ghế đệ tử: ${view.self.seats.filled}/${view.self.seats.want} · Trưởng lão khuyết: ${view.self.vacantElders}`);
        addText(self, `Chiêu hiền: ${view.self.recruitCandidates?.length || 0} ứng viên · Chi phí: ${fmt(view.self.recruitCost)} linh thạch`);
        if (view.self.recruitCandidates?.length) {
          const opts = view.self.recruitCandidates.map(c => ({ value: String(c.index), label: `${c.name} · ${c.realm}${c.trait ? ` · ${c.trait}` : ''}` }));
          let selectedCandidate = String(view.self.recruitCandidates[0].index);
          const select = kit.select({ options: opts, value: selectedCandidate, onChange: (v) => { selectedCandidate = v; } });
          self.append(select, kit.button({ text: 'Chiêu hiền', kind: 'phu', disabled: !!view.self.recruitBlock, tip: view.self.recruitBlock || '', onClick: () => {
            command('adminRecruit', Number(selectedCandidate));
          }}));
        }
      }

      addText(el, 'Bảng này là giao diện bổ sung; các quyết định vẫn được kiểm tra bởi điều kiện, chi phí và quy tắc của game gốc.', 'hud-phu');
    }

    function renderVault(el, ctx, info, ui) {
      const { run, content } = ctx;
      const data = dataFor(run, info.key) ?? {};
      const grouped = new Map();
      for (const { id } of data.vault ?? []) grouped.set(id, (grouped.get(id) ?? 0) + 1);
      const stacks = [];
      for (const [id, count] of grouped) {
        const it = content.items.get(id);
        if (it) stacks.push({ it, count });
      }
      stacks.sort((a, b) => a.it.ten.localeCompare(b.it.ten, 'vi'));
      const ids = members(tt, ctx, info.key);
      const workers = ids.filter(id => canWork(run.npc[id], run.nam)).length;
      const order = data.supply ?? { order: 'auto' };
      const active = order.order === 'item' ? `${content.items.get(order.item)?.ten ?? order.item} · ${grouped.get(order.item) ?? 0}/${order.amount}`
        : kinds.find(k => k.key === order.order)?.name ?? 'Tự cân bằng tài nguyên';
      const top = addCard(el, `Bảo khố · ${data.vault?.length ?? 0}/${VAULT_CAP} món`, `${stacks.length} loại · ${workers} đệ tử có thể đi tìm.`);
      addText(top, `Nhiệm vụ: ${active}`);
      if (data.lastSupply) addText(top, `Điều động năm ${data.lastSupply.year}: nhập ${data.lastSupply.count} món.`, 'hud-phu');
      const nav = node('div', el, 'tm-row');
      const body = node('div', el);
      function tab(id, title, draw) {
        nav.append(button(title, () => { ui.tab = id; renderTab(); }, false, id === ui.tab ? 'primary' : 'secondary'));
        if (ui.tab === id) draw();
      }
      function renderTab() {
        nav.replaceChildren();
        body.replaceChildren();
        tab('stock', 'Vật phẩm', inventory);
        tab('task', 'Nhiệm vụ', task);
        tab('give', 'Phân phát', distribute);
      }
      function inventory() {
        if (!stacks.length) return addText(body, 'Kho chưa có vật phẩm. Giao nhiệm vụ cho đệ tử để bổ sung tài nguyên.');
        const filters = node('details', body);
        node('summary', filters).textContent = 'Lọc theo tên, loại và phẩm cấp';
        filters.open = !!(ui.query || ui.type || ui.grade);
        const panel = node('div', filters, 'tm-row');
        const search = input(panel, 'Tìm tên vật phẩm…', 'search', ui.query ?? '');
        const types = KINDS.flatMap(k => k.key === 'phu_tran' ? [['phu_luc', 'Bùa chú'], ['tran_ban', 'Trận bàn']] : [[k.types[0], k.name]]);
        const type = select(panel, 'Loại vật phẩm', [['', 'Tất cả loại'], ...types, ['other', 'Khác']], ui.type);
        const grade = select(panel, 'Phẩm cấp', [['', 'Mọi phẩm cấp'], ...Array.from({ length: 8 }, (_, i) => [i + 1, `Phẩm ${i + 1}`])], ui.grade);
        const update = () => {
          ui.query = search.value; ui.type = type.value; ui.grade = grade.value;
          ui.page = 0;
          draw();
        };
        search.oninput = type.onchange = grade.onchange = update;
        panel.append(button('Xóa lọc', () => { search.value = type.value = grade.value = ''; update(); }));
        const toolbar = node('div', body, 'tm-row');
        const selected = node('div', body);
        const grid = node('div', body, 'tm-grid');
        function draw() {
          const q = (ui.query ?? '').trim().toLocaleLowerCase('vi');
          const matches = stacks.filter(({ it }) => (!q || it.ten.toLocaleLowerCase('vi').includes(q) || it.id.includes(q)) &&
            (!ui.grade || String(it.pham_cap ?? 1) === ui.grade) &&
            (!ui.type || (ui.type === 'other' ? !kindOf(KINDS, it) : it.loai === ui.type)));
          const pages = Math.max(1, Math.ceil(matches.length / 12));
          ui.page = Math.min(ui.page, pages - 1);
          toolbar.replaceChildren(button(ui.compact ? 'Chi tiết' : 'Thu gọn', () => { ui.compact = !ui.compact; draw(); }));
          if (pages > 1) toolbar.append(button('Trước', () => { ui.page--; draw(); }, ui.page === 0),
            `${ui.page + 1}/${pages}`, button('Sau', () => { ui.page++; draw(); }, ui.page === pages - 1));
          grid.replaceChildren();
          selected.replaceChildren();
          if (!matches.length) return addText(grid, 'Không có vật phẩm phù hợp.');
          for (const { it, count } of matches.slice(ui.page * 12, ui.page * 12 + 12)) {
            const tile = node('button', grid, 'tm-tile');
            tile.type = 'button';
            tile.setAttribute('aria-pressed', String(ui.id === it.id));
            tile.append(kit.itemIcon({ id: it.id, size: 40 }));
            addText(tile, it.ten);
            if (!ui.compact) addText(tile, `Phẩm ${it.pham_cap ?? 1} · ×${count}`, 'hud-phu');
            tile.onclick = () => { ui.id = it.id; draw(); selected.scrollIntoView({ block: 'nearest' }); };
            if (ui.id !== it.id) continue;
            const box = addCard(selected, `${it.ten} ×${count}`);
            if (!ui.compact) box.append(kit.itemCard({ id: it.id, count }));
            const row = node('div', box, 'tm-row');
            const qty = input(row, 'Số lượng rút hoặc xóa', 'number', '1', count);
            async function change(remove) {
              if (!qty.value || !qty.checkValidity()) return mod.ui.toast(`Số lượng phải từ 1 đến ${count}.`);
              const args = { id: it.id, qty: qty.valueAsNumber };
              if (remove && !await mod.ui.confirm({ title: 'Xóa khỏi kho', text: `Xóa ${args.qty} × ${it.ten}? Không thể hoàn tác.`, ok: 'Xóa' })) return;
              act(remove ? 'sect_vault_delete' : 'sect_vault_take', args);
            }
            row.append(button('Rút về túi', () => change(false), false, 'primary'), button('Xóa', () => change(true), false, 'danger'),
              button('Phân phát', () => { ui.tab = 'give'; renderTab(); }));
          }
        }
        draw();
      }
      function task() {
        const box = addCard(body, 'Giao nhiệm vụ tìm đồ', 'Đệ tử tự tìm hằng năm. Có thể điều động thêm một lần mỗi năm.');
        const mode = select(box, 'Loại nhiệm vụ', [['auto', 'Tự cân bằng tài nguyên'], ...kinds.map(k => [k.key, k.name]), ['item', 'Tìm một món cụ thể']], ui.mode ?? order.order);
        const specific = node('div', box);
        function editOrder() {
          ui.mode = mode.value;
          specific.replaceChildren();
          if (mode.value !== 'item') return;
          ui.wanted ??= order.item;
          ui.target ??= order.amount ?? 3;
          const options = [];
          for (const it of content.items.values()) if (eligible(it) && kindOf(kinds, it)) {
            options.push({ value: it.id, label: `${it.ten} · phẩm ${it.pham_cap ?? 1}` });
          }
          options.sort((a, b) => a.label.localeCompare(b.label, 'vi'));
          const preview = document.createElement('div');
          function choose(id) {
            ui.wanted = id;
            preview.replaceChildren();
            if (id && content.items.has(id)) preview.append(kit.itemCard({ id }));
          }
          specific.append(kit.combobox({ options, placeholder: 'Tìm tên vật phẩm…', value: ui.wanted, onChange: choose }), preview);
          choose(ui.wanted);
          addText(specific, `Số lượng muốn có trong kho (1–${VAULT_CAP})`);
          const amount = input(specific, 'Mục tiêu', 'number', ui.target, VAULT_CAP);
          amount.oninput = () => { ui.target = amount.valueAsNumber; };
        }
        mode.onchange = editOrder;
        editOrder();
        function send(now) {
          const args = { mode: mode.value };
          if (args.mode === 'item') {
            if (!ui.wanted) return mod.ui.toast('Hãy chọn một vật phẩm.');
            if (!Number.isSafeInteger(ui.target) || ui.target < 1 || ui.target > VAULT_CAP) return mod.ui.toast('Mục tiêu không hợp lệ.');
            args.item = ui.wanted; args.amount = ui.target;
          }
          act(now ? 'sect_supply_now' : 'sect_supply_order', args);
        }
        const used = Math.floor(data.lastSupply?.year) === Math.floor(run.nam);
        node('div', box, 'tm-row').append(button('Giao nhiệm vụ', () => send(false), false, 'primary'),
          button(used ? 'Đã điều động năm nay' : 'Giao và điều động ngay', () => send(true), used || !workers),
          button('Hủy yêu cầu riêng', () => { ui.mode = 'auto'; act('sect_supply_order', { mode: 'auto' }); }));
      }
      function distribute() {
        const box = addCard(body, 'Phân phát cho đệ tử', 'Chọn một món hoặc để tông tự chọn hai món khác nhau phù hợp với người nhận.');
        if (!ids.length || !stacks.length) addText(box, !ids.length ? 'Chưa có đệ tử trong tông.' : 'Kho chưa có vật phẩm.');
        else {
          const people = ids.map(id => {
            const n = run.npc[id];
            return [id, `${n.ten ?? id} · ${RANK_NAME[n.factionRank] ?? 'Đệ tử'}`];
          }).sort((a, b) => a[1].localeCompare(b[1], 'vi'));
          const who = select(box, 'Đệ tử nhận đồ', [['', 'Chọn đệ tử…'], ...people], ui.npcId);
          const item = select(box, 'Vật phẩm phân phát', [['', 'Chọn vật phẩm…'], ...stacks.map(({ it, count }) => [it.id, `${it.ten} ×${count}`])], ui.id);
          who.onchange = () => { ui.npcId = who.value; };
          item.onchange = () => { ui.id = item.value; };
          function issue(two) {
            if (!who.value || (!two && !item.value)) return mod.ui.toast('Chọn người nhận và vật phẩm trước.');
            if (two) act('sect_auto_issue_two', { npcId: who.value });
            else act('sect_manual_issue', { npcId: who.value, id: item.value });
          }
          node('div', box, 'tm-row').append(button('Phát món đã chọn', () => issue(false), false, 'primary'),
            button('Tự chọn 2 món', () => issue(true)));
        }
        const reports = data.managerReports?.__player__;
        if (reports?.length) {
          const log = addCard(body, 'Báo cáo trực tiếp');
          for (const entry of reports.slice(-10).reverse()) addText(log, `Năm ${entry.year} · ${entry.recipientName} nhận ${entry.itemName}.`);
        }
      }
      renderTab();
    }

    // Cùng giao diện ở dock và bảng nhân vật để dùng được cả khi HUD điện thoại gập dock.
    function mount(el, vault) {
      const root = node('div', el, 'dt-tong-mon');
      node('style', root).textContent = `
        .dt-tong-mon{min-width:0;max-width:100%;overflow-wrap:anywhere;line-height:1.45;color:var(--ui-ink,var(--muc))}
        .dt-tong-mon *{box-sizing:border-box;max-width:100%;min-width:0}
        .dt-tong-mon .tm-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0}
        .dt-tong-mon .tm-card{margin:12px 0;padding:14px;border:1px solid var(--ui-line,var(--vien-hud));border-radius:12px;background:var(--ui-panel,var(--nen-hud))}
        .dt-tong-mon .tm-card-title{margin:0 0 10px;padding:0 0 8px;border-bottom:1px solid var(--ui-line-inner,var(--vien-trong));font:inherit;font-size:16px;font-weight:700;line-height:1.4;color:var(--ui-ink,var(--muc))}
        .dt-tong-mon :is(input,select,.tm-tile){color:var(--ui-ink,var(--muc));background:var(--ui-surface,var(--nen-hud));border:1px solid var(--ui-line-strong,var(--vien-hud));border-radius:8px;padding:7px}
        .dt-tong-mon :is(option,optgroup){color:var(--ui-ink,var(--muc));background:var(--ui-surface,var(--nen-hud))}
        .dt-tong-mon input::placeholder{color:var(--ui-muted,var(--muc-nhat));opacity:1}
        .dt-tong-mon :is(input,select){font:inherit;width:100%;min-height:40px;margin:3px 0;flex:1 1 9rem}
        .dt-tong-mon input[type=number]{flex-basis:5rem}
        .dt-tong-mon :is(button,summary){min-height:40px;cursor:pointer;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation}
        .dt-tong-mon :is(button,input,select,summary):focus-visible{outline:2px solid var(--ui-accent,var(--chu-do));outline-offset:2px}
        .dt-tong-mon :is(button,input,select):disabled{color:var(--ui-muted,var(--muc-nhat));opacity:1;cursor:not-allowed}
        .dt-tong-mon .hud-phu{color:var(--ui-ink-soft,var(--muc-nhat))}
        .dt-tong-mon summary{padding:10px 0}
        .dt-tong-mon .tm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,102px),1fr));gap:6px}
        .dt-tong-mon .tm-tile{font:inherit;text-align:center}
        .dt-tong-mon .tm-tile[aria-pressed=true]{background:var(--ui-surface,var(--nen-hud));border-color:var(--ui-accent,var(--chu-do));box-shadow:inset 0 0 0 1px var(--ui-accent,var(--chu-do))}
        .dt-tong-mon .tm-tile:hover{border-color:var(--ui-accent,var(--chu-do))}
        @media(pointer:coarse),(max-width:650px){.dt-tong-mon :is(button,summary,select,input){min-height:44px}.dt-tong-mon :is(select,input){font-size:16px}}
      `;
      const nav = node('div', root, 'tm-row');
      const body = node('div', root);
      let ui, lastKey, lastSeed;
      function draw() {
        const run = tt.state().run;
        const ctx = { run, world: tt.game.env.world, content: tt.content };
        const info = run && admin(tt, ctx);
        const key = info?.key;
        if (!ui || key !== lastKey || run?.seed !== lastSeed) {
          ui = { tab: 'stock', page: 0, compact: window.matchMedia('(max-width: 650px)').matches };
          lastKey = key;
          lastSeed = run?.seed;
        }
        nav.replaceChildren();
        body.replaceChildren();
        if (!info) return render(body, ctx);
        nav.append(button('Kho Tông', () => { vault = true; draw(); }, false, vault ? 'primary' : 'secondary'),
          button('Điều hành', () => { vault = false; draw(); }, false, vault ? 'secondary' : 'primary'));
        if (vault) renderVault(body, ctx, info, ui);
        else render(body, ctx);
      }
      draw();
      return tt.subscribe((s, prev) => { if (s.run !== prev.run) draw(); });
    }
    mod.ui.addPanel({ id: 'dieu_hanh', title: 'Điều hành tông môn', icon: 'landmark', mount: el => mount(el, false) });
    mod.ui.addDock({ id: 'kho_tong', title: 'Kho Tông', mount: el => mount(el, true) });
    mod.ui.addSlot('characterTab', {
      id: 'tong_mon_quan_ly', title: 'Tông vụ',
      mount(el) {
        const brief = tt.state().run && tt.game.adminBrief('sect');
        if (!brief) return void addText(el, 'Bạn chưa giữ quyền Tông Chủ hoặc Lão Tổ.');
        addText(el, `${brief.name} · ${brief.seat} · ${brief.open} việc nghị sự đang chờ`);
        el.append(button('Điều hành & Kho Tông', () => mod.ui.openPanel('dieu_hanh'), false, 'primary'));
      },
    });
  },
});
