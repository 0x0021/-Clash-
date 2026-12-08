
// DNS Diagnostic Center v2.0
// AliDNS + Cloudflare + Google DNS
// 功能：解析对比、DoH 链路诊断、历史趋势

const HISTORY_KEY = "dns-diagnostic-center.history";
const HISTORY_LIMIT = 12;
const REQUEST_TIMEOUT = 6;

const resolvers = [
  {
    name: "阿里 DNS",
    url: "https://dns.alidns.com/resolve"
  },
  {
    name: "Cloudflare",
    url: "https://cloudflare-dns.com/dns-query"
  },
  {
    name: "Google DNS",
    url: "https://dns.google/resolve"
  }
];

// 读取三个测试域名
const domains = (
  typeof $argument === "string" && $argument.trim()
    ? $argument
    : "www.toutiao.com,chat.openai.com,www.github.com"
)
.split(",")
.map(x => x.trim().toLowerCase())
.filter(x =>
  x.length <= 253 &&
  /^[a-z0-9.-]+$/.test(x) &&
  !x.startsWith(".") &&
  !x.endsWith(".") &&
  !x.includes("..")
)
.slice(0, 3);

const results = [];
const tasks = [];

resolvers.forEach(resolver => {
  domains.forEach(domain => {
    tasks.push({
      resolver: resolver,
      domain: domain
    });
  });
});

function testDNS(task, callback) {
  const start = Date.now();

  const url = task.resolver.url +
    "?name=" + encodeURIComponent(task.domain) +
    "&type=A";

  $httpClient.get({
    url: url,
    timeout: REQUEST_TIMEOUT,
    headers: {
      "Accept": "application/dns-json"
    }
  }, (error, response, body) => {

    const elapsed = Date.now() - start;

    const result = {
      resolver: task.resolver.name,
      domain: task.domain,
      latency: elapsed,
      status: "FAIL",
      httpStatus: 0,
      dnsStatus: null,
      ips: [],
      message: ""
    };

    if (response) {
      result.httpStatus =
        response.statusCode || response.status || 0;
    }

    if (error || !response || !body) {
      result.message = error
        ? String(error)
        : "请求无响应";

      results.push(result);
      callback();
      return;
    }

    try {
      const json = JSON.parse(body);

      result.dnsStatus = json.Status;

      if (json.Status === 0) {
        const answers = (json.Answer || [])
          .filter(x => Number(x.type) === 1)
          .map(x => x.data)
          .filter(Boolean);

        result.ips = Array.from(new Set(answers)).sort();

        if (result.ips.length > 0) {
          result.status = "OK";
          result.message = "解析成功";
        } else {
          result.message = "无 A 记录";
        }
      } else {
        result.message = "DNS 返回码：" + json.Status;
      }

    } catch (e) {
      result.message = "响应格式异常";
    }

    results.push(result);
    callback();
  });
}

// 串行请求，控制 iOS 资源占用
function run(index) {
  if (index >= tasks.length) {
    finish();
    return;
  }

  testDNS(tasks[index], () => {
    run(index + 1);
  });
}

