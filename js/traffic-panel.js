/**
 * Clash Traffic Panel v1.4
 */

const PREFIX = "traffic-panel-v1.";
const STATE_KEY = PREFIX + "state";
const TIMEOUT = 8;
const CONTROLLER = "http://127.0.0.1:9090";
const SECRET = String($argument || "").trim();

function pad2(n) {
  return n < 10 ? "0" + n : String(n);
}

function formatBytes(value) {
  value = Math.max(0, Number(value) || 0);
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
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
    return JSON.parse($persistentStore.read(STATE_KEY) || "{}");
  } catch (e) {
    return {};
  }
}

function finishError(message) {
  $done({ title: "流量统计异常", content: message });
}

const headers = {};
if (SECRET) {
  headers.Authorization = "Bearer " + SECRET;
}

$httpClient.get({
  url: CONTROLLER + "/connections",
  timeout: TIMEOUT,
  headers: headers
}, (error, response, body) => {

  if (error || !response || !body) {
    finishError("控制器连接失败\n" + String(error || "无响应"));
    return;
  }

  const status = response.statusCode || response.status || 0;

  if (status !== 200) {
    finishError(
      "HTTP 状态码：" + status +
      "\n请检查控制器端口和 Secret。"
    );
    return;
  }

  let data;
  try {
    data = JSON.parse(body);
  } catch (e) {
    finishError("控制器返回数据格式异常");
    return;
  }

  const connections = Array.isArray(data.connections)
    ? data.connections
    : [];

  const now = Date.now();
  const d = new Date(now);
  const today = d.getFullYear() + "-" +
    pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  const clock = pad2(d.getHours()) + ":" +
    pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());

  let state = readState();

  if (state.date !== today) {
    state = {
      date: today,
      upload: 0,
      download: 0,
      previous: {},
      lastTime: now
    };
  }

  const previous = state.previous || {};
  const current = {};
  let uploadDelta = 0;
  let downloadDelta = 0;
  const ranking = [];

  connections.forEach(conn => {
    if (!conn.id) return;

    const upload = Math.max(0, Number(conn.upload) || 0);
    const download = Math.max(0, Number(conn.download) || 0);
    const before = previous[conn.id];

    if (before) {
      uploadDelta += Math.max(0, upload - before.upload);
      downloadDelta += Math.max(0, download - before.download);
    } else {
      uploadDelta += upload;
      downloadDelta += download;
    }

    current[conn.id] = { upload: upload, download: download };

    const metadata = conn.metadata || {};
    const host = metadata.host ||
      metadata.destinationIP ||
      metadata.remoteDestination ||
      "未知目标";

    ranking.push({
      host: host,
      upload: upload,
      download: download,
      total: upload + download
    });
  });

  state.upload = (Number(state.upload) || 0) + uploadDelta;
  state.download = (Number(state.download) || 0) + downloadDelta;

  const elapsed = Math.max(
    1,
    (now - (Number(state.lastTime) || now)) / 1000
  );

  const uploadSpeed = uploadDelta / elapsed;
  const downloadSpeed = downloadDelta / elapsed;

  state.previous = current;
  state.lastTime = now;

  $persistentStore.write(JSON.stringify(state), STATE_KEY);

  ranking.sort((a, b) => b.total - a.total);

  let content = "";
  content += "【实时流量】\n";
  content += "↑ 上传：" + formatSpeed(uploadSpeed) + "\n";
  content += "↓ 下载：" + formatSpeed(downloadSpeed) + "\n\n";
  content += "【今日累计】\n";
  content += "↑ 上传：" + formatBytes(state.upload) + "\n";
  content += "↓ 下载：" + formatBytes(state.download) + "\n";
  content += "⇅ 总计：" +
    formatBytes(state.upload + state.download) + "\n\n";
  content += "【连接状态】\n";
  content += "活动连接：" + connections.length + "\n";
  content += "本次采样：" +
    formatBytes(uploadDelta + downloadDelta) + "\n\n";
  content += "【连接流量排行 TOP 10】\n";

  ranking.slice(0, 10).forEach((item, index) => {
    content += (index + 1) + ". " + item.host + "\n";
    content += "   ↑ " + formatBytes(item.upload);
    content += "  ↓ " + formatBytes(item.download) + "\n";
  });

  if (ranking.length === 0) {
    content += "暂无活动连接\n";
  }

  content += "\n统计日期：" + today + "\n更新时间：" + clock;

  $done({
    title: "↑ " + formatSpeed(uploadSpeed) +
      "  ↓ " + formatSpeed(downloadSpeed),
    content: content
  });
});
