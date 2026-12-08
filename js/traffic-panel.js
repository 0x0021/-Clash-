/**
 * Clash Traffic Panel v1.7 - 纯文本增强排版版
 * Clash 面板 content 只支持纯文本（官方示例也是 \n 拼字符串），不支持 Markdown / HTML。
 * 本版用 Unicode 分隔线 + 方块进度条 + 对齐排版，在纯文本里做出「面板感」。
 * 保留 v1.6 的鉴权自适应与全部异常兜底；不依赖 console / locale / $argument 存在。
 */

(function () {
  var finished = false;

  function finish(title, content) {
    if (finished) return;
    finished = true;
    $done({ title: title, content: content });
  }

  var arg = (typeof $argument === "undefined" || $argument === null)
    ? ""
    : String($argument).trim();

  var variants = [
    { name: "无鉴权头", headers: {} },
    { name: "显式空头", headers: { Authorization: "" } }
  ];
  if (arg) {
    variants.push({ name: "Bearer+密钥", headers: { Authorization: "Bearer " + arg } });
    variants.push({ name: "裸密钥", headers: { Authorization: arg } });
  }

  var trace = [];
  var current = 0;

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function fmt(v) {
    v = Math.max(0, Number(v) || 0);
    var units = ["B", "KB", "MB", "GB", "TB"], i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (i === 0 ? v.toFixed(0) : v.toFixed(2)) + " " + units[i];
  }

  // 10 格进度条：满格 = 1 MB/s（速率），或最大值（连接排行）
  function bar(ratio) {
    var n = Math.round(Math.max(0, Math.min(1, Number(ratio) || 0)) * 10);
    var s = "";
    for (var i = 0; i < 10; i++) s += (i < n ? "█" : "░");
    return s;
  }

  var LINE = "━━━━━━━━━━━━━━━━━━━━";

  function renderPanel(body, method) {
    try {
      var data = JSON.parse(body);
      var connections = Array.isArray(data.connections) ? data.connections : [];
      var now = Date.now(), d = new Date(now);
      var today = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
      var clock = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
      var st = {};
      try {
        if (typeof $persistentStore !== "undefined")
          st = JSON.parse($persistentStore.read("traffic-panel-v1.state") || "{}");
      } catch (e) { st = {}; }
      if (st.date !== today) st = { date: today, upload: 0, download: 0, previous: {}, lastTime: now };

      var prev = st.previous || {}, cur = {}, ud = 0, dd = 0, rank = [];
      connections.forEach(function (c) {
        if (!c.id) return;
        var u = Math.max(0, Number(c.upload) || 0), dn = Math.max(0, Number(c.download) || 0);
        var b = prev[c.id];
        if (b) { ud += Math.max(0, u - b.upload); dd += Math.max(0, dn - b.download); }
        else { ud += u; dd += dn; }
        cur[c.id] = { upload: u, download: dn };
        var m = c.metadata || {};
        rank.push({ host: m.host || m.destinationIP || m.remoteDestination || "未知目标", total: u + dn, upload: u, download: dn });
      });
      st.upload = (Number(st.upload) || 0) + ud;
      st.download = (Number(st.download) || 0) + dd;
      var elapsed = Math.max(1, (now - (Number(st.lastTime) || now)) / 1000);
      var us = ud / elapsed, ds = dd / elapsed;
      st.previous = cur; st.lastTime = now;
      try { if (typeof $persistentStore !== "undefined") $persistentStore.write(JSON.stringify(st), "traffic-panel-v1.state"); } catch (e) {}
      rank.sort(function (a, b) { return b.total - a.total; });

      var MB = 1024 * 1024;
      var c = "";
      c += LINE + "\n";
      c += "  ↑ " + fmt(us) + "/s   ↓ " + fmt(ds) + "/s\n";
      c += LINE + "\n\n";

      c += "【实时速率】\n";
      c += "↑ 上传  " + fmt(us) + "/s  " + bar(us / MB) + "\n";
      c += "↓ 下载  " + fmt(ds) + "/s  " + bar(ds / MB) + "\n\n";

      c += "【今日累计】\n";
      c += "↑ " + fmt(st.upload) + "   ↓ " + fmt(st.download) + "\n";
      c += "⇅ 合计 " + fmt(st.upload + st.download) + "\n\n";

      c += "【连接状态】\n";
      c += "活动 " + connections.length + "  ·  鉴权 " + method + "\n\n";

      c += "【流量 TOP 10】\n";
      var max = rank.length ? (rank[0].total || 1) : 1;
      rank.slice(0, 10).forEach(function (x, i) {
        c += (i + 1) + ". " + x.host + "\n";
        c += "   " + bar(x.total / max) + "  ↑" + fmt(x.upload) + " ↓" + fmt(x.download) + "\n";
      });
      if (!rank.length) c += "暂无活动连接\n";

      c += "\n" + LINE + "\n" + today + " " + clock + "  ·  v1.7";
      finish("↑" + fmt(us) + "/s ↓" + fmt(ds) + "/s", c);
    } catch (e) {
      fail("渲染出错：" + String(e && e.message ? e.message : e));
    }
  }

  function fail(msg) {
    finish("流量统计异常", msg + "\n\n诊断记录：\n" + trace.join("\n"));
  }

  function tryNext() {
    if (current >= variants.length) {
      finish("控制器鉴权全部失败",
        "逐次结果：\n" + trace.join("\n") +
        "\n\n提示：配置 secret 为空却返回 401，通常是客户端自动附加了鉴权头，" +
        "或控制器实际 Secret 与配置不一致。请把真实 Secret 填到模块「控制器密钥」里。");
      return;
    }
    var v = variants[current++];
    var opts = { url: "http://127.0.0.1:9090/connections", timeout: 5, headers: v.headers };
    try {
      $httpClient.get(opts, function (error, response, body) {
        var status = response ? (response.statusCode || response.status || 0) : 0;
        var brief = body ? String(body).replace(/\s+/g, " ").slice(0, 60) : "";
        trace.push(v.name + " → HTTP " + status + (brief ? " | " + brief : ""));
        if (!error && status === 200 && body) {
          renderPanel(body, v.name);
        } else {
          tryNext();
        }
      });
    } catch (e) {
      trace.push(v.name + " → 异常 " + String(e && e.message ? e.message : e));
      tryNext();
    }
  }

  if (typeof $httpClient === "undefined" || typeof $httpClient.get !== "function") {
    fail("当前客户端不提供 $httpClient.get 接口。");
    return;
  }

  tryNext();
})();
