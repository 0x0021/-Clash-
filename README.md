# 自用 Clash 脚本

自用 Clash / Mihomo 覆写脚本。脚本走 GitHub raw 托管，模块导入即用。

## 模块

| 模块 / 脚本 | 类型 | 作用 | 导入 |
| --- | --- | --- | --- |
| [dns-health.module](module/dns-health.module) | 模块 | 阿里 / Cloudflare / Google 三家 DoH 解析对比、延迟、结果差异、12 次历史趋势；面板 30 分钟刷新 | [导入到 Clash](https://0x0021.github.io/ClashModule/hako.html?name=dns-health&url=https%3A%2F%2Fraw.githubusercontent.com%2F0x0021%2F-Clash-%2Fmain%2Fmodule%2Fdns-health.module) |
| [error_pages.module](module/error_pages.module) | 模块 | 4xx / 5xx 响应替换为内嵌中文诊断页；需 HTTPS 解密 | [导入到 Clash](https://0x0021.github.io/ClashModule/hako.html?name=error_pages&url=https%3A%2F%2Fraw.githubusercontent.com%2F0x0021%2F-Clash-%2Fmain%2Fmodule%2Ferror_pages.module) |
| [traffic-panel.module](module/traffic-panel.module) | 模块 | 实时上下行速率、今日流量、活动连接与流量排行；需填控制器 Secret，面板 10 秒刷新 | [导入到 Clash](https://0x0021.github.io/ClashModule/hako.html?name=traffic-panel&url=https%3A%2F%2Fraw.githubusercontent.com%2F0x0021%2F-Clash-%2Fmain%2Fmodule%2Ftraffic-panel.module) |
| [append-nameserver-policy.js](append-nameserver-policy.js) | 覆写脚本 | 向 `nameserver-policy` 追加私有 DNS，合并去重，支持开关 |  |

对应脚本在 [`js/`](js/) 目录。

## 用法

模块订阅：

```
https://raw.githubusercontent.com/0x0021/-Clash-/refs/heads/main/module/dns-health.module
https://raw.githubusercontent.com/0x0021/-Clash-/refs/heads/main/module/error_pages.module
https://raw.githubusercontent.com/0x0021/-Clash-/refs/heads/main/module/traffic-panel.module
```

覆写脚本：放进覆写脚本目录，改 `SETTINGS` / `DNS_SERVERS` / `DOMAIN_POLICIES` 后调用 `main(config)`。改完脚本记得刷新模块缓存。

## 注意

- DNS 诊断测的是外部 DoH 链路，不等于内部 DNS 转发；IP 差异可能是 CDN 调度，不等于污染。
- 错误页只拦有 HTTP 响应的 4xx/5xx；DNS 失败、超时、节点不可用拦不到。`hostname` 默认 `*`，建议收窄。
- 私有 DoH 地址和凭据在源码里，按需改，别外传。

## License

MIT © 2026 0x0021
