/**
 * Clash Traffic Panel v1.5
 * 面板脚本：任何异常都通过 $done 显示在面板上，不依赖 console。
 */

(function () {
  var finished = false;

  function finish(title, content) {
    if (finished) return;
    finished = true;
    $done({ title: title, content: content });
  }

  function fail(msg) {
    finish("流量统计异常", msg);
  }

  // 兜底：5 秒内没拿到结果就显示原因，避免笼统的「刷新失败」
  if (typeof setTimeout === "function") {
    setTimeout(function () {
      finish("流量统计超时", "HTTP 回调 5 秒内未返回。\n请确认 Clash External Controller 已开启，且 127.0.0.1:9090 可访问。");
    }, 5000);
  }

  var arg = (typeof $argument === "undefined" || $argument === null)
    ? ""
    : String($argument);
  var SECRET = arg.trim();

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatBytes(value) {
    value = Math.max(0, Number(value) || 0);
    var units = ["B", "KB", "MB", "GB", "TB"];
    var i = 0;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i++;
    }
    return (i === 0 ? value.toFixed(0) : value.toFixed(2)) + " " + units[i];
  }

  function formatSpeed(value) {
    return formatBytes(value) + "/s";
  }

  function readState() {
    try {
      if (typeof $persistentStore === "undefined") return {};
      return JSON.parse($persistentStore.read("traffic-panel-v1.state") || "{}");
    } catch (e) {
      return {};
    }
  }

  function writeState(state) {
    try {
      if (typeof $persistentStore !== "undefined") {
        $persistentStore.write(JSON.stringify(state), "traffic-panel-v1.state");
      }
    } catch (e) {}
  }

  if (typeof $httpClient === "undefined" ||
      typeof $httpClient.get !== "function") {
    fail("当前客户端不提供 $httpClient.get 接口，无法读取控制器。");
    return;
  }

  try {
    var opts = {
      url: "http://127.0.0.1:9090/connections",
      timeout: 5
    };
    if (SECRET) {
      opts.headers = { Authorization: "Bearer " + SECRET };
    }

    $httpClient.get(opts, function (error, response, body) {
      try {
        if (error || !response || !body) {
          fail("控制器连接失败\n" + String(error || "无响应"));
          return;
        }

        var status = response.statusCode || response.status || 0;
        if (status !== 200) {
          fail("HTTP 状态码：" + status + "\n请检查控制器端口和 Secret。");
          return;
        }

        var data;
        try {
          data = JSON.parse(body);
        } catch (e) {
          fail("控制器返回数据格式异常\n" + String(e));
          return;
        }

        var connections = Array.isArray(data.connections) ? data.connections : [];
        var now = Date.now();
        var d = new Date(now);
        var today = d.getFullYear() + "-" +
          pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
        var clock = pad2(d.getHours()) + ":" +
          pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());

        var state = readState();
        if (state.date !== today) {
          state = { date: today, upload: 0, download: 0, previous: {}, lastTime: now };
        }

        var previous = state.previous || {};
        var current = {};
        var uploadDelta = 0;
        var downloadDelta = 0;
        var ranking = [];

        connections.forEach(function (conn) {
          if (!conn.id) return;
          var upload = Math.max(0, Number(conn.upload) || 0);
          var download = Math.max(0, Number(conn.download) || 0);
          var before = previous[conn.id];

          if (before) {
            uploadDelta += Math.max(0, upload - before.upload);
            downloadDelta += Math.max(0, download - before.download);
          } else {
            uploadDelta += upload;
            downloadDelta += download;
          }

          current[conn.id] = { upload: upload, download: download };
          var metadata = conn.metadata || {};
          var host = metadata.host || metadata.destinationIP ||
            metadata.remoteDestination || "未知目标";
          ranking.push({ host: host, upload: upload, download: download, total: upload + download });
        });

        state.upload = (Number(state.upload) || 0) + uploadDelta;
        state.download = (Number(state.download) || 0) + downloadDelta;
        var elapsed = Math.max(1, (now - (Number(state.lastTime) || now)) / 1000);
        var uploadSpeed = uploadDelta / elapsed;
        var downloadSpeed = downloadDelta / elapsed;
        state.previous = current;
        state.lastTime = now;
        writeState(state);

        ranking.sort(function (a, b) { return b.total - a.total; });

        var content = "";
        content += "【实时流量】\n";
        content += "↑ 上传：" + formatSpeed(uploadSpeed) + "\n";
        content += "↓ 下载：" + formatSpeed(downloadSpeed) + "\n\n";
        content += "【今日累计】\n";
        content += "↑ 上传：" + formatBytes(state.upload) + "\n";
        content += "↓ 下载：" + formatBytes(state.download) + "\n";
        content += "⇅ 总计：" + formatBytes(state.upload + state.download) + "\n\n";
        content += "【连接状态】\n";
        content += "活动连接：" + connections.length + "\n";
        content += "本次采样：" + formatBytes(uploadDelta + downloadDelta) + "\n\n";
        content += "【连接流量排行 TOP 10】\n";

        ranking.slice(0, 10).forEach(function (item, index) {
          content += (index + 1) + ". " + item.host + "\n";
          content += "   ↑ " + formatBytes(item.upload);
          content += "  ↓ " + formatBytes(item.download) + "\n";
        });
        if (ranking.length === 0) content += "暂无活动连接\n";
        content += "\n统计日期：" + today + "\n更新时间：" + clock;

        finish("↑ " + formatSpeed(uploadSpeed) + "  ↓ " + formatSpeed(downloadSpeed), content);
      } catch (e) {
        fail("脚本执行出错：" + String(e && e.message ? e.message : e));
      }
    });
  } catch (e) {
    fail("请求异常：" + String(e && e.message ? e.message : e));
  }
})();
