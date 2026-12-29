const { randomUUID } = require('node:crypto');
const period = 30000;
const results = ['win', 'lose', 'draw'];
const fields = {
  invite: ['type', 'op', 'target'],
  accept: ['type', 'op', 'id'],
  decline: ['type', 'op', 'id'],
  cancel: ['type', 'op', 'id'],
  action: ['type', 'op', 'id', 'seq', 'action'],
};
function shape(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  for (const key in value) if (!Object.hasOwn(value, key) || !allowed.includes(key)) return false;
  return true;
}
function validAction(action) {
  if (!shape(action, ['kind', 'skill', 'target'])) return false;
  if (!['attack', 'skill', 'end', 'concede'].includes(action.kind)) return false;
  if (action.kind === 'skill') {
    if (typeof action.skill !== 'string' || !action.skill.length || action.skill.length > 128) return false;
  } else if (Object.hasOwn(action, 'skill')) return false;
  if (Object.hasOwn(action, 'target') &&
      (!['attack', 'skill'].includes(action.kind) || typeof action.target !== 'string' ||
       !action.target.length || action.target.length > 128)) return false;
  return true;
}
function vitals(unit) {
  return { name: unit.name, hp: unit.hp, max: unit.max, mana: unit.mana, maxMana: unit.maxMana };
}

