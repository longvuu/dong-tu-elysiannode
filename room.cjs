const { ranking, snapshot, sameProfile } = require('./ranking.cjs');
const createParty = require('./party.cjs');
const createTrade = require('./trade.cjs');
const createIncome = require('./income.cjs');
const createPvp = require('./pvp.cjs');
const { accounts, validAccounts, loginKey, rememberDevice } = require('./accounts.cjs');
const spawn = 'slot.0200'; // Ngân Mộc Lý, thôn khởi đầu trên bản đồ gốc.
const events = ['world.tong_mon_tuyen_do', 'world.dai_hoi_dau_gia', 'world.quy_thi', 'world.le_te_quan', 'world.ruoc_than'];
const text = (s, max) => typeof s === 'string' && s.trim() && s.length <= max && !/[\x00-\x1f\x7f]/.test(s);
const site = s => text(s, 128) && !Object.hasOwn(Object.prototype, s);
const originOK = origin => !origin || origin === 'https://van-kiep-tu-tien.vuhaiquan2k1.workers.dev' ||
  /^(?:https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?|capacitor:\/\/localhost)$/.test(origin);
const fresh = () => ({ season: 3, id: crypto.randomUUID(), spawn, year: 1, sites: [], veins: {} });
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
const pick = items => items[Math.floor(Math.random() * items.length)];
const rollIndex = n => Number.isInteger(n) && n >= 0 && n <= 9999;
function drawBirth() {
  const gender = Math.random() < 0.5 ? 'nam' : 'nu';
  const family = pick(['Đỗ', 'Ngô', 'Phạm', 'Vũ', 'Nguyễn', 'Trần', 'Mai', 'Lý', 'Lê', 'Đặng', 'Hồ', 'Bùi']);
  const middle = pick(['Thanh', 'Nhật', 'Minh', 'Hải', 'Bảo', 'Khánh', 'Hoài', 'Ngọc', 'Thiên', 'Vân']);
  const given = pick(gender === 'nam' ? ['Phong', 'Quân', 'Dương', 'Lâm', 'Long', 'Sơn', 'Huy', 'Kiên', 'Tuấn', 'Khang'] :
    ['Hà', 'Nguyệt', 'Linh', 'An', 'Lan', 'Vy', 'Trâm', 'Trang', 'Châu', 'Thư']);
  return { seed: `dt3:${crypto.randomUUID()}`, gender, name: `${family} ${middle} ${given}` };
}
const validEvent = e => e && events.includes(e.id) && site(e.slot);
const maxPacket = 32 * 1024;
const validPool = pool => Array.isArray(pool) && pool.length && pool.length <= 1000 && pool.every(validEvent);
function validWorld(w) {
  return w && w.season === 3 && uuid(w.id) && Number.isSafeInteger(w.year) && w.year >= 1 &&
    w.spawn === spawn && text(w.map, 180) && text(w.version, 80) && validEvent(w.event) && validPool(w.pool) &&
    validAccounts(w.accounts, uuid) && (w.eventAt === undefined || Number.isSafeInteger(w.eventAt)) &&
    Array.isArray(w.sites) && w.sites.every(site) && w.veins && !Array.isArray(w.veins) && typeof w.veins === 'object' &&
    Object.entries(w.veins).every(([slot, level]) => site(slot) && Number.isInteger(level) && level >= 0 && level <= 5) &&
    w.records && typeof w.records === 'object' && !Array.isArray(w.records) && Object.entries(w.records).every(([key, record]) =>
      uuid(key) && record && Array.isArray(record.flags) && Number.isInteger(record.points) &&
      typeof record.birth?.seed === 'string' && record.birth.seed.startsWith('dt3:') && uuid(record.birth.seed.slice(4)) &&
      ['nam', 'nu'].includes(record.birth.gender) && record.birth.name === record.first?.name &&
      (record.birth.rootRoll === undefined && record.birth.bodyRoll === undefined || rollIndex(record.birth.rootRoll) && rollIndex(record.birth.bodyRoll)) &&
      (record.deaths === undefined || Number.isSafeInteger(record.deaths) && record.deaths >= 0) &&
      (record.rebirths === undefined || Number.isSafeInteger(record.rebirths) && record.rebirths >= 0 && record.rebirths <= (record.deaths ?? 0)) &&
      (record.dead === undefined || record.dead === true && record.deaths > (record.rebirths ?? 0)) &&
      (record.hosted === undefined || record.hosted === true) && snapshot(record.profile, text, site) && snapshot(record.first, text, site)) && createTrade.validTrades(w.trades, w.records);
}
// Dùng cùng JSON của run và meta cho ổ đĩa và WebSocket. Chỉ ghép hai đối tượng do máy chủ mã hóa.
function withFields(base, fields) {
  const extra = JSON.stringify(fields);
  return extra === '{}' ? base : base.slice(0,-1) + ',' + extra.slice(1);
}
// WebSocket giữ thứ tự. Chỉ thay giá trị lớn bằng null nếu JSON trùng khớp gói trước
// của chính kết nối này. Bản ghi đĩa luôn đủ, cùng thứ tự khóa và không có tham chiếu.
function encodeCharacter(game, session) {
  const {run,meta} = game.state;
  if (!session?.parts) {
    const full = JSON.stringify({run,meta});
    return {full,wire:full};
  }
  const parts = new Map(), full = [], wire = [];
  let remaining = 256 * 1024;
  for (const key of Object.keys(run)) {
    const value = run[key], json = JSON.stringify(value);
    if (json === undefined) continue;
    const prefix = JSON.stringify(key) + ':';
    const field = prefix + json;
    full.push(field);
    if (value && typeof value === 'object' && json.length >= 512 && json.length <= remaining) {
      remaining -= json.length;
      const previous = session.parts.get(key);
      if (previous === json) {
        parts.set(key,previous);
        wire.push(prefix + 'null');
        continue;
      }
      parts.set(key,json);
    }
    wire.push(field);
  }
  const suffix = '},"meta":' + JSON.stringify(meta) + '}';
  const pack = fields => '{"run":{' + fields.join(',') + suffix;
  // Lúc đăng nhập lại hoặc lệnh không đổi dữ liệu, không cần ghép bản ghi đĩa.
  return {get full() { return pack(full); },wire:pack(wire),parts};
}
function room({ world, save, chatOptions, characters, engine }) {
  const capacity = 50, period = 30 * 60 * 1000;
  const players = new Map(), sessions = new Map();
  const sites = new Set(world.sites);
  let serial = 0, rosterTimer, clockTimer;
  const board = ranking(world, players, save, broadcast);
  const chat = require('./chat.cjs')({send,broadcast,text,...chatOptions});
  const authenticate = accounts(world,save);
  if (!world.map) {
    const pool = engine.pool(events);
    if (!validPool(pool)) throw Error('Không tìm được sự kiện trên bản đồ.');
    Object.assign(world,{map:engine.map,version:engine.version,pool,event:pick(pool)});
  }
  if (world.map !== engine.map || world.version !== engine.version) throw Error(`Thế giới ${world.version} (${world.map}) không khớp game ${engine.version} (${engine.map}).`);
  world.eventAt ??= Date.now() + period;
  const keyOf = ws => sessions.get(ws).life;
  const profileOf = ws => world.records[keyOf(ws)].profile;
  const gameOf = ws => {
    const game = sessions.get(ws).game;
    engine.activate(game);
    return game;
  };
  const context = { players, world, send, broadcast, save, keyOf, profileOf, gameOf, engine, publish };
  let income, duel;
  const occupied = ws => players.get(ws)?.ready || board.busy() || income?.busy(ws) || duel?.busy(ws);
  const party = createParty({...context, blocked:ws=>occupied(ws)||trade.busy(ws)});
  const trade = createTrade({...context, saveHold, blocked:ws=>occupied(ws)||party.busy(ws)});
  income = createIncome({...context, blocked:ws=>players.get(ws)?.ready || board.busy() || party.busy(ws) || trade.busy(ws) || duel?.busy(ws)});
  duel = createPvp({...context, blocked:ws=>players.get(ws)?.ready || board.busy() || party.busy(ws) || trade.busy(ws) || income.busy(ws)});
  const pendingFog = new Set();
  let boardPending = false;
  function notifyBoard() {
    if (boardPending) return;
    boardPending = true;
    queueMicrotask(() => {
      boardPending = false;
      broadcast({type:'boardChanged'});
    });
  }
  function send(ws,msg) {
    if (ws.readyState !== 1) return;
    if (ws.bufferedAmount > 8*1024*1024) return ws.close(4006,'Kết nối quá chậm.');
    ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  function broadcast(msg,except) {
    const data = JSON.stringify(msg);
    for (const client of players.keys()) if (client !== except) send(client,data);
  }
  function roster() {
    rosterTimer ??= setTimeout(()=>{
      rosterTimer = undefined;
      // Mỗi người nhận vùng sáng mới nhất trước danh sách vị trí, kể cả khi nhiều người mở đất cùng lúc.
      for (const ws of pendingFog) {
        const {game,fogSync} = sessions.get(ws);
        const {vungDaMo,modData} = game.state.run;
        if (fogSync) send(ws,{type:'fog',vungDaMo,sites:modData.dong_tu.multiplayer.sites});
        else sendSnapshot(ws,game,{type:'state'});
      }
      pendingFog.clear();
      broadcast({type:'players',players:[...players.values()]});
    },100);
  }
  function note(line) { broadcast({type:'line',line}); }
  function locate(slot, explorer) {
    if (sites.has(slot) || world.sites.length >= 10000) return;
    sites.add(slot);
    world.sites.push(slot);
    save();
    for (const ws of players.keys()) {
      if (ws === explorer || players.get(ws).slot === slot) continue;
      const game = gameOf(ws), before = game.state.run;
      engine.sync(game,world);
      const after = game.state.run;
      if (before === after) continue;
      if (before.modData.dong_tu.multiplayer.eventAt !== world.eventAt) {
        publish(ws);
        continue;
      }
      // world.sites đã ghi bền vững. Khi đăng nhập lại, sync phát lại các điểm chưa có trong bản lưu.
      if (after.vungDaMo !== before.vungDaMo) pendingFog.add(ws);
    }
    roster();
  }
  function calendar() {
    clearTimeout(clockTimer);
    const now = Date.now();
    if (world.eventAt <= now) {
      world.eventAt += (1 + Math.floor((now-world.eventAt)/period))*period;
      world.event = pick(world.pool);
      save();
      broadcast({type:'calendar',event:world.event,eventAt:world.eventAt,now});
      for (const ws of players.keys()) {
        const game = gameOf(ws), before = game.state.run;
        engine.sync(game,world);
        if (game.state.run !== before) publish(ws);
      }
    }
    if (players.size) clockTimer = setTimeout(calendar,Math.max(1,world.eventAt-now));
  }
  function store(ws,game,p,{loaded,hold} = {}) {
    const {run,meta} = game.state;
    try {
      const packet = encodeCharacter(game,hold ? undefined : sessions.get(ws));
      if (loaded?.run !== run || loaded.meta !== meta || !sameProfile(loaded.profile,p)) {
        characters.put(run.seed,withFields(packet.full,{profile:p}));
      }
      return packet;
    } catch (error) {
      console.error('Lỗi ghi nhân vật:',error.message);
      ws.close(4011,'Không ghi được nhân vật trên host.');
    }
  }
  // Ký gửi phải bền vững trước khi chốt, nhưng số dư tạm không phải kết quả giao dịch.
  function saveHold(ws,game) {
    return !!store(ws,game,engine.profile(game.state.run),{hold:true});
  }
  function sendSnapshot(ws,game,message,packet = encodeCharacter(game,sessions.get(ws))) {
    pendingFog.delete(ws);
    if (packet.parts) {
      sessions.get(ws).parts = packet.parts;
      message.sections = [...packet.parts.keys()];
    }
    const {summary,realmSummary,realmOpportunityNotice,error} = game.state;
    const data = withFields(packet.wire,{summary,realmSummary,realmOpportunityNotice,error});
    const key = message.type === 'birth' ? 'save' : 'data';
    send(ws,JSON.stringify(message).slice(0,-1) + `,"${key}":` + data + '}');
  }
  function publish(ws,seq) {
    const game = gameOf(ws), r = game.state.run, p = engine.profile(r), me = players.get(ws);
    if (r.ketThuc) {
      board.death(keyOf(ws),r.seed,p);
      sendSnapshot(ws,game,{type:'state',seq});
      leave(ws);
      ws.close(4010,'Kiếp đã kết thúc. Đăng nhập để trùng sinh.');
      return false;
    }
    const packet = store(ws,game,p);
    if (!packet) return false;
    const old = profileOf(ws);
    board.move(ws,p);
    const moved = me.slot !== p.slot;
    if (moved || me.realm !== p.realm || me.xp !== p.xp || me.time !== p.time) {
      Object.assign(me,{slot:p.slot,realm:p.realm,xp:p.xp,time:p.time});
      roster();
    } else if (old.power !== p.power || old.stones !== p.stones) {
      notifyBoard();
    }
    if (moved) { party.move(ws); duel.move(ws); }
    sendSnapshot(ws,game,{type:'state',seq},packet);
    return true;
  }
  function prepare(ws,s) {
    const old = world.records[s.life];
    let data, migrated = false;
    if (s.draft) {
      const d = s.draft;
      data = engine.birth(d,world.id,s.life,spawn);
      const {seed,name,gender,rootRoll,bodyRoll} = d;
      s.birth = {seed,name,gender,rootRoll,bodyRoll};
      delete s.draft;
    } else {
      s.birth = old.birth;
      const loaded = characters.get(old.birth.seed);
      data = engine.upgrade(loaded);
      migrated = data.run.version !== loaded.run.version;
      if (data === loaded) s.loaded = loaded;
      const r = data?.run, tag = r?.modData?.dong_tu?.multiplayer;
      if (!r || r.ketThuc || r.seed !== old.birth.seed || tag?.id !== world.id || tag.playerKey !== s.life || r.nhanVat.ten !== old.birth.name) {
        return ws.close(4011,'Bản lưu trên host không khớp. Báo chủ máy kiểm tra nhan-vat-goc.');
      }
    }
    const game = s.game = engine.create();
    engine.activate(game);
    // prepareRun bỏ cả sự kiện và trận đang chơi nếu thiếu nội dung. Không ghi đè kiếp đó.
    if (data.run.active && !game.env.content.encounters.has(data.run.active.id)) {
      return ws.close(4011,'Host thiếu sự kiện. Kiểm tra game và mod. Đã giữ bản lưu.');
    }
    if (migrated || !data.run.mods?.some(m => m.id === 'dao_lu_tuong_tro')) {
      if (!game.prepareRun(data.run, false, data.meta)) return ws.close(4011,'Không chuyển được kiếp cũ. Đã giữ nguyên bản lưu.');
      delete s.loaded;
    }
    game.store.setState({run:data.run,meta:data.meta});
    engine.sync(game,world);
    s.phase = 'join';
    sendSnapshot(ws,game,{type:'birth',...s.birth,life:s.life});
  }
  async function authorize(ws,s,msg) {
    s.phase = 'authenticating';
    try {
      const account = await authenticate(msg,()=>sessions.get(ws) === s && ws.readyState === 1,s);
      if (!account) return;
      if ([...sessions.values()].some(other=>other.life === account.life)) return ws.close(4007,'Tài khoản đang online.');
      if (s.deviceLogin && msg.proof === undefined) {
        const remaining = rememberDevice(world.accounts[account.name],msg.device,save);
        send(ws,{type:'remembered',remaining});
      }
      Object.assign(s,account);
      const old = world.records[s.life];
      calendar();
      if (old && !old.dead) return prepare(ws,s);
      const user = world.accounts[s.name];
      s.draft = engine.draft(user.draft ?? drawBirth());
      if (!user.draft) saveDraft(s);
      s.phase = 'design';
      send(ws,{type:'design',preview:engine.preview(s.draft),rebirth:!!old?.dead});
    } catch (err) {
      if (s.life) { console.error('Nạp nhân vật:',err.message); return ws.close(4011,'Không nạp được nhân vật máy chủ.'); }
      if (ws.readyState === 1) ws.close(4001,err.message);
    }
  }
  function saveDraft(s) {
    const {seed,name,gender,root,body,rootRoll,bodyRoll} = s.draft;
    world.accounts[s.name].draft = {seed,name,gender,root,bodyId:body.id,rootRoll,bodyRoll};
    save();
  }
  function join(ws,msg) {
    if (players.size >= capacity) return ws.close(4002,'Thế giới đã đầy.');
    const s = sessions.get(ws);
    if (!s) {
      if (msg.type !== 'hello' || msg.protocol !== 9) return ws.close(4003,`Cần giao thức Đồng Tu 9 cho game ${world.version}.`);
      if (msg.version !== world.version) return ws.close(4005,`Máy chủ dùng game ${world.version}. Cần cùng phiên bản game.`);
      if (msg.map !== world.map) return ws.close(4005,`Cần bản đồ gốc ${world.map}. Tắt mod đổi bản đồ rồi tải lại.`);
      if (msg.world && msg.world !== world.id) return ws.close(4005,'Máy chủ đã đổi thế giới. Kiểm tra địa chỉ và nhập lại mật khẩu.');
      const session = {phase:'auth',protect:msg.protect===true,deviceLogin:msg.deviceLogin===true,fogSync:msg.fogSync===true};
      if (msg.stateParts === 1) session.parts = new Map();
      sessions.set(ws,session);
      if (session.protect || session.deviceLogin) session.nonce = crypto.randomUUID();
      if (session.protect) {
        session.phase = 'key';
        return loginKey().then(key => {
          if (sessions.get(ws) !== session) return;
          session.phase = 'auth';
          send(ws,{type:'world',id:world.id,nonce:session.nonce,key});
        }, () => ws.close(4011,'Không thể tạo khóa đăng nhập.'));
      }
      return send(ws,{type:'world',id:world.id,nonce:session.nonce});
    }
    if (s.phase === 'auth' && msg.type === 'auth') return authorize(ws,s,msg);
    if (s.phase === 'design' && msg.type === 'roll' && ['root','body'].includes(msg.field)) {
      const preview = engine.preview(s.draft,msg.field,msg.target);
      if (preview.attempts) saveDraft(s);
      return send(ws,{type:'roll',field:msg.field,preview});
    }
    if (s.phase === 'design' && msg.type === 'create') {
      if (typeof msg.name === 'string') msg.name = msg.name.normalize('NFC').trim().replace(/ +/g,' ');
      if (!text(msg.name,32) || !/^[\p{L}\p{M}][\p{L}\p{M} '’-]*$/u.test(msg.name) || !['nam','nu'].includes(msg.gender)) return ws.close(4007,'Tên hoặc giới tính không hợp lệ.');
      Object.assign(s.draft,{name:msg.name.trim(),gender:msg.gender});
      return prepare(ws,s);
    }
    if (s.phase !== 'join' || msg.type !== 'join') return ws.close(4003,'Sai trình tự đăng nhập.');
    calendar();
    const game = gameOf(ws);
    locate(game.state.run.viTri,ws);
    engine.activate(game);
    engine.sync(game,world);
    const p = engine.profile(game.state.run);
    const packet = store(ws,game,p,{loaded:s.loaded});
    delete s.loaded;
    if (!packet) return;
    delete world.accounts[s.name].draft;
    board.join(ws,s.life,p,s.birth);
    const {name,slot,realm,xp,time} = p, id = ++serial;
    players.set(ws,{id,name,slot,realm,xp,time,ready:false,admin:s.admin});
    const {season,year,spawn,event,eventAt,map,version,veins} = world;
    send(ws,{type:'welcome',id,capacity,now:Date.now(),state:{id:world.id,season,year,spawn,veins,event,eventAt,map,version,income:'market-v1',pvp:true}});
    sendSnapshot(ws,game,{type:'state'},packet);
    trade.join(ws);
    party.join(ws);
    income.receive(ws,{op:'status'});
    send(ws,chat.status());
    calendar();
    roster();
    note(`${name} đã vào thế giới.`);
  }
  function start(ws,me) {
    const group = [...players].filter(([client,p])=>p.ready && engine.ready(gameOf(client).state.run));
    if (!me.ready || group.length<2 || !group.some(([client])=>client===ws)) return send(ws,{type:'line',line:'Cần ít nhất hai người sẵn sàng.'});
    board.begin(group.map(([,p])=>p));
    const veins = [], bonuses = new Map();
    for (const slot of new Set(group.map(([,p])=>p.slot))) {
      bonuses.set(slot,world.veins[slot]||0);
      const level = Math.min(5,bonuses.get(slot)+1);
      world.veins[slot] = level;
      veins.push({slot,level});
    }
    world.year++;
    for (const [client,p] of group) {
      p.ready = false;
      const game = gameOf(client);
      const done = engine.cultivate(game,bonuses.get(p.slot));
      engine.sync(game,world);
      if (publish(client)) board.finish(client,done ? profileOf(client) : undefined);
    }
    // Khi tất cả đã xong, board.finish đã ghi cả điểm, lượt và linh mạch.
    if (board.busy()) save();
    broadcast({type:'round',year:world.year,veins});
    roster();
    note(`Lượt ${world.year} · ${group.map(([,p])=>p.name).join(', ')} cùng nhập định.`);
  }
  function receive(ws,msg) {
    if (ws.bridge) return chat.has(ws) ? chat.receive(ws,msg) : chat.accept(ws,msg);
    const me = players.get(ws);
    if (!me) return join(ws,msg);
    const cosmetic = msg.type === 'act' && msg.name === 'modAction' && Array.isArray(msg.args) && msg.args.length === 3 &&
      msg.args[0] === 'chan_dung' && ['chon','giu'].includes(msg.args[1]);
    if (!cosmetic && ['act','party','trade','ready','start','exit'].includes(msg.type)) {
      income.stop(ws,'Đã dừng để bạn thao tác.');
      if (!duel.busy(ws)) duel.move(ws);
    }
    switch (msg.type) {
      case 'pvp': return duel.receive(ws,msg);
      case 'income': return income.receive(ws,msg);
      case 'exit': return send(ws,{type:'saved'});
      case 'kick': {
        if (!me.admin) return send(ws,{type:'line',line:'Chỉ Admin được mời người chơi ra khỏi phòng.'});
        for (const [client,p] of players) {
          if (p.id !== msg.id || p.admin) continue;
          client.close(4012,'Admin đã mời bạn ra khỏi phòng.');
          return;
        }
        return send(ws,{type:'line',line:'Không thể mời người chơi này ra khỏi phòng.'});
      }
      case 'act': {
        if (!Number.isSafeInteger(msg.seq) || msg.seq !== (sessions.get(ws).seq || 0)+1) return ws.close(4003,'Sai lượt hành động.');
        sessions.get(ws).seq = msg.seq;
        const game = gameOf(ws), before = game.state;
        if (!cosmetic && me.ready) {
          me.ready = false;
          roster();
        }
        if (!cosmetic && (party.fighting(ws) || party.busy(ws) && !party.mission(ws) || trade.busy(ws) || duel.busy(ws))) {
          send(ws,{type:'line',line:'Hoàn tất PvP, giao dịch hoặc trận săn trước.'});
          return sendSnapshot(ws,game,{type:'state',seq:msg.seq});
        }
        engine.act(game,msg.name,msg.args,party.mission(ws));
        // Hai lệnh đã chặn ở host chỉ sửa chân dung: vẫn ghi bền vững và trả lỗi/seq,
        // nhưng không mở đất, đồng bộ thế giới, tính lại hồ sơ hay chạy khung trợ chiến.
        if (cosmetic) {
          if (before.run === game.state.run && before.meta === game.state.meta) {
            return sendSnapshot(ws,game,{type:'state',seq:msg.seq});
          }
          const packet = store(ws,game,profileOf(ws));
          if (packet) sendSnapshot(ws,game,{type:'state',seq:msg.seq},packet);
          return;
        }
        if (!game.state.run.ketThuc) {
          locate(game.state.run.viTri,ws);
          engine.activate(game);
          engine.sync(game,world);
        }
        if (before.run === game.state.run && before.meta === game.state.meta) {
          sendSnapshot(ws,game,{type:'state',seq:msg.seq});
        } else if (!publish(ws,msg.seq)) return;
        party.frame(ws);
        return;
      }
      case 'party': return party.receive(ws,msg);
      case 'trade': return trade.receive(ws,msg);
      case 'board': {
        const packet = board.packet(msg.category);
        if (packet) send(ws,packet);
        return;
      }
      case 'ready':
        me.ready = msg.year === world.year && msg.ready === true && !trade.busy(ws) && !party.busy(ws) && !duel.busy(ws) && engine.ready(gameOf(ws).state.run);
        return roster();
      case 'start': if (msg.year === world.year) start(ws,me); return;
      case 'say':
        if (!text(msg.text,180)) return;
        if (msg.channel === 'global') chat.say(ws,me.name,msg.text.trim());
        else note(`${me.name}: ${msg.text.trim()}`);
        return;
      default: ws.close(4003,'Máy chủ chỉ nhận lệnh chơi, không nhận save hoặc chỉ số.');
    }
  }
  function leave(ws) {
    if (ws.bridge) return chat.leave(ws);
    const player = players.get(ws);
    if (player) {
      income.stop(ws,'',false);
      duel.leave(ws);
      trade.leave(ws);
      party.leave(ws);
      board.leave(ws);
      players.delete(ws);
      pendingFog.delete(ws);
      roster();
      if (!players.size) clearTimeout(clockTimer);
      note(`${player.name} đã rời thế giới.`);
    }
    sessions.delete(ws);
  }
  function safe(v,depth=0) {
    if (depth>12) return false;
    if (typeof v==='number') return Number.isFinite(v) && Math.abs(v)<=Number.MAX_SAFE_INTEGER;
    if (typeof v==='string') return v.length<=1024 && !Object.hasOwn(Object.prototype,v) && v!=='prototype';
    if (v && typeof v==='object') return Object.entries(v).every(([k,x])=>!Object.hasOwn(Object.prototype,k) && k!=='prototype' && safe(x,depth+1));
    return true;
  }
  function message(ws,data) {
    if (ws.readyState !== 1) return;
    const now = Date.now();
    if (!ws.since || now-ws.since>=1000) { ws.count=0; ws.since=now; }
    if (typeof data!=='string' || data.length>maxPacket || ++ws.count>40) return ws.close(4006,'Quá nhiều yêu cầu hoặc sai định dạng.');
    let msg;
    try { msg=JSON.parse(data); } catch { return ws.close(4003); }
    if (!msg || typeof msg.type!=='string' || msg.type==='act' && !safe(msg)) return ws.close(4003);
    try { return receive(ws,msg); }
    catch (error) {
      console.error('Không xử lý được lệnh:',msg.type,error.message);
      ws.close(4003,'Lệnh không hợp lệ hoặc lỗi xử lý. Hãy đăng nhập lại.');
    }
  }
  return {message,leave,start:chat.start,joined:ws=>players.has(ws)||chat.has(ws)};
}
module.exports = { room, originOK, fresh, validWorld, maxPacket };
