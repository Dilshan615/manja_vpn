import { VpnProfile, AppSettings } from '../types/vpn';

function isIpLiteral(host: string): boolean {
  if (!host) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  return host.includes(':');
}

export function generateSingBoxConfig(profile: VpnProfile, settings: AppSettings): any {
  // If user provided a raw sing-box configuration with full root structure
  if (profile.rawConfig && profile.rawConfig.inbounds && profile.rawConfig.outbounds) {
    return profile.rawConfig;
  }

  const socksPort = settings.socksPort || 2080;
  const clashApiPort = settings.clashApiPort || 9090;

  // 1. Leak-free sing-box v1.14 DNS configuration
  let remoteServer = '1.1.1.1';
  let localServer = '1.1.1.1';

  if (settings.dnsProvider === 'google') {
    remoteServer = '8.8.8.8';
    localServer = '8.8.8.8';
  } else if (settings.dnsProvider === 'quad9') {
    remoteServer = '9.9.9.9';
    localServer = '1.1.1.1';
  }

  const dnsServers: any[] = [
    {
      tag: 'remote-dns',
      type: 'https',
      server: remoteServer,
      server_port: 443,
      path: '/dns-query',
      detour: 'proxy',
    },
    {
      tag: 'local-dns',
      type: 'udp',
      server: localServer,
      server_port: 53,
    },
  ];

  const dnsRules: any[] = [
    {
      domain: ['localhost'],
      domain_suffix: ['.local', '.internal', '.localhost'],
      server: 'local-dns',
    },
  ];
  if (profile.server && !isIpLiteral(profile.server)) {
    dnsRules.push({
      domain: [profile.server],
      server: 'local-dns',
    });
  }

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
      packet_encoding: 'xudp',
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
      proxyOutbound.tcp_fast_open = true;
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
      proxyOutbound.tcp_fast_open = true;
    } else {
      proxyOutbound.tcp_fast_open = true;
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
      packet_encoding: 'xudp',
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
    proxyOutbound = {
      type: 'socks',
      tag: 'proxy',
      server: profile.server,
      server_port: profile.port,
    };
  }

  const activePreset =
    settings.preset ||
    (settings.enableWarp
      ? 'ai_unlock'
      : settings.mode === 'tun' && settings.strictRoute
      ? 'full_tun'
      : 'all_mode');
  const isDownloadingMode = activePreset === 'downloading';
  const isAllMode = activePreset === 'all_mode';
  const isFullGamingTun = activePreset === 'full_tun';

  // High-Speed Downloading tuning: force TCP Fast Open & optional sing-mux high-concurrency multiplexing
  if (isDownloadingMode && proxyOutbound) {
    proxyOutbound.tcp_fast_open = true;
    const isVisionFlow = Boolean(profile.flow && profile.flow.toLowerCase().includes('vision'));
    if ((settings.enableMultiplex || profile.rawConfig?.multiplex?.enabled) && !isVisionFlow) {
      proxyOutbound.multiplex = {
        enabled: true,
        protocol: 'h2mux',
        max_connections: 8,
        min_streams: 4,
        padding: false,
      };
    }
  }

  // 3. Inbounds:
  // - All Mode / Normal Using: Wintun TUN (auto_route: true, strict_route: false) for Browsers + Discord WebRTC/Screen Share + WhatsApp UDP
  // - Full PC & Gaming: Pure Direct TUN (auto_route: true, strict_route: true) for lowest ping & competitive gaming
  // - High-Speed Downloading: High-throughput TUN (mtu: 1500, auto_route: true, strict_route: false, 5m UDP session keepalive)
  // - AI & Work Unlock: Mixed HTTP/SOCKS5 system proxy (127.0.0.1:2080)
  const inbounds: any[] = [];

  if (settings.mode === 'tun' || isAllMode || isFullGamingTun || isDownloadingMode) {
    const useStrictRoute = isFullGamingTun ? true : Boolean(settings.strictRoute && !isAllMode && !isDownloadingMode);
    const tunInbound: any = {
      type: 'tun',
      tag: 'tun-in',
      interface_name: 'ManjaTun',
      address: ['172.19.0.1/30', 'fdfe:dcba:9876::1/126'],
      mtu: 1500,
      auto_route: true,
      strict_route: useStrictRoute,
      stack: 'system',
      endpoint_independent_nat: true,
    };
    if (isAllMode || isDownloadingMode) {
      tunInbound.udp_timeout = '5m';
    }
    inbounds.push(tunInbound);
  } else {
    inbounds.push({
      type: 'mixed',
      tag: 'mixed-in',
      listen: '127.0.0.1',
      listen_port: socksPort,
      set_system_proxy: settings.mode === 'system_proxy',
      tcp_fast_open: true,
    });
  }

  // 4. Routing rules: Loopback bypass + Dual-Stack Cloudflare WARP IPv6 ensures
  // Antigravity IDE and Google AI services route seamlessly to Singapore edge nodes.
  const routeRules: any[] = [
    {
      action: 'sniff',
    },
    {
      protocol: 'dns',
      action: 'hijack-dns',
    },
    {
      port: 53,
      action: 'hijack-dns',
    },
    // Allow UDP/443 (WebRTC STUN/TURN & QUIC/HTTP3) in All Mode and High-Speed Downloading;
    // reject UDP/443 in AI & Gaming modes to enforce clean TCP SNI / XTLS splicing.
    ...(!isAllMode && !isDownloadingMode
      ? [
          {
            port: 443,
            network: 'udp',
            action: 'reject',
          },
        ]
      : []),
    // Server Egress Bypass: Prevent physical VPS connection from looping through TUN/proxy
    ...(profile.server
      ? [
        isIpLiteral(profile.server)
          ? {
            ip_cidr: [profile.server.includes(':') ? `${profile.server}/128` : `${profile.server}/32`],
            action: 'route',
            outbound: 'direct',
          }
          : {
            domain: [profile.server],
            action: 'route',
            outbound: 'direct',
          },
      ]
      : []),
    // Loopback & Localhost Bypass: Prevents Antigravity IDE local IPC & language servers from proxy looping
    {
      domain: ['localhost'],
      domain_suffix: ['.local', '.internal', '.localhost'],
      action: 'route',
      outbound: 'direct',
    },
    {
      ip_cidr: [
        '127.0.0.0/8',
        '::1/128',
        '10.0.0.0/8',
        '172.16.0.0/12',
        '192.168.0.0/16',
        '169.254.0.0/16',
        'fc00::/7',
        'fe80::/10',
      ],
      action: 'route',
      outbound: 'direct',
    },
  ];

  const googleAndGeminiDomains = [
    'gemini.google.com',
    'aistudio.google.com',
    'notebooklm.google.com',
    'makersuite.google.com',
    'ai.google.dev',
    'generativelanguage.googleapis.com',
    'alkalimakersuite-pa.clients6.google.com',
    'proactivebackend-pa.googleapis.com',
    'cloudcode-pa.googleapis.com',
    'daily-cloudcode-pa.sandbox.googleapis.com',
    'developerprofiles.google.com',
    'waa-pa.clients6.google.com',
    'ogads-pa.clients6.google.com',
    'signaler-pa.clients6.google.com',
    'accounts.google.com',
    'myaccount.google.com',
    'ogs.google.com',
    'play.google.com',
    'apis.google.com',
    'googleapis.com',
    'google.com',
    'gstatic.com',
    'googleusercontent.com',
    'cloud.google.com',
    'googlevideo.com',
    'ggpht.com',
    '1e100.net',
    'g.co',
    'antigravity.dev',
    'antigravity.app',
    'antigravity.google',
    'antigravity.cloud',
    'antigravity',
  ];

  const extraAiDomains = [
    'openai.com',
    'chatgpt.com',
    'oaistatic.com',
    'oaiusercontent.com',
    'claude.ai',
    'anthropic.com',
    'perplexity.ai',
    'copilot.microsoft.com',
    'huggingface.co',
    'cursor.sh',
    'cursor.com',
  ];

  // Pure Direct routing for All Mode, Full PC & Gaming, and High-Speed Downloading (WARP only in AI & Work Unlock)
  const isWarpActive = activePreset === 'ai_unlock' && settings.enableWarp && settings.mode !== 'tun';

  const warpDomains = isWarpActive
    ? [...googleAndGeminiDomains, ...extraAiDomains]
    : [];

  const endpoints: any[] = [];

  if (isWarpActive && warpDomains.length > 0) {
    endpoints.push({
      type: 'wireguard',
      tag: 'warp-ep',
      address: ['172.16.0.2/32', '2606:4700:110::2/128'],
      mtu: 1420,
      private_key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      peers: [
        {
          address: '162.159.192.1',
          port: 2408,
          public_key: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
          allowed_ips: ['0.0.0.0/0', '::/0'],
          persistent_keepalive_interval: 20,
          reserved: 'AAAA',
        },
      ],
      detour: 'proxy',
    });

    routeRules.push({
      domain_suffix: warpDomains,
      domain_keyword: ['google', 'gemini', 'antigravity', 'aistudio', 'cloudcode'],
      action: 'resolve',
      server: 'remote-dns',
      strategy: 'prefer_ipv6',
    });

    routeRules.push({
      domain_suffix: warpDomains,
      domain_keyword: ['google', 'gemini', 'antigravity', 'aistudio', 'cloudcode'],
      action: 'route',
      outbound: 'warp-ep',
    });
  }

  if (settings.bypassLan !== false) {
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
  ];

  const config: any = {
    log: {
      level: 'error',
      timestamp: true,
    },
    experimental: {
      clash_api: {
        external_controller: `127.0.0.1:${clashApiPort}`,
        external_ui: '',
        secret: '',
      },
    },
    dns: {
      servers: dnsServers,
      rules: dnsRules.length > 0 ? dnsRules : undefined,
      final: 'remote-dns',
      strategy: 'ipv4_only',
      ...(isDownloadingMode
        ? {
            cache_capacity: 8192,
            disable_cache: false,
            disable_expire: false,
          }
        : {}),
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
