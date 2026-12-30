// Linh Điền Quản Gia: thuê linh nông chăm linh điền của động phủ.
//
// Luật (người dùng chốt 2026-11-11, xem ../KE-HOACH.md):
// - Mỗi động phủ 1 linh nông, cảnh giới Luyện khí (1) → Hóa thần (5), cố định từ lúc thuê.
// - Phẩm trồng được: Phàm + Hoàng ai cũng trồng; LK tới Huyền, TC Địa, KĐ Thiên, NA Tiên, HT Thần (phẩm ≤ cảnh giới + 2).
// - % rút ngắn thời gian chín roll lúc tạo ứng viên: LK 0–20, TC 5–30, KĐ 10–35, NA 15–40, HT 20–50.
//   Cộng với Dục linh trận + dị bảo `linh_dien_toc`, trần 80%. Năm chín = năm chín linh điền gốc × (1 − tổng).
// - Thuê: trả trước tiền lương 2 / 5 / 10 / 20 / 50 năm bằng linh thạch trong túi. Lương 5 / 20 / 40 / 70 / 100 / năm,
//   trả mỗi lần sang năm mới (năm nguyên) từ quỹ trận nhãn. Quỹ không đủ ⇒ ngừng việc, chờ gia hạn 5 / 10 / 30 / 50 / 100 năm;
//   quá hạn thì rời đi.
// - Tự thu cây chín vào kho động phủ (kho đầy ⇒ báo, ngừng thu), tự trồng lại luân phiên theo danh sách, giống lấy từ kho.
// - Thuê / roll / sửa danh sách / gia hạn / đuổi: phải đứng tại động phủ. Danh sách ứng viên đầu miễn phí, roll lại tốn phí.
//
// Luật game đọc từ bundle index-Fsob9R7p.js (2026-11-11): Dục linh giảm `FORMATION_GROWTH_CUT (0,3) × bậc`, bậc theo
// phẩm trận − phẩm cây: ≤ −3 → 0, −2 → 0,25, −1 → 0,5, 0 → 1, ≥ +1 → 1,5 (lấy trận mạnh nhất); dị bảo `linh_dien_toc`
// lấy món tốt nhất trong túi. Thu một luống được `SO_THU` cây.

const ID = 'linh_dien_quan_gia';
const CANH_GIOI = ['Phàm nhân', 'Luyện khí', 'Trúc cơ', 'Kết đan', 'Nguyên anh', 'Hóa thần'];
const PHAM = ['', 'Phàm', 'Hoàng', 'Huyền', 'Địa', 'Thiên', 'Tiên', 'Thần', 'Nghịch Thiên'];
const PCT = { 1: [0, 20], 2: [5, 30], 3: [10, 35], 4: [15, 40], 5: [20, 50] };
const LUONG = { 1: 5, 2: 20, 3: 40, 4: 70, 5: 100 };
const NAM_TRA_TRUOC = { 1: 2, 2: 5, 3: 10, 4: 20, 5: 50 };
const NAM_CHO_GIA_HAN = { 1: 5, 2: 10, 3: 30, 4: 50, 5: 100 };
/** Làm đủ chừng này năm thì linh nông chăm lại cây cũ (cây không do linh nông gieo): phần còn lại × (1 − giảm), một lần. */
const NAM_TINH_LAI = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 };
const GIAM_TOI_DA = 0.8;
const SO_UNG_VIEN = 5;
const DUC_LINH_BAC = [0, 0.25, 0.5, 1, 1.5]; // bundle: c_[phẩm trận − phẩm cây + 3]
const VONG_TOI_DA = 100000; // chặn vòng lặp khi thời gian trôi rất dài
const EPS = 1e-9;

const HO = ['Lý', 'Trương', 'Vương', 'Triệu', 'Lưu', 'Trần', 'Dương', 'Hoàng', 'Chu', 'Ngô', 'Tôn', 'Mạc', 'Lâm', 'Tần', 'Hàn', 'Tô'];
const TEN = ['Thanh Hòa', 'Mộc Sinh', 'Điền Phúc', 'Xuân Lâm', 'Bá Thảo', 'Lão Canh', 'Vân Cốc', 'Thu Thực', 'Đức Nông', 'Tiểu Mạ',
  'Hạ Vũ', 'Linh Tú', 'Tam Thủy', 'Ngọc Lộc', 'Quế Hương', 'Phong Niên'];

const phamToiDa = (cg) => cg + 2;
const lamTron = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
const pct = (x) => `${lamTron(x * 100, 1)}%`;

// ---------------------------------------------------------------- logic (G = bộ chuyển hàm game, để test ngoài game được)

