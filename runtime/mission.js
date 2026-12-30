// Trận ở máy chủ việc là nguồn duy nhất của máu, hồi chiêu, nhật ký và kết quả.
// Các máy còn lại chỉ gửi chỉ số chiêu và mã mục tiêu, không gửi sát thương.
const remote = u => u.id?.startsWith('dong_tu:');
const nameOf = text => text.replace(/[\ue000-\ue0ff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
const health = u => ({ name: nameOf(u.ten), hp: Math.max(0, Math.ceil(u.khiHuyet)), max: Math.ceil(u.khiHuyetToiDa) });
const idOf = u => Number(u.id.slice(u.id.lastIndexOf(':') + 1));

// Chỉ chụp phần có tác dụng trong trận. Không gửi ô lưu, túi đồ hoặc thọ nguyên.
function loadout(tt, n, content) {
  const u = tt.core['pvp/fighter'].pvpHostUnit(n, content, []);
  return {
    bac: u.bac, he: u.he, chung: u.chung ?? 'nhan',
    khiHuyetToiDa: u.khiHuyetToiDa, hpOnEntry: tt.core['combat/sheet'].playerSheet(n, content).hpOnEntry,
    spellPower: u.spellPower ?? 0, bodyPower: u.bodyPower, hoThe: u.hoThe, toc: u.toc, thanThuc: u.thanThuc,
    linhLucToiDa: u.linhLucToiDa, linhLucMoiLuot: u.linhLucMoiLuot, chieu: u.chieu,
    healFactor: u.healFactor, drugRetention: u.drugRetention, pillBoost: u.pillBoost,
    effectResist: u.effectResist, kindResist: u.kindResist, poisonBoost: u.poisonBoost,
    poisonStack: u.poisonStack, poisonDrain: u.poisonDrain, healSteal: u.healSteal,
    punchMult: u.punchMult, surges: u.surges, perks: u.perks, schoolPassive: u.schoolPassive,
    gear: n.kinhMach.manh.map(m => m.item),
  };
}

export function missionCombat(tt, mod) {
  let team, aid, lastFrame, until = 0, ending, turn;
  const patch = (file, key, wrap) => mod.patch(`core/combat/${file}`, key, wrap);
  const belongs = u => aid && u.id === `dong_tu:${aid.id}:${idOf(u)}` && aid.helpers.includes(idOf(u));
  function matches(ctx) {
    if (!aid?.helpers.length || ctx.run.viTri !== team.slot) return false;
    return tt.core['world/bounty'].viecDangLam({ run: ctx.run, enc: ctx.enc || ctx.run.active })?.id === aid.task;
  }
  // Dùng đúng đội hình gốc để game xử lý đòn đánh, khống chế, ngã và đổi mục tiêu.
  patch('setup', 'dungCacBen', original => (ctx, req) => {
    const sides = original(ctx, req);
    if (!matches(ctx)) return sides;
    for (const id of aid.helpers) {
      const build = aid.loadouts?.[id];
      if (!build) continue;
      const { hpOnEntry, punchMult, surges, perks, schoolPassive, gioi, ...fighter } = build;
      const unit = tt.core['pvp/fighter'].fighterToEnemy({ ...fighter, doDung: [] });
      delete unit.pvp;
      unit.id = `dong_tu:${aid.id}:${id}`;
      unit.gioi = gioi;
      unit.khiHuyet = unit.khiHuyetThapNhat = hpOnEntry;
      if (punchMult !== undefined) unit.punchMult = punchMult;
      if (surges) unit.surges = structuredClone(surges);
      if (perks) unit.perks = structuredClone(perks);
      if (schoolPassive) unit.schoolPassive = structuredClone(schoolPassive);
      sides.dm.push(unit);
    }
    return sides;
  });
  patch('autoCombat', 'tocChien', original => (ctx, req) => {
    const preview = original(ctx, req);
    if (matches(ctx)) preview.duocTocChien = false;
    return preview;
  });
  // Không tính người chơi là NPC đi theo khi game chia chiến lợi phẩm hoặc ghi thương vong.
  patch('result', 'ketQuaTran', original => (s, realm) => {
    if (!s.dongMinh.some(remote)) return original(s, realm);
    return original({ ...s, dongMinh: s.dongMinh.filter(u => !remote(u)) }, realm);
  });
  function orderFor(s, u) {
    if (!belongs(u) || aid.battle?.turn !== s.hiep) return;
    return aid.battle.allies.find(a => a.id === idOf(u))?.order;
  }
  function waiting(s) {
    if (!aid || !s?.daGiaoChien || s.ketThuc || Date.now() >= until) return [];
    return s.dongMinh.filter(u => remote(u) && belongs(u) && u.khiHuyet > 0 && !orderFor(s, u));
  }
  patch('combat', 'hanhDongTran', original => (ctx, action) => {
    const s = ctx.run.tran;
    if (s?.dongMinh.some(remote)) {
      // Xóa người rút trước đòn kế tiếp, kể cả khi nạp lại ô lưu mà không nối server.
      s.dongMinh = s.dongMinh.filter(u => !remote(u) || belongs(u));
      if (!['muc_tieu', 'bo_chay', 'nhan_thua'].includes(action.loai) && waiting(s).length) {
        return 'Chờ đồng đội chọn đòn trong Tổ đội hoặc hết giờ.';
      }
    }
    return original(ctx, action);
  });
  patch('turn', 'moLuotAI', original => (s, u) => {
    if (!remote(u)) return original(s, u);
    const action = orderFor(s, u);
    const skill = action && u.chieu[action.skill];
    const plan = action ? skill ? [skill.id, 'quyen'] : ['quyen'] : [];
    const target = action && s.dich.find(d => d.ma === action.target && d.khiHuyet > 0)?.ma;
    // Giữ nguyên luotAI của 0.3.6f: Khuynh tâm, trận pháp, Cuồng nộ và cuối lượt.
    u.keHoach = plan;
    u.yDinhMucTieu = target;
    const phase = original(s, u);
    // Nhanh nhẹn có thể tự lập lại ý định trong bước mở lượt, nhưng không đổi lệnh đã nộp.
    u.keHoach = plan;
    u.yDinhMucTieu = target;
    return phase;
  });

  function reset() {
    team = aid = lastFrame = turn = ending = undefined;
    until = 0;
  }
  function sync(group, { self, run }, request) {
    if (!group?.aid || group.aid.owner !== self) return reset();
    if (aid?.id !== group.aid.id) reset();
    team = group;
    aid = group.aid;
    if (!request) { until = Date.now() + (group.left || 0); return; }
    if (ending) return;
    const s = run?.tran;
    if (!run?.viecNhan?.some(v => v.id === aid.task && v.slot === team.slot) ||
        (lastFrame && (!s || s.ketThuc || !matches({ run })))) {
      ending = true;
      request('endAid', { id: aid.id, result: s?.ketThuc });
      return;
    }
    if (!s || s.ketThuc || !matches({ run }) || !s.dongMinh.some(remote)) return;
    const next = s.daGiaoChien ? s.hiep : 0;
    if (next !== turn) {
      turn = next;
      until = Date.now() + 25000;
    }
    const allies = s.dongMinh.filter(u => remote(u) && belongs(u)).map(u => ({
      ...health(u), id: idOf(u), skills: u.chieu.map(c => nameOf(c.ten || c.id) || c.id),
    }));
    const frame = { id: aid.id, turn, hero: health(s.ta), allies,
      foes: s.dich.map(u => ({ ...health(u), ma: u.ma })),
      log: s.nhatKy.slice(-4).join('\n').replace(/[\ue000-\ue0ff]/g, '').slice(-600) };
    const signature = JSON.stringify(frame);
    if (signature === lastFrame) return;
    lastFrame = signature;
    request('frame', frame);
  }
  function hud(el, state, listeners) {
    let timer;
    function render() {
      clearTimeout(timer);
      const s = state().run?.tran;
      el.hidden = !aid || !s?.dongMinh.some(remote) || !!s.ketThuc;
      if (el.hidden) return;
      const pending = waiting(s);
      el.textContent = !s.daGiaoChien ? 'Đồng Tu · Bấm Giao chiến để các đạo hữu chọn đòn.' : pending.length ?
        `Chờ ${pending.map(u => u.ten).join(', ')} · ${Math.ceil((until - Date.now()) / 1000)}s` :
        'Đồng Tu · Đến lượt bạn. Đồng đội ra đòn khi bạn kết lượt.';
      if (pending.length) timer = setTimeout(render, 1000);
    }
    listeners.add(render);
    render();
    return () => { listeners.delete(render); clearTimeout(timer); };
  }
  return { reset, sync, hud, loadout: n => loadout(tt, n, tt.game.env.content),
    host(group) {
      reset();
      team = group;
      aid = group?.aid;
      until = aid?.battle?.deadline ?? 0;
    } };
}
