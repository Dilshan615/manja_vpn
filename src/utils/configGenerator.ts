import { VpnProfile, AppSettings } from '../types/vpn';

export function generateSingBoxConfig(profile: VpnProfile, settings: AppSettings): any {
  // If user provided a raw sing-box configuration with full root structure
  if (profile.rawConfig && profile.rawConfig.inbounds && profile.rawConfig.outbounds) {
    return profile.rawConfig;
  }

  // 1. Modern sing-box v1.14 DNS configuration
  let remoteServer = '1.1.1.1';
  let remotePort = 443;
  let remotePath = '/dns-query';
  let localServer = '8.8.8.8';
  let localPort = 53;

  if (settings.dnsProvider === 'cloudflare') {
    remoteServer = '1.1.1.1';
    localServer = '1.0.0.1';
  } else if (settings.dnsProvider === 'google') {
    remoteServer = '8.8.8.8';
    localServer = '8.8.4.4';
  } else if (settings.dnsProvider === 'quad9') {
    remoteServer = '9.9.9.9';
    localServer = '149.112.112.112';
  }

  const dnsServers: any[] = [
    {
      tag: 'remote-dns',
      type: 'https',
      server: remoteServer,
      server_port: remotePort,
      path: remotePath,
      detour: 'proxy',
    },
    {
      tag: 'local-dns',
      type: 'udp',
      server: localServer,
      server_port: localPort,
    },
  ];

  // 2. Outbound proxy construction with sing-box v1.14 schema
  let proxyOutbound: any;

  if (profile.rawConfig && profile.rawConfig.type) {
    proxyOutbound = {
      ...profile.rawConfig,
      tag: 'proxy',
    };
  } else if (profile.protocol === 'vless') {
    proxyOutbound = {
      type: 'vless',
      tag: 'proxy',
      server: profile.server,
      server_port: profile.port,
      uuid: profile.uuid || '',
      flow: profile.flow && profile.flow.trim().length > 0 ? profile.flow : undefined,
      network: profile.network || 'tcp',
    };

    if (profile.security === 'reality') {
      proxyOutbound.tls = {
        enabled: true,
        server_name: profile.sni || profile.server,
        utls: {
          enabled: true,
          fingerprint: profile.fp || 'chrome',
        },
        reality: {
          enabled: true,
          public_key: profile.pbk || '',
          short_id: profile.sid || '',
        },
      };
    } else if (profile.security === 'tls') {
      proxyOutbound.tls = {
        enabled: true,
        server_name: profile.sni || profile.server,
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        utls: {
          enabled: true,
          fingerprint: profile.fp || 'chrome',
        },
      };
    }

    if (profile.network === 'ws') {
      proxyOutbound.transport = {
        type: 'ws',
        path: profile.path || '/',
        headers: profile.host ? { Host: profile.host } : undefined,
      };
    } else if (profile.network === 'grpc') {
      proxyOutbound.transport = {
        type: 'grpc',
        service_name: profile.serviceName || '',
      };
    }
  } else if (profile.protocol === 'vmess') {
    proxyOutbound = {
      type: 'vmess',
      tag: 'proxy',
      server: profile.server,
      server_port: profile.port,
      uuid: profile.uuid || '',
      security: 'auto',
    };

    if (profile.security === 'tls') {
      proxyOutbound.tls = {
        enabled: true,
        server_name: profile.sni || profile.server,
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        utls: {
          enabled: true,
          fingerprint: profile.fp || 'chrome',
        },
      };
    }

    if (profile.network === 'ws') {
      proxyOutbound.transport = {
        type: 'ws',
        path: profile.path || '/',
        headers: profile.host ? { Host: profile.host } : undefined,
      };
    }
  } else if (profile.protocol === 'trojan') {
    proxyOutbound = {
      type: 'trojan',
      tag: 'proxy',
      server: profile.server,
      server_port: profile.port,
      password: profile.password || '',
      tls: {
        enabled: true,
        server_name: profile.sni || profile.server,
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        utls: {
          enabled: true,
          fingerprint: profile.fp || 'chrome',
        },
      },
    };

    if (profile.network === 'ws') {
      proxyOutbound.transport = {
        type: 'ws',
        path: profile.path || '/',
        headers: profile.host ? { Host: profile.host } : undefined,
      };
    }
  } else if (profile.protocol === 'shadowsocks') {
    proxyOutbound = {
      type: 'shadowsocks',
      tag: 'proxy',
      server: profile.server,
      server_port: profile.port,
      method: profile.method || '2022-blake3-aes-128-gcm',
      password: profile.password || '',
    };
  } else {
    // Fallback socks5
    proxyOutbound = {
      type: 'socks',
      tag: 'proxy',
      server: profile.server,
      server_port: profile.port,
    };
  }

  // 3. Inbounds based on TUN Mode vs System Proxy Mode (clean sing-box 1.14 syntax)
  const inbounds: any[] = [];

  if (settings.mode === 'tun') {
    inbounds.push({
      type: 'tun',
      tag: 'tun-in',
      interface_name: 'ManjaTun',
      address: ['172.19.0.1/30'],
      auto_route: true,
      strict_route: settings.strictRoute,
      stack: 'mixed',
    });
  }

  // Mixed inbound (SOCKS5/HTTP). Windows System Proxy is safely managed & broadcasted by Rust
  inbounds.push({
    type: 'mixed',
    tag: 'mixed-in',
    listen: '127.0.0.1',
    listen_port: settings.socksPort || 2080,
    set_system_proxy: false,
  });

  // 4. Routing rules (sing-box 1.14 action syntax)
  const routeRules: any[] = [
    {
      action: 'sniff',
    },
    {
      protocol: 'dns',
      action: 'hijack-dns',
    },
    {
      port: 443,
      network: 'udp',
      action: 'reject',
    },
  ];

  // Cloudflare WARP Endpoint & Gemini AI / Google Routing
  const endpoints: any[] = [];
  const geminiDomains = [
    'generativelanguage.googleapis.com',
    'gemini.google.com',
    'ai.google.dev',
    'makersuite.google.com',
    'alkalimakersuite-pa.clients6.google.com',
    'deepmind.google',
    'bard.google.com',
    'antigravity.google.com',
    'antigravity.dev',
    'googleapis.com',
    'google.com',
    'gstatic.com',
    'googleusercontent.com',
  ];

  if (settings.enableWarp) {
    endpoints.push({
      type: 'wireguard',
      tag: 'warp-ep',
      address: ['172.16.0.2/32'],
      private_key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      peers: [
        {
          address: '162.159.192.1',
          port: 2408,
          public_key: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
          allowed_ips: ['0.0.0.0/0'],
        },
      ],
      detour: 'proxy',
    });

    routeRules.push({
      domain_suffix: geminiDomains,
      action: 'route',
      outbound: 'warp-ep',
    });
  } else {
    routeRules.push({
      domain_suffix: geminiDomains,
      action: 'route',
      outbound: 'proxy',
    });
  }

  if (settings.bypassLan) {
    routeRules.push({
      ip_is_private: true,
      action: 'route',
      outbound: 'direct',
    });
  }

  const outbounds: any[] = [
    proxyOutbound,
    {
      type: 'direct',
      tag: 'direct',
    },
    {
      type: 'block',
      tag: 'block',
    },
  ];

  const config: any = {
    log: {
      level: 'debug',
      timestamp: true,
    },
    experimental: {
      clash_api: {
        external_controller: `127.0.0.1:${settings.clashApiPort || 9090}`,
        external_ui: '',
        secret: '',
      },
    },
    dns: {
      servers: dnsServers,
      strategy: 'prefer_ipv4',
    },
    inbounds,
    outbounds,
    endpoints: endpoints.length > 0 ? endpoints : undefined,
    route: {
      default_domain_resolver: 'local-dns',
      rules: routeRules,
      auto_detect_interface: true,
      final: 'proxy',
    },
  };

  return config;
}
