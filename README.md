# -Clash-

```
┌─────────────────────────────────────────────────────────┐
│  -Clash-  ::  自用 Clash / Mihomo 覆写脚本                │
│  DNS 策略注入  ·  DNS 诊断中心  ·  HTTP 错误诊断页        │
└─────────────────────────────────────────────────────────┘
```

我自己代理配置里跑的几个小工具，顺手放这里。脚本走 GitHub raw 托管，模块直接导入即可用；配置覆写脚本在代理工具的「覆写脚本 / 预处理」阶段调用。

## 目录

```
.
├── append-nameserver-policy.js          # DNS 私有策略管理（配置覆写脚本）
├── js/
│   ├── dns-health.js                    # DNS 诊断中心 v2.0
│   └── clash-error-page-response.js     # HTTP 错误诊断页
├── module/
│   ├── dns-health.module                # DNS 诊断中心模块
│   └── error_pages.module               # 自定义错误页模块
└── LICENSE                              # MIT
```

## 功能

### 01 / DNS 私有策略管理

`append-nameserver-policy.js`，入口 `main(config)`。

- 集中维护 DNS 服务器池（`DNS_SERVERS`）和域名策略映射（`DOMAIN_POLICIES`），多个域名共用一组 DNS。
- 自动初始化 `config.dns["nameserver-policy"]`，与原有规则合并、去重；原有 DNS 默认保留（`append: true`）。
- 校验地址格式，只接受 `http://`、`https://`、`tls://` 开头的 DoH 地址，跳过无效项和无效域名。
- `enabled` 总开关，`debug` 控制 `[DNS Policy]` 执行日志（处理域名数 / 新增 DNS 数 / 策略总数）。
- 源码里的私有 DoH 地址和域名列表是我自己用的，按需改；私人凭据别贴到公开 issue。

### 02 / DNS 诊断中心 v2.0

`module/dns-health.module` + `js/dns-health.js`。

- 用阿里 DNS、Cloudflare、Google DNS 三家 DoH 查询同一批域名的 A 记录，默认：`www.toutiao.com`、`chat.openai.com`、`www.github.com`（最多 3 个，模块参数可改）。
- 输出：逐家延迟与 HTTP / DNS 返回码、A 记录一致性对比、DoH 链路可达性、最近 12 次历史趋势（成功率 / 平均耗时 / 差异累计 / 连续异常次数）。
- 串行请求，6 秒超时，控制 iOS 资源占用；面板每 30 分钟刷新，也可点刷新手动检测。
- 边界：检测的是**外部 DoH 请求链路**，不代表 Mihomo 内部 DNS 转发链路；不同 IP 可能由 CDN 或地域调度造成，结果差异不等于确认污染。

### 03 / 自定义 HTTP 错误页

`module/error_pages.module` + `js/clash-error-page-response.js`。

- `http-response` 脚本，匹配 `^https?://`，把所有 4xx / 5xx 响应替换成内嵌的中文诊断页。
- 页面包含：连接状态、请求目标、故障环节、发生时间、四环节链路追踪、故障归属定位、异常原因、处理建议、常见问题，以及「重试访问 / 复制诊断信息」。
- 页面 HTML 全部内嵌在脚本里，只托管这一个文件；注入的状态码、URL、时间由 `window.CLASH_DIAG` 提供。
- 前提：开启 HTTPS 解密且证书已就绪。模块里 `hostname` 默认是 `*`，建议收窄到实际需要解密的域名，避免全局解密的兼容性和隐私问题。
- 边界：只处理**有 HTTP 响应**的错误。DNS 失败、连接超时、节点不可用没有 HTTP 响应，模块拦不到。

## 用法

模块订阅导入：

```
https://raw.githubusercontent.com/0x0021/-Clash-/refs/heads/main/module/dns-health.module
https://raw.githubusercontent.com/0x0021/-Clash-/refs/heads/main/module/error_pages.module
```

覆写脚本：把 `append-nameserver-policy.js` 放进覆写脚本目录，按需修改 `SETTINGS`、`DNS_SERVERS`、`DOMAIN_POLICIES` 后调用 `main(config)`。

模块引用的是 `main` 分支的 raw 地址，改完脚本记得刷新模块缓存。

## License

MIT © 2026 0x0021
