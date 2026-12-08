/**
 * Clash Traffic Panel v1.6 - 鉴权自适应诊断版
 * 依次尝试多种鉴权写法，找到可用即正常显示；全部失败把每次状态码与响应写进面板。
 * 任何异常都通过 $done 显示，不依赖 console。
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

  // 依次尝试的鉴权变体（覆盖「空 secret 但被自动注入头」的情况）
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

      var content = "";
      content += "【实时流量】\n↑ " + fmt(us) + "/s　↓ " + fmt(ds) + "/s\n\n";
      content += "【今日累计】\n↑ " + fmt(st.upload) + "　↓ " + fmt(st.download) + "　共 " + fmt(st.upload + st.download) + "\n\n";
      content += "活动连接：" + connections.length + "　鉴权：" + method + "\n";
      content += "【连接流量 TOP 10】\n";
      rank.slice(0, 10).forEach(function (x, i) {
        content += (i + 1) + ". " + x.host + " ↑" + fmt(x.upload) + " ↓" + fmt(x.download) + "\n";
      });
      if (!rank.length) content += "暂无活动连接\n";
      content += "\n" + today + " " + clock;
      finish("↑" + fmt(us) + "/s ↓" + fmt(ds) + "/s", content);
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
        "或控制器实际 Secret 与你贴的配置不一致。请确认客户端正在使用的配置，" +
        "并把真实 Secret 填到模块「控制器密钥」里。");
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
