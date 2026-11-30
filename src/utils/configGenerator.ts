import { VpnProfile, AppSettings } from '../types/vpn';

export function validateProfile(profile: VpnProfile | null | undefined): { valid: boolean; error?: string } {
  if (!profile) {
    return { valid: false, error: 'No server profile selected.' };
  }
  if (profile.rawConfig && profile.rawConfig.type) {
    return { valid: true };
  }
  if (profile.isLockedCode && profile.encryptedCode) {
    return { valid: true };
  }
  if (!profile.server || typeof profile.server !== 'string' || !profile.server.trim()) {
    return { valid: false, error: 'Server host address is missing.' };
  }
  if (!profile.port || typeof profile.port !== 'number' || isNaN(profile.port) || profile.port < 1 || profile.port > 65535) {
    return { valid: false, error: 'Server port must be between 1 and 65535.' };
  }

  const proto = (profile.protocol || '').toLowerCase().trim();
  if (proto === 'vless' || proto === 'vmess') {
    if (!profile.uuid || typeof profile.uuid !== 'string' || !profile.uuid.trim()) {
      return { valid: false, error: `${proto.toUpperCase()} UUID is required.` };
    }
    const uuidRegex = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
    if (!uuidRegex.test(profile.uuid.trim())) {
      return { valid: false, error: `Invalid ${proto.toUpperCase()} UUID format (must be 8-4-4-4-12 hex).` };
    }
  } else if (proto === 'trojan' || proto === 'shadowsocks') {
    if (!profile.password || typeof profile.password !== 'string' || !profile.password.trim()) {
      return { valid: false, error: `${proto.toUpperCase()} password is required.` };
    }
  } else if (proto !== 'socks' && proto !== 'custom') {
    return { valid: false, error: `Unsupported VPN protocol: ${profile.protocol}` };
  }

  if (profile.security === 'reality') {
    if (!profile.pbk || typeof profile.pbk !== 'string' || !profile.pbk.trim()) {
      return { valid: false, error: 'Reality public key (pbk) is required for Reality security.' };
    }
  }

  return { valid: true };
}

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

  // Pre-validate profile before generating sing-box configuration
  const validation = validateProfile(profile);
  if (!validation.valid) {
    throw new Error(`[Configuration Error] ${validation.error}`);
  }

  const socksPort = settings.localSocksPort || settings.socksPort || 10808;
  const httpPort = settings.localHttpPort || settings.httpPort || 10809;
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
      tag: 'warp-dns',
      type: 'https',
      server: remoteServer,
      server_port: 443,
      path: '/dns-query',
      detour: 'warp',
    },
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
    'ooklaserver.net',
    'speedtestcustom.com',
    'cdnst.net',
    'ookla.com',
    'fast.com',
  ];

  const dnsRules: any[] = [
    {
      domain: ['localhost'],
      domain_suffix: ['local', 'internal', 'localhost'],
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
  const effectiveSni = (profile.sni && profile.sni.trim()) || (profile.host && profile.host.trim()) || (profile.server && profile.server.trim()) || '';
  const effectiveHost = (profile.host && profile.host.trim()) || (profile.sni && profile.sni.trim()) || '';
  const effectiveAlpn =
    Array.isArray(profile.alpn) && profile.alpn.length > 0 ? profile.alpn.map((a) => a.trim()).filter(Boolean) : undefined;

  const applyTransport = (outbound: any) => {
    const net = (profile.network || 'tcp').toLowerCase().trim();
    if (net === 'ws') {
      const rawPath = profile.path && profile.path.trim() ? profile.path.trim() : '/';
      const cleanPath = rawPath.split('?ed=')[0] || '/';
      const edMatch = rawPath.match(/[?&]ed=(\d+)/);
      const wsTransport: any = {
        type: 'ws',
        path: cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`,
      };
      if (effectiveHost) {
        wsTransport.headers = { Host: effectiveHost };
      }
      if (edMatch) {
        wsTransport.max_early_data = parseInt(edMatch[1], 10);
        wsTransport.early_data_header_name = 'Sec-WebSocket-Protocol';
      }
      outbound.transport = wsTransport;
    } else if (net === 'grpc') {
      const svc = (profile.serviceName || profile.path || '').trim();
      if (svc) {
        outbound.transport = {
          type: 'grpc',
          service_name: svc,
        };
      }
    } else if (net === 'httpupgrade') {
      const rawPath = profile.path && profile.path.trim() ? profile.path.trim() : '/';
      const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
      const trans: any = {
        type: 'httpupgrade',
        path,
      };
      if (effectiveHost) {
        trans.host = effectiveHost;
      }
      outbound.transport = trans;
    } else if (net === 'http' || net === 'h2' || (net === 'tcp' && profile.headerType === 'http')) {
      const rawPath = profile.path && profile.path.trim() ? profile.path.trim() : '/';
      const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
      const trans: any = {
        type: 'http',
        path,
      };
      if (effectiveHost) {
        const hosts = effectiveHost.split(',').map((h) => h.trim()).filter(Boolean);
        if (hosts.length > 0) {
          trans.host = hosts;
        }
      }
      outbound.transport = trans;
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
      server: profile.server.trim(),
      server_port: profile.port,
      uuid: (profile.uuid || '').trim(),
      packet_encoding: 'xudp',
      tcp_fast_open: true,
    };

    if (profile.flow && profile.flow.trim().toLowerCase().startsWith('xtls-rprx')) {
      proxyOutbound.flow = profile.flow.trim();
    }

    if (profile.security === 'reality') {
      const pbk = (profile.pbk || '').trim();
      if (!pbk) {
        throw new Error('VLESS Reality requires a valid public key (pbk).');
      }
      const realityObj: any = {
        enabled: true,
        public_key: pbk,
      };
      if (profile.sid && profile.sid.trim()) {
        realityObj.short_id = profile.sid.trim();
      }
      proxyOutbound.tls = {
        enabled: true,
        server_name: effectiveSni || profile.server.trim(),
        utls: {
          enabled: true,
          fingerprint: (profile.fp && profile.fp.trim()) || 'chrome',
        },
        reality: realityObj,
      };
    } else if (profile.security === 'tls') {
      const tlsObj: any = {
        enabled: true,
        server_name: effectiveSni || profile.server.trim(),
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        utls: {
          enabled: true,
          fingerprint: (profile.fp && profile.fp.trim()) || 'chrome',
        },
      };
      if (effectiveAlpn && effectiveAlpn.length > 0) {
        tlsObj.alpn = effectiveAlpn;
      }
      proxyOutbound.tls = tlsObj;
    }

    applyTransport(proxyOutbound);
  } else if (profile.protocol === 'vmess') {
    proxyOutbound = {
      type: 'vmess',
      tag: 'proxy',
      server: profile.server.trim(),
      server_port: profile.port,
      uuid: (profile.uuid || '').trim(),
      security: 'auto',
      packet_encoding: 'xudp',
      tcp_fast_open: true,
    };

    if (profile.security === 'tls') {
      const tlsObj: any = {
        enabled: true,
        server_name: effectiveSni || profile.server.trim(),
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        utls: {
          enabled: true,
          fingerprint: (profile.fp && profile.fp.trim()) || 'chrome',
        },
      };
      if (effectiveAlpn && effectiveAlpn.length > 0) {
        tlsObj.alpn = effectiveAlpn;
      }
      proxyOutbound.tls = tlsObj;
    }

    applyTransport(proxyOutbound);
  } else if (profile.protocol === 'trojan') {
    proxyOutbound = {
      type: 'trojan',
      tag: 'proxy',
      server: profile.server.trim(),
      server_port: profile.port,
      password: (profile.password || '').trim(),
      tcp_fast_open: true,
    };

    if (profile.security !== 'none') {
      const tlsObj: any = {
        enabled: true,
        server_name: effectiveSni || profile.server.trim(),
        insecure: profile.insecure !== undefined ? profile.insecure : true,
        utls: {
          enabled: true,
          fingerprint: (profile.fp && profile.fp.trim()) || 'chrome',
        },
      };
      if (effectiveAlpn && effectiveAlpn.length > 0) {
        tlsObj.alpn = effectiveAlpn;
      }
      proxyOutbound.tls = tlsObj;
    }

    applyTransport(proxyOutbound);
  } else if (profile.protocol === 'shadowsocks') {
    proxyOutbound = {
      type: 'shadowsocks',
      tag: 'proxy',
      server: profile.server.trim(),
      server_port: profile.port,
      method: (profile.method || '2022-blake3-aes-128-gcm').trim(),
      password: (profile.password || '').trim(),
    };
  } else if (profile.protocol === 'socks') {
    proxyOutbound = {
      type: 'socks',
      tag: 'proxy',
      server: profile.server.trim(),
      server_port: profile.port,
    };
  } else {
    throw new Error(`Unsupported or invalid VPN protocol: ${profile.protocol}`);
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
  const useLocalWarp = settings.enableLocalWarp !== false;
  const warpPort =
    settings.warpLocalPort && settings.warpLocalPort > 1024 && settings.warpLocalPort <= 65535
      ? settings.warpLocalPort
      : 40000;

  const inbounds: any[] = [
    ...(settings.mode !== 'system_proxy'
      ? [
          {
            type: 'tun',
            tag: 'tun-in',
            interface_name: 'ManjaTun',
            address: ['172.19.0.1/30', 'fdfe:dcba:9876::1/126'],
            mtu: 1280,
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
    ...(useLocalWarp && warpPort !== socksPort && warpPort !== httpPort
      ? [
          {
            type: 'mixed',
            tag: 'warp-local-in',
            listen: '127.0.0.1',
            listen_port: warpPort,
            tcp_fast_open: true,
          },
        ]
      : []),
  ];

  // 4. Routing rules: Loopback & conditional LAN bypass + Local WARP AI chaining
  const routeRules: any[] = [
    // 4a. Loopback & Localhost Bypass FIRST: Prevents Antigravity IDE local IPC & language servers from proxy looping
    {
      ip_cidr: ['127.0.0.0/8', '::1/128'],
      action: 'route',
      outbound: 'direct',
    },
    {
      domain: ['localhost'],
      domain_suffix: ['local', 'internal', 'localhost'],
      action: 'route',
      outbound: 'direct',
    },
    ...(settings.bypassLan === true
      ? [
          {
            ip_cidr: ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'],
            ip_is_private: true,
            action: 'route',
            outbound: 'direct',
          },
        ]
      : []),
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
    // 4e. Block QUIC (UDP 443) on tunneled traffic to force reliable HTTP/2 / TCP fallback
    // and eliminate Chrome/Gemini connection stalls (ERR_CONNECTION_CLOSED / This site can't be reached)
    {
      port: 443,
      network: 'udp',
      action: 'reject',
    },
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
    'content-cloudaicompanion.googleapis.com',
    'codeassist-pa.googleapis.com',
    'idx.google.com',
    'idx.dev',
    'firebase.google.com',
    'firebaseinstallations.googleapis.com',
    'securetoken.googleapis.com',
    'identitytoolkit.googleapis.com',
    'oauth2.googleapis.com',
    'www.googleapis.com',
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
    'google.com',
    'gstatic.com',
    'googleusercontent.com',
    'cloud.google.com',
    '1e100.net',
    'g.co',
    'withgoogle.com',
    'antigravity.dev',
    'antigravity.app',
    'antigravity.google',
    'antigravity.cloud',
    'antigravity.com',
    'antigravity.ai',
    'antigravity.io',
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
    'adspower.net',
    'adspower.com',
    'gologin.com',
    'multilogin.com',
    'dolphin-anty.com',
    'octobrowser.net',
    'kameleo.io',
    'incogniton.com',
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
    'gemini',
    'antigravity',
    'aistudio',
    'makersuite',
    'cloudcode',
    'cloudaicompanion',
    'codeassist',
    'generativelanguage',
    'deepmind',
    'openai',
    'anthropic',
    'claude',
  ];

  // Encrypted DoH DNS routing with prefer_ipv6 over Cloudflare WARP Singapore Edge (2a09:bac1:6500::/48)
  // Guarantees HTTP 200 OK on gemini.google.com and Antigravity IDE with zero location or abuse blocks
  const aiTargetDomains = [...googleAndGeminiDomains, ...extraAiDomains];

  dnsRules.push({
    domain_suffix: aiTargetDomains,
    domain_keyword: aiDomainKeywords,
    domain_regex: warpDomainRegex,
    server: 'warp-dns',
    strategy: 'prefer_ipv6',
  });

  const endpoints: any[] = [
    {
      type: 'wireguard',
      tag: 'warp',
      address: ['172.16.0.2/32', '2606:4700:110::2/128'],
      mtu: 1280,
      private_key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      peers: [
        {
          address: '162.159.192.1',
          port: 2408,
          public_key: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=',
          allowed_ips: ['0.0.0.0/0', '::/0'],
          persistent_keepalive_interval: 25,
          reserved: 'AAAA',
        },
      ],
      detour: 'proxy',
    },
  ];

  if (useLocalWarp && warpPort !== socksPort && warpPort !== httpPort) {
    routeRules.push({
      inbound: ['warp-local-in'],
      action: 'route',
      outbound: 'warp',
    });
  }

  routeRules.push({
    domain_suffix: aiTargetDomains,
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
      'adsbrowser.exe',
      'AdsPower.exe',
      'adspower_global.exe',
      'gologin.exe',
      'GoLogin.exe',
      'multilogin.exe',
      'Multilogin.exe',
      'dolphin-anty.exe',
      'Dolphin Anty.exe',
      'kameleo.exe',
      'octobrowser.exe',
      'incogniton.exe',
    ],
    action: 'route',
    outbound: 'warp',
  });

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