module.exports = function pvp({ players, send, engine, gameOf, blocked }) {
  const invites = new Map(), matches = new Map();
  const tell = (ws, op, data) => send(ws, { type: 'pvp', op, ...data });
  const notice = (ws, line) => tell(ws, 'notice', { line });
  const busy = ws => matches.has(ws);
  const online = ws => players.has(ws) && ws.readyState === 1;
  const free = ws => online(ws) && !blocked(ws) && !engine.blocked(gameOf(ws).state.run);

  function forgetInvite(invite) {
    clearTimeout(invite.timer);
    for (const ws of invite.peers) invites.delete(ws);
  }
  function clearInvite(invite, line) {
    forgetInvite(invite);
    for (const ws of invite.peers) tell(ws, 'clear', { id: invite.id, line });
  }
  function forgetMatch(match) {
    clearTimeout(match.timer);
    match.timer = undefined;
    match.deadline = 0;
    for (const ws of match.peers) matches.delete(ws);
  }
  function view(match, side, result) {
    const source = match.duel.view(side);
    const publicView = {
      round: source.round,
      yourTurn: result ? false : source.yourTurn,
      you: { ...vitals(source.you), skills: source.you.skills.map(skill => ({
        id: skill.id, name: skill.name, available: skill.available,
        ...(skill.reason === undefined ? {} : { reason: skill.reason }),
      })) },
      foe: vitals(source.foe),
      log: source.log,
    };
    if (source.targets) publicView.targets = source.targets.map(unit => ({ id: unit.id, name: unit.name }));
    const outcome = result ?? source.result;
    if (results.includes(outcome)) {
      publicView.result = outcome;
      publicView.yourTurn = false;
    }
    return publicView;
  }
  function frames(match, line, outcomes) {
    for (let side = 0; side < 2; side++) tell(match.peers[side], 'frame', {
      id: match.id, seq: match.seq, deadline: match.deadline,
      view: view(match, side, outcomes?.[side]), ...(line ? { line } : {}),
    });
  }
  function finish(match, line, outcomes) {
    if (matches.get(match.peers[0]) !== match) return;
    // Release both locks before publishing a terminal frame, even if the engine throws.
    forgetMatch(match);
    frames(match, line, outcomes);
  }
  function timeout(match) {
    finish(match, 'Hết thời gian ra chiêu.', match.turn === 0 ? ['lose', 'win'] : ['win', 'lose']);
  }
  function deadline(match) {
    const side = match.duel.turn(), round = match.duel.view(0).round;
    if (side !== 0 && side !== 1) throw Error('PvP engine has no active turn.');
    if (match.timer !== undefined && match.turn === side && match.round === round) return;
    clearTimeout(match.timer);
    match.turn = side;
    match.round = round;
    match.deadline = Date.now() + period;
    match.timer = setTimeout(() => timeout(match), period);
  }
  function invite(ws, target) {
    if (!Number.isSafeInteger(target) || target < 1) return notice(ws, 'Đạo hữu được mời không hợp lệ.');
    let other;
    for (const [peer, player] of players) if (player.id === target) { other = peer; break; }
    if (!other || other === ws) return notice(ws, 'Hãy chọn một đạo hữu khác đang trực tuyến.');
    if (invites.has(ws) || invites.has(other) || busy(ws) || busy(other)) {
      return notice(ws, 'Một bên đang có lời mời hoặc đang luận bàn.');
    }
    const slot = players.get(ws).slot;
    if (players.get(other).slot !== slot) return notice(ws, 'Hai đạo hữu phải ở cùng một nơi.');
    if (!free(ws) || !free(other)) return notice(ws, 'Một bên đang bận hoặc chưa thể luận bàn.');
    const pending = { id: randomUUID(), peers: [ws, other], slot, expires: Date.now() + period };
    pending.timer = setTimeout(() => clearInvite(pending, 'Lời mời luận bàn đã hết hạn.'), period);
    invites.set(ws, pending);
    invites.set(other, pending);
    const from = players.get(ws), to = players.get(other);
    const packet = { id: pending.id, from: { id: from.id, name: from.name },
      to: { id: to.id, name: to.name }, slot, expires: pending.expires };
    for (const peer of pending.peers) tell(peer, 'invite', { invite: packet });
  }
  function receive(ws, msg) {
    if (!online(ws)) return;
    if (!msg || typeof msg !== 'object' || typeof msg.op !== 'string' ||
        !Object.hasOwn(fields, msg.op) || !shape(msg, fields[msg.op]) || msg.type !== 'pvp') {
      return notice(ws, 'Yêu cầu luận bàn không hợp lệ.');
    }
    try {
      if (msg.op === 'invite') return invite(ws, msg.target);
      if (typeof msg.id !== 'string' || !msg.id.length || msg.id.length > 128) {
        return notice(ws, 'Mã luận bàn không hợp lệ.');
      }
      if (msg.op === 'action') {
        const match = matches.get(ws);
        if (!match || match.id !== msg.id) return notice(ws, 'Trận luận bàn không còn hiệu lực.');
        if (Date.now() >= match.deadline) return timeout(match);
        if (!Number.isSafeInteger(msg.seq) || msg.seq !== match.seq || !validAction(msg.action)) {
          return notice(ws, 'Chiêu thức hoặc lượt luận bàn không hợp lệ.');
        }
        const side = match.peers.indexOf(ws);
        if (msg.action.kind !== 'concede' && match.duel.turn() !== side) {
          return notice(ws, 'Chưa đến lượt đạo hữu.');
        }
        const error = match.duel.act(side, msg.action);
        if (error !== undefined) return notice(ws, error);
        match.seq++;
        if (msg.action.kind === 'concede') return finish(match, 'Một đạo hữu đã nhận thua.',
          side === 0 ? ['lose', 'win'] : ['win', 'lose']);
        if (match.duel.ended()) return finish(match);
        deadline(match);
        return frames(match);
      }
      const pending = invites.get(ws);
      if (!pending || pending.id !== msg.id) return notice(ws, 'Lời mời không còn hiệu lực.');
      if (Date.now() >= pending.expires) return clearInvite(pending, 'Lời mời luận bàn đã hết hạn.');
      const side = pending.peers.indexOf(ws);
      if (msg.op === 'cancel' && side === 0) return clearInvite(pending, 'Đã rút lời mời luận bàn.');
      if (msg.op === 'decline' && side === 1) return clearInvite(pending, 'Đạo hữu đã từ chối luận bàn.');
      if (msg.op !== 'accept' || side !== 1) return notice(ws, 'Đạo hữu không thể xác nhận yêu cầu này.');
      if (pending.peers.some(peer => players.get(peer)?.slot !== pending.slot || !free(peer))) {
        return clearInvite(pending, 'Một bên đã rời đi hoặc không còn rảnh để luận bàn.');
      }
      clearInvite(pending, 'Hai đạo hữu bắt đầu luận bàn.');
      const match = { id: randomUUID(), peers: pending.peers, seq: 0,
        duel: engine.duel(gameOf(pending.peers[0]), gameOf(pending.peers[1])) };
      for (const peer of match.peers) matches.set(peer, match);
      if (match.duel.ended()) return finish(match);
      deadline(match);
      frames(match);
    } catch (error) {
      const pending = invites.get(ws), match = matches.get(ws);
      if (pending) forgetInvite(pending);
      if (match) forgetMatch(match);
      throw error;
    }
  }
  function leave(ws) {
    const pending = invites.get(ws), match = matches.get(ws);
    if (pending) clearInvite(pending, 'Đạo hữu đã ngắt kết nối.');
    if (match) {
      const side = match.peers.indexOf(ws);
      finish(match, 'Luận bàn kết thúc vì một đạo hữu ngắt kết nối.',
        side === 0 ? ['lose', 'win'] : ['win', 'lose']);
    }
  }
  function move(ws) {
    const pending = invites.get(ws), match = matches.get(ws);
    if (pending) clearInvite(pending, 'Lời mời đã hủy vì một đạo hữu tiếp tục hành trình.');
    if (match) finish(match, 'Luận bàn kết thúc hòa vì một đạo hữu tiếp tục hành trình.', ['draw', 'draw']);
  }
  return { receive, busy, leave, move };
};