/** Dữ liệu mod trong kiếp (bản sao để sửa). */
const docData = (h) => {
  const d = structuredCloneSafe(h.data() ?? {});
  d.nong ??= {};
  d.ungVien ??= {};
  return d;
};
function structuredCloneSafe(v) {
  return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
}

/** Phần trăm Dục linh trận cho cây phẩm `pham` ở động phủ `slot`. */
function ducLinhPct(G, ctx, slot, pham) {
  let bac = 0;
  for (const f of G.formationsAt(ctx, slot)) {
    if (f?.kind !== 'duc_linh') continue;
    const it = G.item(ctx, f.id);
    if (!it) continue;
    bac = Math.max(bac, DUC_LINH_BAC[Math.max(0, Math.min(DUC_LINH_BAC.length - 1, G.phamSo(it) - pham + 3))]);
  }
  return G.growthCut() * bac;
}

/** Các phần giảm thời gian chín khi linh nông `f` gieo cây `id` ở `slot`. */
function giamCua(G, ctx, slot, f, id) {
  const it = G.item(ctx, id);
  const nong = f.pct / 100;
  const duc = it ? ducLinhPct(G, ctx, slot, G.phamSo(it)) : 0;
  const bao = G.diBao(ctx);
  const tong = Math.min(GIAM_TOI_DA, nong + duc + bao);
  return { nong, duc, bao, tong, chamTran: nong + duc + bao > GIAM_TOI_DA };
}

/** Linh nông `f` trồng được cây `id` không (linh dược, phẩm trong tầm). */
function trongDuoc(G, ctx, f, id) {
  const it = G.item(ctx, id);
  return !!it && it.loai === 'linh_duoc' && G.phamSo(it) <= phamToiDa(f.cg);
}

/** Gieo các luống trống ở thời điểm `t`, luân phiên danh sách, giống lấy từ kho. Trả số cây đã gieo. */
function gieoTrong(G, ctx, slot, f, dp, t) {
  const ds = (f.ds ?? []).filter((id) => trongDuoc(G, ctx, f, id));
  if (!ds.length) return 0;
  let n = 0;
  while (dp.linhDien.length < G.fieldBeds(dp)) {
    let chon = -1;
    for (let k = 0; k < ds.length; k++) {
      const i = ((f.xoay ?? 0) + k) % ds.length;
      if ((dp.kho[ds[i]] ?? 0) > 0) { chon = i; break; }
    }
    if (chon < 0) break; // hết giống
    const id = ds[chon];
    f.xoay = (chon + 1) % ds.length;
    dp.kho[id] -= 1;
    if (!dp.kho[id]) delete dp.kho[id];
    const g = giamCua(G, ctx, slot, f, id);
    dp.linhDien.push({ item: id, chinNam: t + G.namChinGoc(G.item(ctx, id)) * (1 - g.tong), lnqg: 1 });
    n++;
  }
  if (n) f.hetGiong = false;
  else if (dp.linhDien.length < G.fieldBeds(dp) && !f.hetGiong) {
    f.hetGiong = true;
    G.log(ctx, `Linh nông ${f.ten} ở ${G.tenNoi(ctx, slot)}: kho hết giống trong danh sách, luống còn trống.`, slot);
  }
  return n;
}

/** Thu luống `i` vào kho. Kho đầy thì báo (một lần) và trả false. */
function thuLuong(G, ctx, slot, f, dp, i) {
  const l = dp.linhDien[i];
  if (!G.khoConCho(dp, l.item)) {
    if (!f.khoDay) {
      f.khoDay = true;
      G.log(ctx, `Linh nông ${f.ten} ở ${G.tenNoi(ctx, slot)}: kho động phủ đã đầy, ngừng thu hoạch. Dọn kho rồi linh nông sẽ thu tiếp.`, slot);
    }
    return false;
  }
  dp.linhDien.splice(i, 1);
  dp.kho[l.item] = (dp.kho[l.item] ?? 0) + G.soThu();
  f.daThu = (f.daThu ?? 0) + G.soThu();
  f.khoDay = false;
  return true;
}

/** Năm linh nông chăm lại cây cũ (undefined nếu đã làm). */
const namTinhLai = (f) => (f.daTinhLai ? undefined : (f.namThue ?? 0) + NAM_TINH_LAI[f.cg]);

