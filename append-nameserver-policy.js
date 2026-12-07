

/**
 * Clash DNS 私有策略追加覆写脚本
 * 功能：
 * 1. 为指定域名追加私有 DoH
 * 2. DNS 服务器统一变量管理
 * 3. 保留原有 nameserver-policy
 * 4. 自动去重，重复执行安全
 */

function main(config) {
  // ==============================
  // 1. 自定义 DNS 服务器
  // ==============================

  const PRIVATE_DNS = [
    "https://api-d.dohcore.com:2096/dns-query/b7c9c309-0a70-4316-ad0a-9da514ffffc9#skip-cert-verify=true",
    "https://108.62.161.127:2096/dns-query/b7c9c309-0a70-4316-ad0a-9da514ffffc9#skip-cert-verify=true",
    "https://api-d.cloudflare-lab.com:2096/dns-query/b7c9c309-0a70-4316-ad0a-9da514ffffc9#skip-cert-verify=true",
    "https://123.254.110.187:2096/dns-query/b7c9c309-0a70-4316-ad0a-9da514ffffc9#skip-cert-verify=true"
  ];

  // ==============================
  // 2. 需要应用私有 DNS 的域名
  // ==============================

  const DOMAIN_POLICY = [
    "+.quandao.com",
    "+.jiandaoyun.com"
  ];

  // ==============================
  // 3. 初始化 DNS 配置
  // ==============================

  if (!config.dns) {
    config.dns = {};
  }

  if (!config.dns["nameserver-policy"]) {
    config.dns["nameserver-policy"] = {};
  }

  const policy = config.dns["nameserver-policy"];

  // ==============================
  // 4. 追加策略并去重
  // ==============================

  DOMAIN_POLICY.forEach(domain => {
    const existing = policy[domain];

    if (!existing) {
      policy[domain] = [...PRIVATE_DNS];
      return;
    }

    const current = Array.isArray(existing)
      ? existing
      : [existing];

    policy[domain] = [
      ...current,
      ...PRIVATE_DNS.filter(server => !current.includes(server))
    ];
  });

  return config;
}
