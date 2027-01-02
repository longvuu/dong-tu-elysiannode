const { WebSocketServer, WebSocket } = require('ws');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { room, fresh, originOK, validWorld, maxPacket } = require('./room.cjs');
const port = Number(process.env.DT_PORT || process.env.SERVER_PORT || process.env.PORT || 26880);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Cổng DT_PORT không hợp lệ.');
const dir = process.env.DT_DATA || __dirname;
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'the-gioi-goc.json');
const backup = file + '.bak';
function write(target, data) {
  fs.writeFileSync(target + '.tmp', data, { flush: true, mode: 0o600 });
  fs.renameSync(target + '.tmp', target);
}
function load() {
  for (const source of [file, file + '.tmp', backup]) {
    if (!fs.existsSync(source)) continue;
    const data = fs.readFileSync(source, 'utf8');
    let state;
    try { state = JSON.parse(data); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
    if (!validWorld(state)) continue;
    if (source !== file) {
      if (fs.existsSync(file)) fs.renameSync(file, file + '.broken-' + Date.now());
      write(file, data);
      console.warn('Đã phục hồi thế giới từ', source);
    }
    return state;
  }
  if ([file, file + '.tmp', backup].some(f => fs.existsSync(f))) throw Error('Không đọc được dữ liệu. Dừng để tránh ghi đè thế giới.');
  return fresh();
}
const world = load();
let pending;
function save(soft) {
  if (soft) {
    pending ??= setTimeout(() => save(), 5000);
    return;
  }
  clearTimeout(pending);
  pending = undefined;
  const json = JSON.stringify(world);
  write(file, json);
  write(backup, json);
}
function shutdown() {
  if (pending) save();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
// Giữ khóa liên server cũ, không đưa vào bản sao lưu thế giới.
const config = path.join(dir, 'ma-the-gioi-goc.json');
if (!fs.existsSync(config)) write(config, JSON.stringify({ bridge: randomBytes(10).toString('hex').toUpperCase() }));
const { bridge } = JSON.parse(fs.readFileSync(config, 'utf8'));
const hub = process.env.DT_HUB?.trim();
const folder = path.join(dir, 'nhan-vat-goc');
fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
const characterFile = seed => path.join(folder, seed.slice(4) + '.json');
const characters = {
  get(seed) { return JSON.parse(fs.readFileSync(characterFile(seed), 'utf8')); },
  put(seed, json) { write(characterFile(seed), json); },
};
// Bản sao tải từ cloud chứa cả các kiếp; không thay thế tiến trình mới hơn đã có trên host.
if (world.characters) {
  for (const { birth, hosted, dead } of Object.values(world.records)) if (hosted && !dead && !fs.existsSync(characterFile(birth.seed))) {
    const data = world.characters[birth.seed];
    if (data?.run?.seed !== birth.seed) throw Error('Thiếu nhân vật trong bản sao cloud.');
    characters.put(birth.seed, JSON.stringify(data));
  }
  delete world.characters;
  save();
}
async function start() {
const engine = await require('./simulation.cjs')();
if (['0.3.5','0.3.5l','0.3.6','0.3.6a','0.3.6b','0.3.6c','0.3.6d','0.3.6e','0.3.6f','0.3.6g','0.3.6h','0.3.7','0.3.7a','0.3.7b','0.3.7c','0.3.7d','0.3.7e'].includes(world.version) && engine.version === '0.3.7f' && world.map === engine.map) {
  // Giữ một bản nguyên vẹn, độc lập với .bak được cập nhật sau mỗi lần lưu.
  const snapshot = fs.mkdtempSync(path.join(dir,`truoc-${engine.version}-`));
  fs.copyFileSync(file,path.join(snapshot,path.basename(file)));
  fs.cpSync(folder,path.join(snapshot,path.basename(folder)),{recursive:true});
  console.log('Đã sao lưu thế giới',world.version,'tại',snapshot);
  const mods = engine.tt.mods.map(m => m.id).sort().join(', ');
  for (const record of Object.values(world.records)) {
    if (record.profile.mods === 'dong_tu, linh_dien_quan_gia') record.profile.mods = mods;
  }
  world.version = engine.version;
}
const game = room({ world, save, characters, engine, chatOptions: {
  WebSocket, name: process.env.DT_NAME?.trim() || `Thiên giới ${port}`,
  address: hub && (hub.startsWith('wss://') ? hub : `ws://${hub}`),
  key: process.env.DT_KEY?.trim().toUpperCase(), secret: bridge,
} });
save();
const tls = fs.existsSync(path.join(dir, 'fullchain.pem')) || fs.existsSync(path.join(dir, 'privkey.pem'));
const listener = tls ? require('node:https').createServer({
  cert: fs.readFileSync(path.join(dir, 'fullchain.pem')),
  key: fs.readFileSync(path.join(dir, 'privkey.pem')),
}) : require('node:http').createServer();
listener.on('request', (_, res) => { res.writeHead(426); res.end('Dong Tu WebSocket'); });
const server = new WebSocketServer({
  server: listener, maxPayload: maxPacket,
  // Nén các bản lưu lớn, không giữ từ điển giữa các gói và không nén lệnh nhỏ.
  perMessageDeflate: {
    threshold: 1024, zlibDeflateOptions: { level: 1 },
    serverNoContextTakeover: true, clientNoContextTakeover: true,
  },
  verifyClient: ({ origin }) => originOK(origin),
});
server.on('listening', () => {
  console.log(`ĐỒNG TU ${require('./package.json').version} · Game ${world.version} · Bản đồ ${world.map} · Lượt ${world.year}`);
  console.log(`Đang nghe ${tls ? 'WSS' : 'WS'} tại 0.0.0.0:${port}`);
  if (process.env.SERVER_PORT || process.env.PORT) {
    console.log('Dùng tên miền và cổng trong Network. Nếu không có TLS, cần proxy WSS trước khi chia sẻ qua Internet.');
    return;
  }
  for (const net of Object.values(os.networkInterfaces()).flat()) {
    if (net.family === 'IPv4' && !net.internal) console.log(`Máy chủ: ${tls ? 'wss://' : ''}${net.address}:${port}`);
  }
  console.log('Giữ cửa sổ này mở. Chỉ dùng WS trên mạng tin cậy, dùng WSS qua Internet.');
});
listener.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? `Cổng ${port} đang bận. Chỉ mở một máy chủ trong mỗi thư mục.` : error.message);
  process.exit(1);
});
listener.listen(port, '0.0.0.0', game.start);
server.on('connection', (ws, req) => {
  ws.bridge = !req.headers.origin;
  ws.alive = true;
  const deadline = setTimeout(() => { if (!game.joined(ws)) ws.close(4008,'Hết thời gian tạo nhân vật. Đăng nhập lại.'); }, 900000);
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => ws.terminate());
  ws.on('message', (data, binary) => game.message(ws, binary ? data : data.toString()));
  ws.on('close', () => { clearTimeout(deadline); game.leave(ws); });
});
setInterval(() => {
  for (const ws of server.clients) {
    if (!ws.alive) ws.terminate();
    else { ws.alive = false; ws.ping(); }
  }
}, 15000).unref();
}
start().catch(error => { console.error(error.stack); process.exit(1); });