/** Chăm lại cây cũ lúc `t`: luống không do linh nông gieo, chưa chín ⇒ phần còn lại × (1 − giảm). Trả số luống đã chăm. */
function tinhLaiCayCu(G, ctx, slot, f, dp, t) {
  let n = 0;
  for (const l of dp.linhDien) {
    if (l.lnqg || l.chinNam <= t) continue;
    l.chinNam = t + (l.chinNam - t) * (1 - giamCua(G, ctx, slot, f, l.item).tong);
    l.lnqg = 1;
    n++;
  }
  f.daTinhLai = true;
  if (n) G.log(ctx, `Linh nông ${f.ten} chăm lại ${n} luống cây cũ ở ${G.tenNoi(ctx, slot)}, cây lớn nhanh hơn.`, slot);
  return n;
}

/**
 * Chạy linh nông ở `slot` từ lần xử lý trước tới năm hiện tại, theo đúng thứ tự thời gian: sang năm mới thì trả lương,
 * cây chín thì thu rồi gieo lại ngay lúc đó (nên thời gian dài như bế quan vẫn trồng được nhiều lứa).
 * Trả false nếu linh nông rời đi (người gọi xóa).
 */
function chamMot(G, ctx, slot, f) {
  const dp = G.dp(ctx, slot);
  const ten = () => G.tenNoi(ctx, slot);
  if (!dp) {
    G.log(ctx, `Linh nông ${f.ten}: động phủ không còn, đã rời đi.`, slot);
    return false;
  }
  const nam = ctx.run.nam;
  let t = Math.min(f.namXuLy ?? nam, nam);
  if (!f.dung) gieoTrong(G, ctx, slot, f, dp, t);
  const khoDayLuc = new Set(); // luống không thu được ở lượt này (kho đầy)
  for (let vong = 0; vong < VONG_TOI_DA; vong++) {
    const namMoi = Math.floor(t + EPS) + 1;
    let luong = -1;
    let luc = Infinity;
    if (!f.dung) { // kho đầy: luống nào không thu được thì bỏ qua lượt này, loại đã có trong kho vẫn cộng dồn được
      dp.linhDien.forEach((l, i) => {
        if (khoDayLuc.has(l)) return;
        const tl = Math.max(l.chinNam, t);
        if (tl < luc) { luc = tl; luong = i; }
      });
    }
    const tl = f.dung ? undefined : namTinhLai(f);
    if (tl !== undefined && Math.max(tl, t) <= nam + EPS && Math.max(tl, t) <= Math.min(luc, namMoi)) {
      t = Math.max(tl, t);
      tinhLaiCayCu(G, ctx, slot, f, dp, t);
      continue;
    }
    if (luong >= 0 && luc <= nam + EPS && luc <= namMoi) {
      t = luc;
      const l = dp.linhDien[luong];
      if (thuLuong(G, ctx, slot, f, dp, luong)) gieoTrong(G, ctx, slot, f, dp, t);
      else khoDayLuc.add(l);
      continue;
    }
    if (namMoi > nam + EPS) break;
    t = namMoi;
    if (f.dung) {
      if (t > f.dung.han + EPS) break;
      continue;
    }
    if (t <= (f.traDen ?? 0) + EPS) continue;
    const luongNam = LUONG[f.cg];
    if ((dp.formationFund ?? 0) >= luongNam) {
      dp.formationFund -= luongNam;
      f.traDen = t;
      f.daTra = (f.daTra ?? 0) + luongNam;
    } else {
      f.dung = { tu: t, han: t + NAM_CHO_GIA_HAN[f.cg] };
      G.log(ctx, `Linh nông ${f.ten} ở ${ten()}: quỹ trận nhãn không đủ ${luongNam} linh thạch trả lương năm nay, đã ngừng việc. ` +
        `Nạp quỹ rồi gia hạn trước năm ${Math.floor(f.dung.han)}, quá hạn người sẽ đi.`, slot);
    }
  }
  f.namXuLy = nam;
  if (f.dung && nam > f.dung.han + EPS) {
    G.log(ctx, `Linh nông ${f.ten} chờ gia hạn quá ${NAM_CHO_GIA_HAN[f.cg]} năm, đã rời ${ten()}.`, slot);
    return false;
  }
  return true;
}

/** Chạy mọi linh nông. */
function chamTatCa(G, ctx, d) {
  for (const slot of Object.keys(d.nong)) if (!chamMot(G, ctx, slot, d.nong[slot])) delete d.nong[slot];
}

/** Danh sách ứng viên mới, cảnh giới từ Luyện khí tới cảnh giới người chơi. */
function taoUngVien(rand, cgNguoiChoi) {
  const cgMax = Math.max(1, Math.min(5, cgNguoiChoi));
  const pick = (a) => a[Math.floor(rand() * a.length) % a.length];
  return Array.from({ length: SO_UNG_VIEN }, () => {
    const cg = 1 + (Math.floor(rand() * cgMax) % cgMax);
    const [lo, hi] = PCT[cg];
    return { ten: `${pick(HO)} ${pick(TEN)}`, cg, pct: Math.round(lo + rand() * (hi - lo)) };
  });
}

