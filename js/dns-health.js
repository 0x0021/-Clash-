
// DNS Health Monitor v1.0
// AliDNS + Cloudflare DoH
// 无需 HTTPS MITM

const KEY = "dns-health-v1.last";

const resolvers = [
  {
    name: "阿里 DNS",
    url: "https://dns.alidns.com/resolve"
  },
  {
    name: "Cloudflare",
    url: "https://cloudflare-dns.com/dns-query"
  }
];

// 从模块设置读取测试域名
const domains = (
  typeof $argument === "string" && $argument.trim()
    ? $argument
    : "www.baidu.com,openai.com,github.com"
)
.split(",")
.map(x => x.trim())
.filter(x => /^[a-zA-Z0-9.-]+$/.test(x))
.filter(x => x.length <= 253)
.slice(0, 8);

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
    timeout: 8,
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
      ips: [],
      message: ""
    };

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

      if (json.Status === 0) {
        const answers = (json.Answer || [])
          .filter(x => x.type === 1)
          .map(x => x.data);

        if (answers.length > 0) {
          result.status = "OK";
          result.ips = answers.slice(0, 3);
          result.message = "解析成功";
        } else {
          result.message = "无 A 记录";
        }
      } else {
        result.message = "DNS 状态码：" + json.Status;
      }

    } catch (e) {
      result.message = "响应解析失败";
    }

    results.push(result);
    callback();
  });
}

// 依次检测，避免 iOS 上瞬时并发请求过多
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
  const success = results.filter(x => x.status === "OK");
  const failed = results.filter(x => x.status !== "OK");

  const avg = success.length
    ? Math.round(
        success.reduce((sum, x) => sum + x.latency, 0) /
        success.length
      )
    : 0;

  const now = new Date().toLocaleString("zh-CN", {
    hour12: false
  });

  let content = "";

  resolvers.forEach(resolver => {
    const items = results.filter(
      x => x.resolver === resolver.name
    );

    const ok = items.filter(x => x.status === "OK").length;

    content += "\n【" + resolver.name + "】";
    content += "\n可用：" + ok + "/" + items.length;

    items.forEach(x => {
      content += "\n" +
        (x.status === "OK" ? "✓ " : "✗ ") +
        x.domain +
        "  " + x.latency + "ms";

      if (x.ips.length) {
        content += "\n  IP: " + x.ips.join(", ");
      } else {
        content += "\n  " + x.message;
      }
    });

    content += "\n";
  });

  content =
    "检测时间：" + now +
    "\n检测总数：" + results.length +
    "\n成功：" + success.length +
    "  失败：" + failed.length +
    "\n平均耗时：" + avg + "ms\n" +
    content;

  const data = JSON.stringify({
    time: now,
    total: results.length,
    success: success.length,
    failed: failed.length,
    average: avg,
    results: results
  });

  $persistentStore.write(data, KEY);

  const title = failed.length === 0
    ? "DNS 状态正常"
    : success.length === 0
      ? "DNS 检测异常"
      : "DNS 部分异常";

  console.log("DNS 检测完成：" + success.length + "/" + results.length);

  $done({
    title: title,
    content: content
  });
}

if (tasks.length === 0) {
  $done({
    title: "DNS 检测失败",
    content: "没有有效的测试域名，请检查模块设置。"
  });
} else {
  run(0);
}
