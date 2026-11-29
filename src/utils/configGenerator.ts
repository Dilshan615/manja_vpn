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

  const socksPort = settings.localSocksPort || settings.socksPort || 10808;
  const httpPort = settings.localHttpPort || settings.httpPort || 10809;
  const clashApiPort = settings.clashApiPort || 9090;

  const isWarpMode =
    settings.preset === 'warp_mode' ||
    (settings.preset !== 'normal_mode' && Boolean(settings.enableWarp));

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
      tag: 'direct-dns',
      type: 'udp',
      server: localServer,
      server_port: 53,
    },
  ];

  const speedtestDomains = [
    'speedtest.net',
    '.speedtest.net',
    'ooklaserver.net',
    '.ooklaserver.net',
    'speedtestcustom.com',
    '.speedtestcustom.com',
    'cdnst.net',
    '.cdnst.net',
    'ookla.com',
    '.ookla.com',
    'fast.com',
    '.fast.com',
  ];

  const dnsRules: any[] = [
    {
      domain: ['localhost'],
      domain_suffix: ['.local', '.internal', '.localhost'],
      server: 'direct-dns',
    },
    {
      domain_suffix: speedtestDomains,
      domain_keyword: ['speedtest', 'ookla'],
      server: 'direct-dns',
    },
  ];
  if (profile.server && !isIpLiteral(profile.server)) {
    dnsRules.push({
      domain: [profile.server],
      server: 'direct-dns',
    });
  }

  // 2. Outbound proxy construction with sing-box v1.14 schema (Full 3X-UI ISP SNI / Host / ALPN / Transport support)
  let proxyOutbound: any;
  const effectiveSni = (profile.sni && profile.sni.trim()) || (profile.host && profile.host.trim()) || profile.server;
  const effectiveHost = (profile.host && profile.host.trim()) || (profile.sni && profile.sni.trim()) || '';
  const effectiveAlpn =
    Array.isArray(profile.alpn) && profile.alpn.length > 0 ? profile.alpn : undefined;

  const applyTransport = (outbound: any) => {
    const net = (profile.network || 'tcp').toLowerCase();
    if (net === 'ws') {
      const cleanPath = (profile.path || '/').split('?ed=')[0] || '/';
      const edMatch = (profile.path || '').match(/[?&]ed=(\d+)/);
      outbound.transport = {
        type: 'ws',
        path: cleanPath,
        headers: effectiveHost ? { Host: effectiveHost } : undefined,
        ...(edMatch
          ? {
              max_early_data: parseInt(edMatch[1], 10),
              early_data_header_name: 'Sec-WebSocket-Protocol',
            }
          : {}),
      };
    } else if (net === 'grpc') {
      outbound.transport = {
        type: 'grpc',
        service_name: profile.serviceName || profile.path || '',
      };
    } else if (net === 'httpupgrade') {
      outbound.transport = {
        type: 'httpupgrade',
        path: profile.path || '/',
        host: effectiveHost || undefined,
      };
    } else if (net === 'http' || net === 'h2' || (net === 'tcp' && profile.headerType === 'http')) {
      outbound.transport = {
        type: 'http',
        host: effectiveHost ? effectiveHost.split(',').map((h) => h.trim()).filter(Boolean) : undefined,
        path: profile.path || '/',
      };
    }
  };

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
      tcp_fast_open: true,
    };

    if (profile.security === 'reality') {
      proxyOutbound.tls = {
        enabled: true,
        server_name: effectiveSni,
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
        server_name: effectiveSni,
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        alpn: effectiveAlpn,
        utls: {
          enabled: true,
          fingerprint: profile.fp || 'chrome',
        },
      };
    }

    applyTransport(proxyOutbound);
  } else if (profile.protocol === 'vmess') {
    proxyOutbound = {
      type: 'vmess',
      tag: 'proxy',
      server: profile.server,
      server_port: profile.port,
      uuid: profile.uuid || '',
      security: 'auto',
      packet_encoding: 'xudp',
      tcp_fast_open: true,
    };

    if (profile.security === 'tls') {
      proxyOutbound.tls = {
        enabled: true,
        server_name: effectiveSni,
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        alpn: effectiveAlpn,
        utls: {
          enabled: true,
          fingerprint: profile.fp || 'chrome',
        },
      };
    }

    applyTransport(proxyOutbound);
  } else if (profile.protocol === 'trojan') {
    proxyOutbound = {
      type: 'trojan',
      tag: 'proxy',
      server: profile.server,
      server_port: profile.port,
      password: profile.password || '',
      tcp_fast_open: true,
    };

    if (profile.security !== 'none') {
      proxyOutbound.tls = {
        enabled: true,
        server_name: effectiveSni,
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        alpn: effectiveAlpn,
        utls: {
          enabled: true,
          fingerprint: profile.fp || 'chrome',
        },
      };
    }

    applyTransport(proxyOutbound);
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

  // Maximum Speed Tuning: Always enforce TCP Fast Open + optional sing-mux high-concurrency multiplexing
  if (proxyOutbound) {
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
  // Both Normal Mode and Cloudflare WARP Mode enable Wintun Kernel TUN (ManjaTun, auto_route: true)
  // AND Local Mixed HTTP/SOCKS5 System Proxy (127.0.0.1:2080).
  // Having Wintun TUN active in Cloudflare WARP Mode is CRITICAL for Antigravity IDE:
  // Antigravity's native Go/Rust/gRPC language-server binaries open direct TCP/443 sockets that ignore
  // Windows WinINet System Proxy; Wintun TUN intercepts those sockets at the kernel level, sniffs TLS SNI,
  // and routes them through Cloudflare WARP while 127.0.0.1 loopback IPC remains bypassed.
  const inbounds: any[] = [
    ...(settings.mode !== 'system_proxy'
      ? [
          {
            type: 'tun',
            tag: 'tun-in',
            interface_name: 'ManjaTun',
            address: ['172.19.0.1/30', 'fdfe:dcba:9876::1/126'],
            mtu: isWarpMode ? 1280 : 1500,
            auto_route: true,
            strict_route: false,
            stack: 'system',
            endpoint_independent_nat: true,
            udp_timeout: '5m',
          },
        ]
      : []),
    {
      type: 'mixed',
      tag: 'mixed-in',
      listen: settings.allowLanConnections ? '0.0.0.0' : '127.0.0.1',
      listen_port: socksPort,
      set_system_proxy: settings.systemProxyMode !== false,
      tcp_fast_open: true,
    },
    ...(httpPort && httpPort !== socksPort
      ? [
          {
            type: 'http',
            tag: 'http-in',
            listen: settings.allowLanConnections ? '0.0.0.0' : '127.0.0.1',
            listen_port: httpPort,
            tcp_fast_open: true,
          },
        ]
      : []),
  ];

  // 4. Routing rules: Loopback & private IP bypass FIRST + Dual-Stack Cloudflare WARP IPv6 ensures
  // Antigravity IDE and Google AI services route seamlessly to Singapore edge nodes without local IPC loops.
  const routeRules: any[] = [
    // 4a. Loopback, Localhost & Private LAN Bypass FIRST: Prevents Antigravity IDE local IPC & language servers from proxy looping
    {
      ip_cidr: ['127.0.0.0/8', '::1/128'],
      action: 'route',
      outbound: 'direct',
    },
    {
      ip_is_private: true,
      action: 'route',
      outbound: 'direct',
    },
    {
      domain: ['localhost'],
      domain_suffix: ['.local', '.internal', '.localhost'],
      action: 'route',
      outbound: 'direct',
    },
    // 4b. Server Egress Bypass: Prevent physical VPS connection from looping through TUN/proxy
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
    // 4c. Protocol Sniffing & DNS Hijack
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
    // 4d. Ookla Speedtest Direct Routing Override: Bypass proxy tunnel and route directly via physical network interface
    {
      domain_suffix: speedtestDomains,
      domain_keyword: ['speedtest', 'ookla'],
      action: 'route',
      outbound: 'direct',
    },
    // 4e. Reject UDP/443 (QUIC) on all Google, Gemini (1.5/2.0/2.5/3.0 Flash, Pro, Live, Argon), and AI endpoints
    // to force instantaneous TCP/HTTP2 gRPC & WebSocket fallback and eliminate context deadline exceeded / handshake timeouts.
    {
      port: 443,
      network: 'udp',
      domain_suffix: [
        '.googleapis.com',
        '.google.com',
        '.gstatic.com',
        '.googleusercontent.com',
        '.antigravity.dev',
        '.antigravity.google',
        '.deepmind.google',
        '.ai.google.dev',
        '.openai.com',
        '.chatgpt.com',
        '.claude.ai',
        '.anthropic.com',
      ],
      action: 'reject',
    },
    ...(isWarpMode
      ? [
          {
            port: 443,
            network: 'udp',
            action: 'reject',
          },
          {
            ip_version: 6,
            action: 'reject',
          },
        ]
      : []),
  ];

  const googleAndGeminiDomains = [
    'gemini.google.com',
    'aistudio.google.com',
    'notebooklm.google.com',
    'makersuite.google.com',
    'ai.google.dev',
    'alkalimakersuite-pa.clients6.google.com',
    'generativelanguage.googleapis.com',
    'proactivebackend-pa.googleapis.com',
    'robinfrontend-pa.googleapis.com',
    'bard.google.com',
    'jules.google.com',
    'labs.google',
    'aisandbox-pa.googleapis.com',
    'aiplatform.googleapis.com',
    'us-central1-aiplatform.googleapis.com',
    'discoveryengine.googleapis.com',
    'speech.googleapis.com',
    'texttospeech.googleapis.com',
    'cloudcode-pa.googleapis.com',
    'daily-cloudcode-pa.googleapis.com',
    'daily-cloudcode-pa.sandbox.googleapis.com',
    'autopush-cloudcode-pa.sandbox.googleapis.com',
    'staging-cloudcode-pa.sandbox.googleapis.com',
    'cloudaicompanion.googleapis.com',
    'codeassist-pa.googleapis.com',
    'idx.google.com',
    'idx.dev',
    'firebase.google.com',
    'firebaseinstallations.googleapis.com',
    'securetoken.googleapis.com',
    'identitytoolkit.googleapis.com',
    'oauth2.googleapis.com',
    'www.googleapis.com',
    'content-cloudaicompanion.googleapis.com',
    'developerprofiles.google.com',
    'developerprofiles-pa.googleapis.com',
    'waa-pa.clients6.google.com',
    'ogads-pa.clients6.google.com',
    'signaler-pa.clients6.google.com',
    'accounts.google.com',
    'myaccount.google.com',
    'ogs.google.com',
    'play.google.com',
    'apis.google.com',
    'clients6.google.com',
    'clients4.google.com',
    'clients2.google.com',
    'clients1.google.com',
    'googleapis.com',
    '.googleapis.com',
    'google.com',
    '.google.com',
    'gstatic.com',
    '.gstatic.com',
    'googleusercontent.com',
    '.googleusercontent.com',
    'cloud.google.com',
    '.cloud.google.com',
    'googlevideo.com',
    'ggpht.com',
    '1e100.net',
    'g.co',
    'withgoogle.com',
    'antigravity.dev',
    '.antigravity.dev',
    'antigravity.app',
    '.antigravity.app',
    'antigravity.google',
    '.antigravity.google',
    'antigravity.cloud',
    '.antigravity.cloud',
    'antigravity.com',
    '.antigravity.com',
    'antigravity.ai',
    '.antigravity.ai',
    'antigravity.io',
    '.antigravity.io',
    'deepmind.com',
    'deepmind.google',
  ];

  const warpDomainRegex = [
    '(^|\\.)antigravity(\\.[a-z0-9-]+)+$',
    '(^|\\.)(googleapis|google|gstatic|googleusercontent)\\.com$',
    '(^|\\.)cloud\\.google\\.com$',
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
    'codeium.com',
    'windsurf.com',
  ];

  // Google API & CloudCode IPv4/IPv6 CIDR blocks (catches direct IP gRPC connections made by Antigravity IDE language_server)
  const googleApiIpCidrs = [
    '142.250.0.0/15',
    '172.217.0.0/16',
    '172.253.0.0/16',
    '216.58.192.0/19',
    '74.125.0.0/16',
    '108.177.0.0/17',
    '64.233.160.0/19',
    '209.85.128.0/17',
    '2404:6800::/32',
    '2607:f8b0::/32',
    '2800:3f0::/32',
    '2a00:1450::/32',
    '2c0f:fb50::/32',
  ];

  const aiDomainKeywords = [
    'google',
    'gemini',
    'antigravity',
    'aistudio',
    'cloudcode',
    'cloudaicompanion',
    'codeassist',
    'deepmind',
    'openai',
    'anthropic',
    'claude',
  ];

  // Pure Direct routing in Normal Mode; Dual-Stack Cloudflare WARP detour in WARP AI Mode
  const warpDomains = isWarpMode
    ? [...googleAndGeminiDomains, ...extraAiDomains]
    : [];

  const endpoints: any[] = [];

  if (isWarpMode && warpDomains.length > 0) {
    dnsRules.push({
      domain_suffix: warpDomains,
      domain_keyword: aiDomainKeywords,
      domain_regex: warpDomainRegex,
      server: 'remote-dns',
    });

    endpoints.push({
      type: 'wireguard',
      tag: 'warp',
      address: ['172.16.0.2/32'],
      mtu: 1280,
      private_key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      peers: [
        {
          address: '162.159.192.1',
          port: 2408,
          public_key: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
          allowed_ips: ['0.0.0.0/0'],
          persistent_keepalive_interval: 25,
          reserved: 'AAAA',
        },
      ],
      detour: 'proxy',
    });

    routeRules.push({
      domain_suffix: warpDomains,
      domain_keyword: aiDomainKeywords,
      domain_regex: warpDomainRegex,
      action: 'route',
      outbound: 'warp',
    });

    routeRules.push({
      ip_cidr: googleApiIpCidrs,
      action: 'route',
      outbound: 'warp',
    });

    routeRules.push({
      process_name: [
        'Antigravity.exe',
        'antigravity.exe',
        'language_server_windows_x64.exe',
        'language_server.exe',
      ],
      action: 'route',
      outbound: 'warp',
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
      cache_capacity: 8192,
      disable_cache: false,
      disable_expire: false,
    },
    inbounds,
    outbounds,
    endpoints: endpoints.length > 0 ? endpoints : undefined,
    route: {
      default_domain_resolver: 'remote-dns',
      rules: routeRules,
      auto_detect_interface: true,
      final: 'proxy',
    },
  };

  return config;
}
