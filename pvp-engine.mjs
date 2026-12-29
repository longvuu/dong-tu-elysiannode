// PvP giao hữu: chỉ đổi bản sao readCtx của game, không ghi run/meta hay tiêu hao túi thật.
const clean = text => String(text ?? '').replace(/[\ue000-\uf8ff]/g, '').trim();
const resultOf = (outcome, side) => outcome === 'hoa' ? 'draw' :
  outcome === 'ban_thang' ? (side ? 'win' : 'lose') : outcome === 'ban_thua' ? (side ? 'lose' : 'win') : undefined;

export function createDuel(tt, host, guest) {
  const fighter = tt.core['pvp/fighter'], combat = tt.core['combat/actions'];
  const plans = tt.core['pvp/plan'], views = tt.core['pvp/view'];
  const ctx = host.readCtx({live:true});
  if (!ctx) throw Error('Không đọc được nhân vật thách đấu.');
  const hostFighter = fighter.fighterOf(host.state.run.nhanVat,ctx.content,[]);
  const guestFighter = fighter.fighterOf(guest.state.run.nhanVat,ctx.content,[]);
  const rules = tt.core['pvp/rules'].sanitizeRules({pills:false,talismans:false,source:'kit',kit:{},
    turnSeconds:30,maxRounds:60,pressure:true,familiars:true});
  fighter.startPvp(ctx,guestFighter,{},'host',rules,crypto.getRandomValues(new Uint32Array(1))[0]);
  const s = ctx.run.tran;
  if (!s?.pvp) throw Error('Không dựng được trận PvP.');
  const opening = combat.performAction(s,ctx.content,{loai:'giao_chien'});
  if (opening) throw Error(opening);
  let cached;
  const ended = () => !!s.ketThuc;
  const turn = () => ended() ? undefined : s.choKhach ? 1 : 0;
  const describe = u => ({name:clean(u.ten),hp:Math.max(0,Math.ceil(u.khiHuyet)),max:Math.ceil(u.khiHuyetToiDa),
    mana:u.linhLuc ?? 0,maxMana:u.linhLucToiDa ?? 0});
  function view(side) {
    if (!cached) {
      const v = views.viewFor(s);
      const reverse = tt.core['pvp/guestCombat'].guestCombat(v,guestFighter,hostFighter,v.log);
      const outcome = views.outcomeOf(s);
      cached = [s,reverse].map((state,index) => {
        const yourTurn = turn() === index;
        const you = describe(state.ta);
        you.attackAvailable = yourTurn && !state.ta.daDanhThuong;
        you.skills = state.ta.chieu.map(skill => {
          const reason = combat.skillBlock(state,skill);
          return {id:skill.id,name:clean(skill.ten || skill.id),available:yourTurn && !reason,reason:reason && clean(reason)};
        });
        const target = index ? s.ta : s.dich.find(u=>u.pvp);
        const targets = index ? [{id:'ta',name:clean(s.ta.ten)},...s.dongMinh.filter(u=>u.khiHuyet>0).map(u=>({id:u.ma,name:clean(u.ten)}))] :
          s.dich.filter(u=>u.khiHuyet>0).map(u=>({id:u.ma,name:clean(u.ten)}));
        return {round:s.hiep,yourTurn,you,foe:describe(target),targets,log:v.log.map(clean),result:resultOf(outcome,index)};
      });
    }
    return cached[side];
  }
  function act(side, action) {
    if (ended()) return 'Trận đấu đã kết thúc.';
    if (side !== 0 && side !== 1) return 'Không thuộc trận đấu.';
    if (!action || !['attack','skill','end','concede'].includes(action.kind)) return 'Đòn PvP không hợp lệ.';
    if (action.kind === 'concede') {
      if (side) plans.guestConcede(s);
      else {
        const reason = combat.performAction(s,ctx.content,{loai:'nhan_thua'});
        if (reason) return reason;
      }
      cached = undefined;
      return;
    }
    if (turn() !== side) return 'Chưa đến lượt bạn.';
    if (action.target !== undefined && (typeof action.target !== 'string' || !view(side).targets.some(t=>t.id===action.target))) {
      return 'Mục tiêu không còn trong trận.';
    }
    if (action.kind === 'skill' && (typeof action.skill !== 'string' || !view(side).you.skills.some(x=>x.id===action.skill))) {
      return 'Nhân vật không có chiêu này.';
    }
    let reason;
    if (side) {
      reason = action.kind === 'end' ? plans.guestEndTurn(s) :
        plans.guestStep(s,action.kind === 'attack' ? 'quyen' : action.skill,ctx.content,action.target);
    } else {
      if (action.target) {
        reason = combat.performAction(s,ctx.content,{loai:'muc_tieu',ma:action.target});
        if (reason) return reason;
      }
      reason = combat.performAction(s,ctx.content,action.kind === 'attack' ? {loai:'danh_thuong'} :
        action.kind === 'end' ? {loai:'ket_luot'} : {loai:'chieu',id:action.skill});
    }
    cached = undefined;
    return reason && clean(reason);
  }
  return {view,act,turn,ended};
}