const phiThue = (cg) => LUONG[cg] * NAM_TRA_TRUOC[cg];

/** Động phủ của mình đang đứng; không thì báo lỗi người chơi. */
function canDungTai(G, ctx, slot) {
  if (!slot || ctx.run.viTri !== slot || !G.dp(ctx, slot)) throw G.loi('Phải đứng trong động phủ đó mới làm được việc này.');
  return G.dp(ctx, slot);
}

/** Các hành động của mod (ctx, args, h, G, phiRoll) → sửa ctx.run + data. */
const HANH_DONG = {
  cham(G, ctx, args, h) {
    const d = docData(h);
    if (!Object.keys(d.nong).length) return;
    chamTatCa(G, ctx, d);
    h.setData(d);
  },
  roll(G, ctx, { slot }, h, phiRoll) {
    canDungTai(G, ctx, slot);
    const d = docData(h);
    if (d.nong[slot]) throw G.loi('Động phủ này đã có linh nông.');
    const nv = ctx.run.nhanVat;
    const coRoi = !!d.ungVien[slot];
    if (coRoi && phiRoll > 0) {
      if (nv.linhThach < phiRoll) throw G.loi(`Thiếu ${phiRoll - nv.linhThach} linh thạch để tìm người khác.`);
      nv.linhThach -= phiRoll;
    }
    d.ungVien[slot] = taoUngVien(() => h.random(), nv.canhGioi);
    h.setData(d);
  },
  thue(G, ctx, { slot, idx }, h) {
    const dp = canDungTai(G, ctx, slot);
    const d = docData(h);
    if (d.nong[slot]) throw G.loi('Động phủ này đã có linh nông.');
    const uv = d.ungVien[slot]?.[idx];
    if (!uv) throw G.loi('Không còn ứng viên này.');
    const phi = phiThue(uv.cg);
    const nv = ctx.run.nhanVat;
    if (nv.linhThach < phi) throw G.loi(`Thiếu ${phi - nv.linhThach} linh thạch tiền thuê.`);
    nv.linhThach -= phi;
    const nam = ctx.run.nam;
    // Danh sách trồng mặc định: các loại cây đang có trên luống mà linh nông trồng được
    const f = { ...uv, namThue: nam, traDen: nam + NAM_TRA_TRUOC[uv.cg], ds: [], xoay: 0, namXuLy: nam };
    f.ds = [...new Set(dp.linhDien.map((l) => l.item))].filter((id) => trongDuoc(G, ctx, f, id));
    d.nong[slot] = f;
    delete d.ungVien[slot];
    G.log(ctx, `Linh nông ${f.ten} (${CANH_GIOI[f.cg]}) nhận chăm linh điền ${G.tenNoi(ctx, slot)}, đã trả trước ${NAM_TRA_TRUOC[f.cg]} năm lương (${phi} linh thạch).`, slot);
    chamMot(G, ctx, slot, f);
    h.setData(d);
  },
  dat_ds(G, ctx, { slot, ds }, h) {
    canDungTai(G, ctx, slot);
    const d = docData(h);
    const f = d.nong[slot];
    if (!f) throw G.loi('Động phủ này chưa có linh nông.');
    const sai = (ds ?? []).filter((id) => !trongDuoc(G, ctx, f, id));
    if (sai.length) throw G.loi(`Linh nông ${CANH_GIOI[f.cg]} chỉ trồng linh dược tới phẩm ${PHAM[phamToiDa(f.cg)]}.`);
    f.ds = [...new Set(ds ?? [])];
    f.xoay = 0;
    f.hetGiong = false;
    chamMot(G, ctx, slot, f);
    h.setData(d);
  },
  gia_han(G, ctx, { slot }, h) {
    const dp = canDungTai(G, ctx, slot);
    const d = docData(h);
    const f = d.nong[slot];
    if (!f?.dung) throw G.loi('Linh nông không chờ gia hạn.');
    const nam = ctx.run.nam;
    if (nam > f.dung.han + EPS) throw G.loi('Đã quá hạn, linh nông đã đi.');
    const soNam = Math.max(1, Math.floor(nam + EPS) - f.dung.tu + 1);
    const no = soNam * LUONG[f.cg];
    if ((dp.formationFund ?? 0) < no) throw G.loi(`Quỹ trận nhãn cần ${no} linh thạch (lương ${soNam} năm), mới có ${Math.floor(dp.formationFund ?? 0)}.`);
    dp.formationFund -= no;
    f.daTra = (f.daTra ?? 0) + no;
    f.traDen = Math.floor(nam + EPS);
    f.dung = undefined;
    f.namXuLy = nam;
    G.log(ctx, `Linh nông ${f.ten} nhận ${no} linh thạch lương còn nợ, làm tiếp ở ${G.tenNoi(ctx, slot)}.`, slot);
    chamMot(G, ctx, slot, f);
    h.setData(d);
  },
  duoi(G, ctx, { slot }, h) {
    canDungTai(G, ctx, slot);
    const d = docData(h);
    const f = d.nong[slot];
    if (!f) return;
    delete d.nong[slot];
    G.log(ctx, `Cho linh nông ${f.ten} nghỉ việc ở ${G.tenNoi(ctx, slot)}.`, slot);
    h.setData(d);
  },
};