function finish() {
  const now = new Date().toISOString();

  const success = results.filter(x => x.status === "OK");
  const failed = results.filter(x => x.status !== "OK");

  const average = success.length
    ? Math.round(
        success.reduce((sum, x) => sum + x.latency, 0) /
        success.length
      )
    : 0;

  // 按域名比较三个 DNS 的 A 记录
  const comparisons = domains.map(domain => {
    const items = results.filter(x => x.domain === domain);
    const valid = items.filter(x => x.status === "OK");

    const signatures = Array.from(new Set(
      valid.map(x => x.ips.join(","))
    ));

    let status = "待确认";

    if (valid.length === 0) {
      status = "全部解析失败";
    } else if (valid.length === 1) {
      status = "缺少对照";
    } else if (signatures.length === 1 && valid.length === 3) {
      status = "结果一致";
    } else if (signatures.length > 1) {
      status = "结果存在差异";
    } else {
      status = "部分服务不可用";
    }

    return {
      domain: domain,
      status: status,
      valid: valid.length,
      total: items.length,
      signatures: signatures.length
    };
  });

  const divergenceCount = comparisons.filter(
    x => x.status === "结果存在差异"
  ).length;

  // 读取历史
  let history = [];

  try {
    const saved = $persistentStore.read(HISTORY_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        history = parsed;
      }
    }
  } catch (e) {
    history = [];
  }

  const snapshot = {
    time: now,
    total: results.length,
    success: success.length,
    failed: failed.length,
    average: average,
    divergence: divergenceCount
  };

  history.push(snapshot);
  history = history.slice(-HISTORY_LIMIT);

  $persistentStore.write(
    JSON.stringify(history),
    HISTORY_KEY
  );

  // 历史统计
  const historySuccess = history.reduce(
    (sum, x) => sum + x.success, 0
  );

  const historyTotal = history.reduce(
    (sum, x) => sum + x.total, 0
  );

  const historyRate = historyTotal
    ? Math.round(historySuccess / historyTotal * 100)
    : 0;

  const historyAvg = history.length
    ? Math.round(
        history.reduce((sum, x) => sum + x.average, 0) /
        history.length
      )
    : 0;

  const historyDivergence = history.reduce(
    (sum, x) => sum + x.divergence, 0
  );

  // 连续异常次数
  let consecutiveFailures = 0;

  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].failed > 0) {
      consecutiveFailures++;
    } else {
      break;
    }
  }

  // 面板内容
  let content = "";

  content += "【总体状态】\n";
  content += "检测时间：" + now.replace("T", " ").slice(0, 19) + "\n";
  content += "检测总数：" + results.length + "\n";
  content += "成功：" + success.length +
    "  失败：" + failed.length + "\n";
  content += "平均响应：" + average + "ms\n";
  content += "结果差异域名：" + divergenceCount + "\n\n";

  content += "【DNS 服务对比】\n";

  resolvers.forEach(resolver => {
    const items = results.filter(
      x => x.resolver === resolver.name
    );

    const ok = items.filter(x => x.status === "OK").length;

    content += resolver.name + "：" + ok + "/" + items.length + "\n";

    items.forEach(x => {
      content +=
        (x.status === "OK" ? "✓ " : "✗ ") +
        x.domain + "  " + x.latency + "ms\n";

      content += "  HTTP：" +
        (x.httpStatus || "无响应") +
        "  DNS：" +
        (x.dnsStatus === null ? "-" : x.dnsStatus) +
        "\n";

      if (x.ips.length) {
        content += "  IP：" + x.ips.join(", ") + "\n";
      } else {
        content += "  " + x.message + "\n";
      }
    });

    content += "\n";
  });

  content += "【解析结果对比】\n";

  comparisons.forEach(x => {
    content += x.domain + "\n";
    content += "  " + x.status +
      "（可用 " + x.valid + "/" + x.total + "）\n";
  });

  content += "\n【DoH 链路诊断】\n";

  resolvers.forEach(resolver => {
    const items = results.filter(
      x => x.resolver === resolver.name
    );

    const reachable = items.filter(
      x => x.httpStatus >= 200 && x.httpStatus < 300
    ).length;

    const dnsOK = items.filter(
      x => x.status === "OK"
    ).length;

    content += resolver.name +
      "：HTTP 可达 " + reachable + "/" + items.length +
      "，DNS 成功 " + dnsOK + "/" + items.length + "\n";
  });

  content += "\n说明：检测的是外部 DoH 请求链路，";
  content += "不代表 Mihomo 内部 DNS 转发链路。\n";
  content += "不同 IP 可能由 CDN 或地域调度造成，";
  content += "结果差异不等于确认污染。\n\n";

  content += "【历史趋势】\n";
  content += "保存记录：" + history.length + "/" + HISTORY_LIMIT + "\n";
  content += "历史成功率：" + historyRate + "%\n";
  content += "历史平均耗时：" + historyAvg + "ms\n";
  content += "历史差异累计：" + historyDivergence + "\n";
  content += "连续异常次数：" + consecutiveFailures + "\n";

  history.forEach((x, i) => {
    const time = x.time.replace("T", " ").slice(5, 16);
    content +=
      "\n" + (i + 1) + ". " + time +
      "  " + x.success + "/" + x.total +
      "  " + x.average + "ms" +
      "  差异 " + x.divergence;
  });

  let title = "DNS 诊断正常";

  if (success.length === 0) {
    title = "DNS 诊断异常";
  } else if (failed.length > 0 || divergenceCount > 0) {
    title = "DNS 存在异常或差异";
  }

  console.log(
    "DNS诊断完成：" +
    success.length + "/" + results.length
  );

  $done({
    title: title,
    content: content
  });
}

if (tasks.length === 0) {
  $done({
    title: "DNS 诊断失败",
    content: "没有有效的测试域名，请检查模块设置。"
  });
} else {
  run(0);
}
