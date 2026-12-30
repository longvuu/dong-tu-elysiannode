const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');
const { JSDOM } = require('jsdom');
const dir = path.join(__dirname,'runtime');
module.exports = async function simulation() {
  if (fs.existsSync(path.join(__dirname,'build-runtime.cjs'))) require('./build-runtime.cjs');
  const { window } = new JSDOM('<!doctype html><body></body>', { url:'http://localhost:26880/', pretendToBeVisual:true });
  globalThis.window = window;
  window.dongTuHost = true;
  for (const k of ['document','location','localStorage','sessionStorage','MutationObserver','Element','HTMLElement','HTMLCanvasElement','HTMLImageElement','HTMLInputElement','Image','Node','DOMParser','CustomEvent','Event','getComputedStyle','requestAnimationFrame','cancelAnimationFrame']) globalThis[k] = window[k];
  window.matchMedia = query => ({media:query, matches:false});
  globalThis.matchMedia = window.matchMedia;
  window.__tuTienPatch = globalThis.__tuTienPatch = {};
  const read = url => {
    const file = fileURLToPath(url);
    if (!file.startsWith(dir+path.sep) || !file.endsWith('.json')) throw Error('Ngoài thư mục dữ liệu game.');
    return JSON.parse(fs.readFileSync(file,'utf8'));
  };
  const base = pathToFileURL(dir+path.sep).href;
  // Chỉ cho bộ nạp game đọc dữ liệu cài kèm; không tải tài nguyên mạng.
  globalThis.fetch = async url => ({ok:true,json:async()=>read(url === '/mod/patchable.json' ? base+'patchable.json' : url)});
  const api = await import(base+'game.js');
  const mod = await import(base+'main.js');
  const runtime = await api.start(base,read);
  const { tt } = runtime;
  const { createDuel } = await import(pathToFileURL(path.join(__dirname,'pvp-engine.mjs')).href);
  const saveVersion = tt.core['kernel/state'].SAVE_VERSION;
  if (tt.game.env.world.id !== '1678-fkz91w' || tt.gameVersion !== '0.3.6f' || saveVersion !== 13) throw Error('Cần bản đồ gốc và cấu trúc bản lưu của game 0.3.6f.');
  if (!tt.game.mods.some(m => m.id === 'dao_lu_tuong_tro')) throw Error('Không nạp được nội dung Đa Duyên Đạo Lữ.');
  function upgrade(data) {
    // Game 0.3.6f vẫn dùng save 13 nhưng có sửa dữ liệu cũ ngay trong migrate.
    // Đọc qua bộ nạp gốc trên bản sao tuần tự hóa; lỗi thì giữ nguyên bản lưu của host.
    const { packSave, unpackSave } = tt.core['kernel/save'];
    const migrated = unpackSave(packSave(data.meta,data.run));
    if (!migrated?.run || migrated.run.seed !== data.run.seed || migrated.run.kiep !== data.run.kiep ||
        migrated.run.banDo !== data.run.banDo || migrated.meta.kiep !== data.meta.kiep ||
        migrated.run.version !== saveVersion || migrated.meta.version !== saveVersion) {
      throw Error('Không chuyển được bản lưu nhân vật lên game 0.3.6f.');
    }
    return migrated;
  }
  return { ...mod, ...runtime, upgrade, duel:(host,guest)=>createDuel(tt,host,guest), version: tt.gameVersion, map: tt.game.env.world.id };
};
