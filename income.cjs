// Một lệnh game gốc mỗi giây; không chạy bù offline, không tạo thêm tiền.
const capability = 'market-v1';
const defaults = {limit:5,target:1000,reserve:100,capital:60,batch:20,buyYears:3,sellYears:5,lifeReserve:15,minProfit:20};
const ranges = {limit:[1,100],target:[1,1e9],reserve:[0,1e9],capital:[1,100],batch:[1,99],buyYears:[0,30],sellYears:[0,60],lifeReserve:[5,10000],minProfit:[1,500]};
module.exports = function income({ players, send, gameOf, engine, publish, blocked }) {
  const jobs = new Map(), quotes = new Map();
  let timer, quoteTimer;
  function packet(ws, job, line) {
    send(ws, {type:'income',capability,running:jobs.has(ws),quote:job?.quote || engine.incomeInfo(gameOf(ws),job || defaults),line,
      rounds:job?.rounds ?? 0,earned:job?.earned ?? 0,elapsed:job?.elapsed ?? 0,phase:job?.phase,cargo:job?.cargo,
      limit:job?.limit,target:job?.target,reserve:job?.reserve,route:job?.route});
  }
  function cancelQuote(ws) {
    const quote = quotes.get(ws);
    quotes.delete(ws);
    if (!quotes.size) { clearTimeout(quoteTimer); quoteTimer = undefined; }
    return quote;
  }
  function quoteTick() {
    quoteTimer = undefined;
    // Một tiệm mỗi nhịp cho toàn host, không quét đồng loạt mọi người trong cùng callback.
    const entry = quotes.entries().next().value;
    if (!entry) return;
    const [ws,request] = entry;
    quotes.delete(ws);
    if (ws.readyState === 1 && players.has(ws)) {
      const game = gameOf(ws);
      if (game.state.run === request.expected) {
        try {
          request.quote = engine.incomeInfo(game,request.cfg);
          packet(ws,{...request.cfg,quote:request.quote});
          if (request.quote.pending) quotes.set(ws,request);
        } catch (error) {
          console.error('Lỗi báo giá:',error.message);
          packet(ws,{quote:{reason:'Không đọc được giá chợ. Hãy thử lại sau khi kiểm tra nhân vật.',budget:0,remaining:0}});
        }
      }
    }
    scheduleQuotes();
  }
  function scheduleQuotes() { if (quotes.size && !quoteTimer) quoteTimer = setTimeout(quoteTick,50); }
  function stop(ws, line, report = true) {
    cancelQuote(ws);
    const job = jobs.get(ws);
    if (!job) return;
    jobs.delete(ws);
    if (!jobs.size) { clearTimeout(timer); timer = undefined; }
    if (report && players.has(ws)) packet(ws,job,line + (job.cargo?.left ? ` Còn ${job.cargo.left} ${job.cargo.item} đã mua trong túi; không tự bán sau khi dừng.` : ''));
  }
  function schedule() { if (jobs.size && !timer) timer = setTimeout(tick,50); }
  function tick() {
    timer = undefined;
    for (const [ws,job] of jobs) {
      if (ws.readyState !== 1 || !players.has(ws)) { stop(ws,'',false); continue; }
      if (blocked(ws)) { stop(ws,'Đã dừng: đang giao dịch, trợ chiến, tỷ thí hoặc chuẩn bị đồng tu.'); continue; }
      if (job.nextActionAt>Date.now()) continue;
      const game = gameOf(ws), before = game.state.run;
      if (before !== job.expected) { stop(ws,'Đã dừng vì nhân vật có thao tác hoặc thay đổi khác.'); continue; }
      let line;
      try { line = engine.incomeStep(game,job); }
      catch (error) { console.error('Lỗi buôn bán:',error.message); line = 'Đã dừng vì lỗi xử lý. Hàng và tiền thực tế được giữ lại; kiểm tra túi trước khi bật lại.'; }
      finally {
        const after = game.state.run;
        job.elapsed += after.nam-before.nam;
        job.expected = after;
        if (after !== before) job.nextActionAt = Date.now()+1000;
        // Kể cả lỗi ném SAU mua/bán, phải lưu run mới trước mọi gói kết quả. Không rollback tiền/hàng.
        if (after !== before && (!publish(ws) || !players.has(ws))) { stop(ws,'',false); }
      }
      if (!jobs.has(ws)) continue;
      if (line) stop(ws,line);
      else if (job.rounds>=job.limit) stop(ws,'Đã đủ số chuyến đã chọn.');
      else if (job.earned>=job.target) stop(ws,'Đã đạt mục tiêu lãi giao dịch.');
      else packet(ws,job,'Đang buôn bán trên máy chủ; mỗi giây tối đa một thao tác game.');
      // Luân phiên một người mỗi callback: không cộng dồn lát quét của cả phòng trên main thread.
      if (jobs.has(ws)) { jobs.delete(ws); jobs.set(ws,job); }
      break;
    }
    schedule();
  }
  function receive(ws,msg) {
    if (msg.op === 'status') {
      if (jobs.has(ws)) return packet(ws,jobs.get(ws));
      const cfg = {...defaults};
      for (const [key,[min,max]] of Object.entries(ranges)) {
        if (msg[key] === undefined) continue;
        if (!Number.isSafeInteger(msg[key]) || msg[key]<min || msg[key]>max) return packet(ws,undefined,'Thông số báo giá không hợp lệ.');
        cfg[key] = msg[key];
      }
      const game = gameOf(ws), quote = engine.incomeInfo(game,cfg);
      cancelQuote(ws);
      if (quote.pending) { quotes.set(ws,{cfg,quote,expected:game.state.run}); scheduleQuotes(); }
      return packet(ws,{...cfg,quote});
    }
    if (msg.op === 'stop') {
      if (jobs.has(ws)) stop(ws,'Đã dừng theo yêu cầu.');
      else {
        const request = cancelQuote(ws);
        packet(ws,request && {...request.cfg,quote:request.quote},request ? 'Đã dừng quét báo giá.' : 'Chưa bật tự buôn bán.');
      }
      return;
    }
    if (msg.op !== 'start') return;
    if (jobs.has(ws)) return packet(ws,jobs.get(ws),'Đang chạy; dừng trước khi đổi kế hoạch.');
    const cfg = {};
    for (const [key,[min,max]] of Object.entries(ranges)) {
      const value = msg[key];
      if (!Number.isSafeInteger(value) || value<min || value>max) return packet(ws,undefined,'Thông số buôn bán không hợp lệ. Hãy dùng bảng kế hoạch mới và cập nhật host.');
      cfg[key] = value;
    }
    if (blocked(ws)) return packet(ws,undefined,'Hãy kết thúc giao dịch, trợ chiến, tỷ thí hoặc hủy sẵn sàng đồng tu.');
    cancelQuote(ws);
    const game = gameOf(ws), quote = engine.incomeInfo(game,cfg);
    if (quote.reason && !quote.pending) return packet(ws,{...cfg,quote},quote.reason);
    const job = {...cfg,quote,route:quote.route,phase:quote.pending ? 'plan' : 'toBuy',rounds:0,earned:0,elapsed:0,expected:game.state.run};
    jobs.set(ws,job);
    packet(ws,job,'Đã bắt đầu chuyến buôn. Không chạy offline; gặp sự kiện sẽ dừng để bạn xử lý.');
    schedule();
  }
  return {receive,stop,busy:ws=>jobs.has(ws)};
};
