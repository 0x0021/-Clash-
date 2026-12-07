
/**
 * ============================================================
 * DNS Policy Manager
 * ============================================================
 * @name       DNS 私有策略管理
 * @version    1.0.0
 * @author     0x0021
 * @description
 * 为 Mihomo nameserver-policy 追加自定义 DNS 解析策略。
 *
 * 功能：
 * 1. DNS 服务器池集中管理
 * 2. 多域名共享 DNS 服务器
 * 3. 保留原有 DNS 配置
 * 4. 自动合并及去重
 * 5. 支持全局开关
 * 6. 配置结构检查及执行日志
 *
 * 入口：main(config)
 * ============================================================
 */

function main(config) {

  // ==========================================================
  // 01. 基础设置
  // ==========================================================

  const SETTINGS = {
    enabled: true,

    // 是否保留并追加原有 DNS
    append: true,

    // 是否输出调试日志
    debug: true
  };

  // ==========================================================
  // 02. DNS 服务器池
  // ==========================================================

  const DNS_SERVERS = {

    // 一分钱私有 DNS
    private: [
      "https://api-d.dohcore.com:2096/dns-query/b7c9c309-0a70-4316-ad0a-9da514ffffc9#skip-cert-verify=true",
      "https://108.62.161.127:2096/dns-query/b7c9c309-0a70-4316-ad0a-9da514ffffc9#skip-cert-verify=true",
      "https://api-d.cloudflare-lab.com:2096/dns-query/b7c9c309-0a70-4316-ad0a-9da514ffffc9#skip-cert-verify=true",
      "https://123.254.110.187:2096/dns-query/b7c9c309-0a70-4316-ad0a-9da514ffffc9#skip-cert-verify=true"
    ]

  };

  // ==========================================================
  // 03. 域名策略映射
  // ==========================================================

  const DOMAIN_POLICIES = {

    // 一分钱节点域名
    private: [
      "+.quandao.com",
      "+.jiandaoyun.com"
    ]

  };

  // ==========================================================
  // 04. 日志工具
  // ==========================================================

  const log = (...args) => {
    if (SETTINGS.debug) {
      console.log("[DNS Policy]", ...args);
    }
  };

  // ==========================================================
  // 05. 基础检查
  // ==========================================================

  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("[DNS Policy] Invalid config object");
  }

  if (!SETTINGS.enabled) {
    log("功能已关闭，跳过 DNS 注入");
    return config;
  }

  // DNS 配置初始化
  if (!config.dns || typeof config.dns !== "object" || Array.isArray(config.dns)) {
    config.dns = {};
  }

  // nameserver-policy 初始化
  const policyKey = "nameserver-policy";

  if (
    !config.dns[policyKey] ||
    typeof config.dns[policyKey] !== "object" ||
    Array.isArray(config.dns[policyKey])
  ) {
    config.dns[policyKey] = {};
  }

  const policy = config.dns[policyKey];

  // ==========================================================
  // 06. DNS 服务器格式检查
  // ==========================================================

  function validateServers(servers, groupName) {

    if (!Array.isArray(servers)) {
      log("无效 DNS 服务器列表:", groupName);
      return [];
    }

    const valid = [];

    servers.forEach(server => {

      if (typeof server !== "string" || !server.trim()) {
        log("跳过无效 DNS 地址:", server);
        return;
      }

      const value = server.trim();

      if (!/^(https?|tls):\/\//i.test(value)) {
        log("跳过不支持的 DNS 地址:", value);
        return;
      }

      if (!valid.includes(value)) {
        valid.push(value);
      }

    });

    return valid;
  }

  // ==========================================================
  // 07. 域名策略追加
  // ==========================================================

  let addedDomains = 0;
  let addedServers = 0;

  Object.entries(DOMAIN_POLICIES).forEach(([group, domains]) => {

    const servers = validateServers(DNS_SERVERS[group], group);

    if (!servers.length) {
      log("DNS 服务器池为空:", group);
      return;
    }

    if (!Array.isArray(domains)) {
      log("无效域名列表:", group);
      return;
    }

    domains.forEach(domain => {

      if (
        typeof domain !== "string" ||
        !domain.trim() ||
        /[\s/]/.test(domain)
      ) {
        log("跳过无效域名:", domain);
        return;
      }

      domain = domain.trim();

      const existing = policy[domain];

      // 原有 DNS 转换为数组
      const current = existing == null
        ? []
        : Array.isArray(existing)
          ? existing
          : [existing];

      // 合并并去重
      const merged = SETTINGS.append
        ? [...current, ...servers]
        : servers;

      const unique = [
        ...new Set(merged.filter(
          item => typeof item === "string" && item.trim()
        ))
      ];

      const added = unique.length - current.length;

      if (
        !Array.isArray(existing) ||
        unique.length !== current.length ||
        unique.some((item, index) => item !== current[index])
      ) {
        policy[domain] = unique;
        addedDomains++;
        addedServers += Math.max(0, added);
      }

    });

  });

  // ==========================================================
  // 08. 执行结果
  // ==========================================================

  log("执行完成");
  log("处理域名:", addedDomains);
  log("新增 DNS:", addedServers);
  log("策略总数:", Object.keys(policy).length);

  return config;
}