// ---------------------------------------------------------------- bộ chuyển hàm game

function taoG(tt) {
  const C = tt.core;
  const DP = C['progress/dong_phu'];
  const F = C['progress/formation'];
  const P = C['character/pham'];
  const IP = C['character/item_passive'];
  const B = C['balance/cultivation'];
  const K = C['kernel/context'];
  const N = C['world/noi'];
  return {
    item: (ctx, id) => ctx.content.items.get(id),
    phamSo: (it) => P.phamSo(it),
    namChinGoc: (it) => DP.fieldMaturityYears(it),
    formationsAt: (ctx, slot) => F.formationsAt(ctx, slot) ?? [],
    growthCut: () => B.FORMATION_GROWTH_CUT ?? 0.3,
    diBao: (ctx) => 1 - (IP.itemPassive(ctx.run.nhanVat, ctx.content, 'linh_dien_toc') ?? 1),
    dp: (ctx, slot) => DP.dongPhuTai(ctx, slot),
    caves: (ctx) => DP.dongPhuCua(ctx),
    fieldBeds: (dp) => DP.fieldBeds(dp),
    khoConCho: (dp, id) => DP.khoConCho(dp, id),
    khoSucChua: (dp) => DP.khoSucChua(dp),
    soThu: () => B.SO_THU ?? 3,
    tenNoi: (ctx, slot) => N.tenNoi(ctx, ctx.run, slot),
    log: (ctx, text, slot) => K.log(ctx, text, 'system', undefined, { group: 'nha', slot }),
    loi: (msg) => new K.LoiNguoiChoi(msg),
  };
}

// test hook: công cụ ngoài game đặt globalThis.__LDQG_TEST__ = {} trước khi nạp file
if (typeof globalThis !== 'undefined' && globalThis.__LDQG_TEST__) {
  Object.assign(globalThis.__LDQG_TEST__, {
    HANH_DONG, chamMot, giamCua, NAM_TINH_LAI, ducLinhPct, taoUngVien, phiThue, trongDuoc,
    LUONG, NAM_TRA_TRUOC, NAM_CHO_GIA_HAN, PCT, GIAM_TOI_DA,
  });
}

// ---------------------------------------------------------------- mod

