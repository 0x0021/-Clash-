# 自用 Clash 脚本

自用 Clash / Mihomo 覆写脚本。脚本走 GitHub raw 托管，模块导入即用。

## 模块

| 模块 / 脚本 | 类型 | 作用 | 导入 |
| --- | --- | --- | --- |
| [dns-health.module](module/dns-health.module) | 模块 | 阿里 / Cloudflare / Google 三家 DoH 解析对比、延迟、结果差异、12 次历史趋势；纯文本增强排版（成功率方块条+分隔线），面板 30 分钟刷新 | [导入到 Clash](https://0x0021.github.io/ClashModule/hako.html?name=dns-panel-v21&url=https%3A%2F%2Fraw.githubusercontent.com%2F0x0021%2F-Clash-%2Frefs%2Fheads%2Fmain%2Fmodule%2Fdns-panel-v21-1796715979.module) |
| [error_pages.module](module/error_pages.module) | 模块 | 4xx / 5xx 响应替换为内嵌中文诊断页；仅用于验证/测试错误页拦截改写，需 HTTPS 解密，默认解密全部 HTTPS 有负面影响，务必收窄主机名 | [导入到 Clash](https://0x0021.github.io/ClashModule/hako.html?name=error_pages&url=https%3A%2F%2Fraw.githubusercontent.com%2F0x0021%2F-Clash-%2Fmain%2Fmodule%2Ferror_pages.module) |
| [traffic-panel.module](module/traffic-panel.module) | 模块 | 实时上下行速率、今日流量、活动连接与流量排行；纯文本增强排版（分隔线+方块进度条），鉴权自适应+失败诊断，面板 10 秒刷新 | [导入到 Clash](https://0x0021.github.io/ClashModule/hako.html?name=traffic-panel-v17&url=https%3A%2F%2Fraw.githubusercontent.com%2F0x0021%2F-Clash-%2Frefs%2Fheads%2Fmain%2Fmodule%2Fpanel-v17-1796714077.module) |
| [append-nameserver-policy.js](append-nameserver-policy.js) | 覆写脚本 | 向 `nameserver-policy` 追加私有 DNS，合并去重，支持开关 |  |

对应脚本在 [`js/`](js/) 目录。

## 用法

模块订阅：

```
https://raw.githubusercontent.com/0x0021/-Clash-/refs/heads/main/module/dns-panel-v21-1796715979.module
https://raw.githubusercontent.com/0x0021/-Clash-/main/module/error_pages.module
https://raw.githubusercontent.com/0x0021/-Clash-/refs/heads/main/module/panel-v17-1796714077.module
```

覆写脚本：放进覆写脚本目录，改 `SETTINGS` / `DNS_SERVERS` / `DOMAIN_POLICIES` 后调用 `main(config)`。

**刷新缓存**：链接统一用 `/main/` 路径——raw 的 CDN 会忽略 `?query`，但**按路径缓存**，`/refs/heads/main/` 和 `/main/` 是两份独立缓存。改了 js 后在模块页长按模块 →「更新」重新导入；若客户端仍缓存旧脚本，把 `script-path` 的文件名加后缀（如 `traffic-panel-v2.js`）换一个新路径即可强制回源。`?v=` 只作版本标记，不保证绕过 CDN。新增模块照此格式追加一行即可。

## 注意

- DNS 诊断测的是外部 DoH 链路，不等于内部 DNS 转发；IP 差异可能是 CDN 调度，不等于污染。
- 错误页模块**仅用于验证和测试拦截并改写错误页**，不是常驻工具。它默认解密全部 HTTPS（`hostname = *`），会带来意想不到的负面影响（兼容性、证书、隐私风险），生产环境务必把「解密主机名」收窄到具体域名；且只拦有 HTTP 响应的 4xx/5xx，DNS 失败、超时、节点不可用拦不到。
- 私有 DoH 地址和凭据在源码里，按需改，别外传。

## License

MIT © 2026 0x0021
