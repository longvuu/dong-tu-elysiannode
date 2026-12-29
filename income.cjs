// Một lịch chung, mỗi người tối đa một việc. Không chạy bù khi rời phòng hoặc khởi động lại.
module.exports = function income({ players, send, gameOf, engine, publish, blocked }) {
  const jobs = new Map();
  let timer;
  function packet(ws, job, line) {
    const quote = engine.incomeInfo(gameOf(ws));
    send(ws, { type:'income', running:jobs.has(ws), quote, line,
      rounds:job?.rounds ?? 0, earned:job?.earned ?? 0, elapsed:job?.elapsed ?? 0,
      limit:job?.limit, target:job?.target, reserve:job?.reserve });
  }
  function stop(ws, line, report = true) {
    const job = jobs.get(ws);
    if (!job) return;
    jobs.delete(ws);
    if (!jobs.size) { clearTimeout(timer); timer = undefined; }
    if (report && players.has(ws)) packet(ws, job, line);
  }
  function schedule() {
    if (jobs.size && !timer) timer = setTimeout(tick, 1000);
  }
  function tick() {
    timer = undefined;
    for (const [ws, job] of jobs) {
      if (ws.readyState !== 1 || !players.has(ws)) { stop(ws, '', false); continue; }
      if (blocked(ws)) { stop(ws, 'Đã dừng: đang giao dịch, trợ chiến hoặc chuẩn bị đồng tu.'); continue; }
      const game = gameOf(ws);
      if (game.state.run.viTri !== job.slot) { stop(ws, 'Đã dừng: đã đổi địa điểm.'); continue; }
      const before = game.state.run;
      let result;
      try { result = engine.workIncome(game, job.reserve); }
      catch (error) {
        console.error('Lỗi làm công:', error.message);
        if (game.state.run !== before && !publish(ws)) { stop(ws, '', false); continue; }
        stop(ws, 'Đã dừng vì lỗi xử lý. Kiểm tra nhân vật trước khi tiếp tục.');
        continue;
      }
      if (!result.paid) {
        if (result.elapsed && !publish(ws)) { stop(ws, '', false); continue; }
        stop(ws, result.line);
        continue;
      }
      job.rounds++;
      job.earned += result.paid;
      job.elapsed += result.elapsed;
      if (!publish(ws) || !players.has(ws)) { stop(ws, '', false); continue; }
      if (job.rounds >= job.limit) stop(ws, 'Đã đủ số lượt đã chọn.');
      else if (job.earned >= job.target) stop(ws, 'Đã đạt mục tiêu tiền công.');
      else if (result.line) stop(ws, result.line);
      else packet(ws, job, 'Đang tự làm công trên máy chủ…');
    }
    schedule();
  }
  function receive(ws, msg) {
    if (msg.op === 'status') return packet(ws, jobs.get(ws));
    if (msg.op === 'stop') {
      if (jobs.has(ws)) stop(ws, 'Đã dừng theo yêu cầu.');
      else packet(ws, undefined, 'Chưa bật tự làm công.');
      return;
    }
    if (msg.op !== 'start') return;
    if (jobs.has(ws)) return packet(ws, jobs.get(ws), 'Đang chạy; dừng trước khi đổi kế hoạch.');
    const { limit, target, reserve } = msg;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100 ||
        !Number.isSafeInteger(target) || target < 1 || target > 1e9 ||
        !Number.isInteger(reserve) || reserve < 5 || reserve > 10000) {
      return packet(ws, undefined, 'Cần 1–100 lượt, mục tiêu 1–1.000.000.000 linh thạch, giữ 5–10.000 năm thọ.');
    }
    if (blocked(ws)) return packet(ws, undefined, 'Hãy kết thúc giao dịch, trợ chiến hoặc hủy sẵn sàng đồng tu.');
    const game = gameOf(ws), quote = engine.incomeInfo(game);
    if (quote.reason || quote.remaining - 0.5 < reserve) {
      return packet(ws, undefined, quote.reason || 'Không đủ thọ nguyên để làm một lượt và giữ mức đã chọn.');
    }
    jobs.set(ws, { limit, target, reserve, slot:game.state.run.viTri, rounds:0, earned:0, elapsed:0 });
    packet(ws, jobs.get(ws), 'Đã bắt đầu. Mỗi giây máy chủ xử lý tối đa một lượt.');
    schedule();
  }
  return { receive, stop, busy:ws=>jobs.has(ws) };
};