if (typeof window !== 'undefined' && !window.tuTienMods?.some(m => m.id === ID)) (window.tuTienMods ??= []).push({
  id: ID,
  name: 'Linh Điền Quản Gia',
  version: '1.1.0',
  author: 'Thiên Huyên',
  apiVersion: 1,
  boot(tt, mod) {
    let G;
    const g = () => (G ??= taoG(tt));
    for (const [ten, fn] of Object.entries(HANH_DONG)) {
      mod.addAction(ten, (ctx, args, h) => {
        fn(g(), ctx, args ?? {}, h, Number(mod.options?.phi_roll ?? 20));
        return 'khong_tick';
      });
    }
    // Lựa chọn "Linh nông" trong màn Động phủ: mở khung của mod, màn động phủ giữ nguyên
    mod.addEffect('linh_dien_quan_gia_mo', (_v, ctx) => {
      try { tt.core['world/teleport']?.keepOpenQuietly?.(ctx); } catch {}
      setTimeout(() => { try { mod.ui.openPanel('quan_gia'); } catch (e) { mod.log('Mở khung lỗi', e); } }, 0);
    });
    mod.patchContent({
      'ev.dong_phu': { choices: { $append: [{ text: 'Linh nông', effects: [{ linh_dien_quan_gia_mo: true }] }] } },
    });
  },
  ready(tt, mod) {
    const act = (ten, args) => {
      try { tt.game.modAction(ID, ten, args ?? {}); return true; } catch (e) { tt.ui.toast(String(e?.message ?? e)); return false; }
    };
    const coNong = () => Object.keys(tt.state().run?.modData?.[ID]?.nong ?? {}).length > 0;
    let henCham = false;
    const cham = () => {
      if (henCham) return;
      henCham = true;
      setTimeout(() => {
        henCham = false;
        if (!coNong()) return;
        try { tt.game.modAction(ID, 'cham', {}); } catch (e) { mod.log('Chăm linh điền chưa chạy được, chờ lần thời gian trôi sau:', e?.message ?? e); }
      }, 0);
    };
    tt.on('timePass', cham);
    tt.on('notice', ({ text }) => { if (typeof text === 'string' && text.startsWith('Linh nông')) tt.ui.toast(text); });
    cham();

    if (typeof document !== 'undefined' && !document.getElementById(`${ID}-css`)) {
      const style = document.createElement('style');
      style.id = `${ID}-css`;
      style.textContent = `
        .dt-linh-dien{min-width:0;max-width:100%;color:var(--ui-ink,var(--muc));line-height:1.5;overflow-wrap:anywhere}
        .dt-linh-dien *{box-sizing:border-box;min-width:0;max-width:100%}
        .dt-linh-dien .ld-card{display:grid;gap:10px;padding:14px;margin:0 0 14px;border:1px solid var(--ui-line,var(--vien-hud));border-radius:12px;background:var(--ui-panel,var(--nen-hud))}
        .dt-linh-dien .ld-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start;gap:4px 12px;padding:7px 0;border-bottom:1px solid var(--ui-line-inner,var(--vien-trong))}
        .dt-linh-dien .ld-card-title{margin:0 0 4px;font:inherit;font-size:18px;font-weight:700;line-height:1.4;color:var(--ui-ink,var(--muc))}
        .dt-linh-dien .ld-row>:first-child{font-size:13px;color:var(--ui-ink-soft,var(--muc-nhat))}
        .dt-linh-dien .ld-row>:last-child{white-space:normal;text-align:right;color:var(--ui-ink,var(--muc));line-height:1.5}
        .dt-linh-dien .ld-candidate{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:12px 0;padding:14px;border:1px solid var(--ui-line,var(--vien-hud));border-radius:12px;background:var(--ui-panel,var(--nen-hud))}
        .dt-linh-dien .ld-candidate-desc{flex:1 1 14rem;display:grid;gap:4px}
        .dt-linh-dien .ld-candidate-name{font-size:17px;line-height:1.4}
        .dt-linh-dien .ld-candidate-meta{font-size:13px;color:var(--ui-ink-soft,var(--muc-nhat))}
        .dt-linh-dien :is(button,input:not([type=checkbox]),select){min-height:40px;font:inherit;white-space:normal;overflow-wrap:anywhere;color:var(--ui-ink,var(--muc));background:var(--ui-surface,var(--nen-hud));border-color:var(--ui-line-strong,var(--vien-hud));border-radius:8px}
        .dt-linh-dien input[type=checkbox]{accent-color:var(--ui-jade,var(--ngoc-luc))}
        .dt-linh-dien :is(button,input,select):focus-visible{outline:2px solid var(--ui-accent,var(--chu-do));outline-offset:2px}
        .dt-linh-dien :is(button,input,select):disabled{color:var(--ui-muted,var(--muc-nhat));opacity:1;cursor:not-allowed}
        @media(max-width:480px){.dt-linh-dien .ld-row{grid-template-columns:minmax(0,1fr)}.dt-linh-dien .ld-row>:last-child{text-align:left}.dt-linh-dien .ld-candidate>button{width:100%}.dt-linh-dien .ld-card,.dt-linh-dien .ld-candidate{padding:12px}}
        @media(pointer:coarse),(max-width:650px){.dt-linh-dien :is(button,input:not([type=checkbox]),select){min-height:44px}.dt-linh-dien :is(input:not([type=checkbox]),select){font-size:16px}}
      `;
      document.head.append(style);
    }

    mod.ui.addPanel({
      id: 'quan_gia',
      title: 'Linh Điền Quản Gia',
      mount(el, tt) {
        el.classList.add('dt-linh-dien');
        const kit = tt.ui.kit;
        const row = (options) => {
          const el = kit.row(options);
          el.classList.add('ld-row');
          return el;
        };
        const G = taoG(tt);
        const tenVat = (ctx, id) => G.item(ctx, id)?.ten ?? id;

        function veMot(ctx, slot, d) {
          const box = document.createElement('section');
          box.className = 'ld-card';
          const dp = G.dp(ctx, slot);
          const f = d.nong?.[slot];
          const nam = ctx.run.nam;
          const title = document.createElement('h3');
          title.className = 'ld-card-title';
          title.textContent = G.tenNoi(ctx, slot);
          box.append(title);
          if (!f) {
            box.append(kit.richText({ text: 'Chưa có linh nông.' }));
            box.append(kit.button({ text: 'Thuê linh nông', kind: 'chinh', onClick: () => moThue(slot) }));
            return box;
          }
          const luong = LUONG[f.cg];
          const quy = Math.floor(dp.formationFund ?? 0);
          box.append(row({ label: 'Linh nông', value: `${f.ten} · ${CANH_GIOI[f.cg]}` }));
          box.append(row({ label: 'Rút ngắn của linh nông', value: `${f.pct}% · trồng tới phẩm ${PHAM[phamToiDa(f.cg)]}` }));
          box.append(row({ label: 'Lương', value: `${luong} linh thạch / năm · đã trả tới năm ${Math.floor(f.traDen)}` }));
          box.append(row({ label: 'Quỹ trận nhãn', value: `${quy} linh thạch (đủ lương ${Math.floor(quy / luong)} năm, trận cũng ăn quỹ này)` }));
          if (f.dung) {
            box.append(kit.badge({ text: `Ngừng việc: chờ gia hạn tới năm ${Math.floor(f.dung.han)}`, tone: 'red' }));
            box.append(kit.button({ text: 'Gia hạn (trả lương còn nợ từ quỹ)', kind: 'chinh', onClick: () => act('gia_han', { slot }) }));
          } else if (f.khoDay) box.append(kit.badge({ text: 'Kho động phủ đầy, ngừng thu', tone: 'red' }));
          else box.append(kit.badge({ text: 'Đang làm', tone: 'green' }));
          const tl = namTinhLai(f);
          box.append(row({
            label: 'Chăm lại cây cũ',
            value: tl === undefined ? 'đã chăm' : `năm ${lamTron(tl, 1)} (làm đủ ${NAM_TINH_LAI[f.cg]} năm), cây cũ còn lại × (1 − giảm)`,
          }));

          // Luống
          box.append(kit.richText({ text: `Linh điền ${dp.linhDien.length} / ${G.fieldBeds(dp)} luống · kho ${Object.keys(dp.kho).length} / ${G.khoSucChua(dp)} ô · đã thu ${f.daThu ?? 0} cây` }));
          for (const l of dp.linhDien) {
            const con = l.chinNam - nam;
            box.append(row({ label: `${tenVat(ctx, l.item)}${l.lnqg ? '' : ' (cây cũ)'}`, value: con <= 0 ? 'đã chín' : `còn ${lamTron(con, 1)} năm` }));
          }

          // Danh sách trồng: linh dược trong kho + loại đã chọn
          box.append(kit.section({ title: 'Danh sách trồng (luân phiên)' }));
          const ids = [...new Set([...(f.ds ?? []), ...Object.keys(dp.kho).filter((id) => G.item(ctx, id)?.loai === 'linh_duoc')])];
          if (!ids.length) box.append(kit.empty({ text: 'Kho động phủ chưa có linh dược để làm giống.' }));
          const chon = new Set(f.ds ?? []);
          for (const id of ids) {
            const it = G.item(ctx, id);
            const ok = trongDuoc(G, ctx, f, id);
            const g = giamCua(G, ctx, slot, f, id);
            const nChin = G.namChinGoc(it) * (1 - g.tong);
            box.append(kit.checkbox({
              label: `${it?.ten ?? id} (${PHAM[G.phamSo(it)]}) · kho ${dp.kho[id] ?? 0}`,
              hint: ok
                ? `chín sau ${lamTron(nChin, 1)} năm: giảm ${pct(g.tong)} = linh nông ${pct(g.nong)} + Dục linh ${pct(g.duc)} + dị bảo ${pct(g.bao)}${g.chamTran ? ' (chạm trần 80%)' : ''}`
                : `vượt phẩm linh nông trồng được`,
              checked: chon.has(id),
              disabled: !ok,
              onChange: (on) => { if (on) chon.add(id); else chon.delete(id); },
            }));
          }
          const hang = document.createElement('div');
          hang.style.display = 'flex';
          hang.style.gap = '8px';
          hang.style.flexWrap = 'wrap';
          hang.append(kit.button({ text: 'Lưu danh sách', kind: 'chinh', onClick: () => act('dat_ds', { slot, ds: ids.filter((id) => chon.has(id)) }) }));
          hang.append(kit.button({
            text: 'Cho nghỉ việc', kind: 'phu',
            onClick: async () => {
              const ok = await tt.ui.confirm({ title: 'Cho nghỉ việc', text: `${f.ten} sẽ rời đi, tiền lương đã trả không hoàn lại.`, ok: 'Cho nghỉ' });
              if (ok) act('duoi', { slot });
            },
          }));
          box.append(hang);
          return box;
        }

        function moThue(slot) {
          const d0 = tt.state().run?.modData?.[ID] ?? {};
          if (!d0.ungVien?.[slot] && !act('roll', { slot })) return;
          const phi = Number(mod.options?.phi_roll ?? 20);
          let h; // kit.modal trả { close, closed }
          h = kit.modal({
            title: 'Thuê linh nông',
            size: 'md',
            mount(el) {
              el.classList.add('dt-linh-dien');
              const ve = () => {
                el.replaceChildren();
                const d = tt.state().run?.modData?.[ID] ?? {};
                const ds = d.ungVien?.[slot] ?? [];
                el.append(kit.richText({ text: `Linh thạch trong túi: ${tt.state().run?.nhanVat.linhThach ?? 0}. Tiền thuê = trả trước lương nhiều năm.` }));
                ds.forEach((uv, idx) => {
                  const hang = document.createElement('article');
                  hang.className = 'ld-candidate';
                  const mo = document.createElement('div');
                  mo.className = 'ld-candidate-desc';
                  const name = document.createElement('strong');
                  name.className = 'ld-candidate-name';
                  name.textContent = uv.ten;
                  const skill = document.createElement('div');
                  skill.className = 'ld-candidate-meta';
                  skill.textContent = `${CANH_GIOI[uv.cg]} · rút ngắn ${uv.pct}% · tới phẩm ${PHAM[phamToiDa(uv.cg)]}`;
                  const wage = document.createElement('div');
                  wage.className = 'ld-candidate-meta';
                  wage.textContent = `Lương ${LUONG[uv.cg]} linh thạch / năm · chờ gia hạn ${NAM_CHO_GIA_HAN[uv.cg]} năm`;
                  mo.append(name, skill, wage);
                  hang.append(mo);
                  hang.append(kit.button({
                    text: `Thuê (${phiThue(uv.cg)} linh thạch, ${NAM_TRA_TRUOC[uv.cg]} năm)`, kind: 'chinh',
                    onClick: () => { if (act('thue', { slot, idx }) && tt.state().run?.modData?.[ID]?.nong?.[slot]) h?.close(); },
                  }));
                  el.append(hang);
                });
                el.append(kit.button({ text: `Tìm người khác (${phi} linh thạch)`, kind: 'phu', onClick: () => { act('roll', { slot }); ve(); } }));
              };
              ve();
            },
            buttons: [{ text: 'Đóng' }],
          });
        }

        function ve() {
          el.replaceChildren();
          const s = tt.state();
          if (!s.run) { el.append(kit.empty({ text: 'Chưa vào kiếp.' })); return; }
          const ctx = tt.game.readCtx();
          if (!ctx) return;
          const d = s.run.modData?.[ID] ?? {};
          const dang = G.dp(ctx, ctx.run.viTri) ? ctx.run.viTri : undefined;
          if (dang) el.append(veMot(ctx, dang, d));
          else el.append(kit.richText({ text: 'Đứng trong động phủ của mình để thuê linh nông, sửa danh sách trồng, gia hạn.' }));
          const khac = Object.keys(d.nong ?? {}).filter((slot) => slot !== dang);
          if (khac.length) {
            el.append(kit.section({ title: 'Linh nông ở động phủ khác' }));
            for (const slot of khac) {
              const f = d.nong[slot];
              const dp = G.dp(ctx, slot);
              el.append(row({
                label: G.tenNoi(ctx, slot),
                value: `${f.ten} · ${CANH_GIOI[f.cg]} · ${f.dung ? `ngừng, gia hạn trước năm ${Math.floor(f.dung.han)}` : f.khoDay ? 'kho đầy' : 'đang làm'} · ` +
                  `${dp?.linhDien.length ?? 0} luống · quỹ ${Math.floor(dp?.formationFund ?? 0)}`,
              }));
            }
          }
        }

        ve();
        let khoaCu = '';
        const huy = tt.subscribe((s) => {
          const r = s.run;
          const k = r ? `${r.nam}|${r.viTri}|${r.nhanVat.linhThach}|${JSON.stringify(r.modData?.[ID] ?? null)}|${JSON.stringify(r.noiChon?.[r.viTri]?.dongPhu ?? null)}` : '';
          if (k !== khoaCu) { khoaCu = k; ve(); }
        });
        return () => huy?.();
      },
    });
  },
});
