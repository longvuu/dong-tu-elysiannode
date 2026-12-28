// Chỉ giữ biên nhận chưa đối soát. Vật và số lượng đã ký gửi nằm trong ô lưu của từng kiếp.
const limit = 256;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const item = /^item\.[\w.-]{1,120}(?:~(?:low|top|[lmt][0-9a-z]{4}))?$/;
const empty = { item: '', count: 0, stones: 0 };

function validTrades(rows, records) {
  if (rows === undefined) return true;
  if (!Array.isArray(rows) || rows.length > limit) return false;
  const keys = new Set(), decisions = new Map();
  for (const row of rows) {
    if (!row || typeof row.key !== 'string' || !Object.hasOwn(records, row.key) || keys.has(row.key) ||
        typeof row.id !== 'string' || !uuid.test(row.id) || typeof row.commit !== 'boolean') return false;
    const previous = decisions.get(row.id);
    if (previous && (previous.paired || previous.commit !== row.commit)) return false;
    keys.add(row.key);
    decisions.set(row.id, { paired: !!previous, commit: row.commit });
  }
  return true;
}

function bundle(value, available) {
  if (!value) return;
  const { item: id, count, stones } = value;
  if (!Number.isSafeInteger(stones) || stones < 0 || stones > available || !Number.isSafeInteger(count)) return;
  if (id === '') {
    if (count !== 0 || !stones) return;
  } else if (typeof id !== 'string' || !item.test(id) || count < 1 || count > 999999) return;
  return { item: id, count, stones };
}

module.exports = function trade({ players, world, send, save, saveHold, keyOf, profileOf, gameOf, engine, publish, blocked }) {
  const sessions = new Map();
  function receipt(ws) {
    const key = keyOf(ws);
    return world.trades?.find(row => row.key === key);
  }
  const busy = ws => sessions.has(ws) || !!receipt(ws);
  const tell = (ws, op, fields) => send(ws, { type: 'trade', op, ...fields });
  const notice = (ws, text) => tell(ws, 'notice', { text });
  function settle(peers, rows) {
    const done = [];
    for (let i=0; i<peers.length; i++) {
      const ws = peers[i], row = rows[i];
      if (!engine.transfer(gameOf(ws),row) || !publish(ws)) {
        ws.close(4011,'Chưa đối soát được ký gửi.');
        continue;
      }
      done.push(i);
    }
    // Chỉ xóa biên nhận sau khi đã ghi nhân vật. Nếu host dừng giữa chừng, đăng nhập sẽ đối soát lại theo id.
    if (!done.length) return;
    for (const i of done) world.trades.splice(world.trades.indexOf(rows[i]),1);
    save();
    for (const i of done) tell(peers[i], 'settle', {id:rows[i].id,commit:rows[i].commit});
  }

  function quote(s) {
    s.peers.forEach((ws, i) => {
      const peer = players.get(s.peers[1 - i]);
      tell(ws, 'quote', {
        id: s.id, gift: s.gift, first: i === 0, peer: `${peer.name} · #${peer.id}`,
        mine: s.offers[i], theirs: s.offers[1 - i], agreed: s.yes[i], otherAgreed: s.yes[1 - i],
      });
    });
  }
  function close(s, commit = false) {
    clearTimeout(s.timer);
    if (commit) {
      for (const row of s.rows) row.commit = true;
      save();
    }
    for (const ws of s.peers) sessions.delete(ws);
    if (s.rows) settle(s.peers,s.rows);
    else for (const ws of s.peers) tell(ws, 'closed', { id: s.id });
  }
  function prepare(s) {
    if ((world.trades?.length || 0) + 2 > limit || s.peers.some((ws, i) => {
      const balance = profileOf(ws).stones - s.offers[i].stones;
      return blocked(ws) || balance < 0 || balance + s.offers[1 - i].stones >= Number.MAX_SAFE_INTEGER;
    })) return close(s);
    // Mặc định hoàn nếu mất kết nối hay máy chủ dừng trước khi cả hai đã ghi ô lưu.
    s.rows = s.peers.map(ws => ({ key: keyOf(ws), id: s.id, commit: false }));
    (world.trades ??= []).push(...s.rows);
    save();
    for (const [i,ws] of s.peers.entries()) {
      const game = gameOf(ws);
      if (!engine.transfer(game,{id:s.id},s.offers[i],s.offers[1-i]) || !saveHold(ws,game)) return close(s);
    }
    close(s,true);
  }
  function receive(ws, msg) {
    const s = sessions.get(ws);
    if (msg.op === 'offer') {
      const other = [...players.keys()].find(client => players.get(client).id === msg.to);
      if (!other || other === ws || busy(ws) || busy(other) || blocked(ws) || blocked(other)) {
        return notice(ws, 'Đạo hữu đã rời phòng hoặc một bên đang bận.');
      }
      const out = bundle(msg.out, profileOf(ws).stones);
      if (!out || typeof msg.gift !== 'boolean') return notice(ws, 'Lễ vật hoặc số lượng không hợp lệ.');
      const deal = {
        id: crypto.randomUUID(), peers: [ws, other], gift: msg.gift, offers: [out, msg.gift ? empty : null],
        yes: [false, false],
      };
      deal.timer = setTimeout(() => close(deal), 120000);
      sessions.set(ws, deal);
      sessions.set(other, deal);
      return quote(deal);
    }
    if (!s || s.id !== msg.id) return;
    const i = s.peers.indexOf(ws);
    if (msg.op === 'cancel') return close(s);
    if (msg.op === 'reply' && i === 1 && !s.offers[1]) {
      const out = bundle(msg.out, profileOf(ws).stones);
      if (!out) return notice(ws, 'Vật trao đổi hoặc số lượng không hợp lệ.');
      s.offers[1] = out;
      return quote(s);
    }
    if (msg.op === 'agree' && s.offers[1] && !s.yes[i]) {
      s.yes[i] = true;
      if (s.yes.every(Boolean)) prepare(s);
      else quote(s);
    }
  }
  function join(ws) {
    const row = receipt(ws);
    if (row) settle([ws],[row]);
    else tell(ws, 'idle');
  }
  function leave(ws) {
    const s = sessions.get(ws);
    if (s) close(s);
  }
  return { receive, join, leave, busy };
};
module.exports.validTrades = validTrades;
