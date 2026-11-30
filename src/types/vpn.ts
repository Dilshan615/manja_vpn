export type ProtocolType = 'vless' | 'vmess' | 'trojan' | 'shadowsocks' | 'socks' | 'netmod' | 'custom';
export type ProxyMode = 'tun' | 'system_proxy';
export type ConnectionPreset = 'normal_mode' | 'warp_mode';

export interface VpnProfile {
  id: string;
  name: string;
  protocol: ProtocolType;
  server: string;
  port: number;
  uuid?: string; // For vless, vmess
  password?: string; // For trojan, shadowsocks
  method?: string; // For shadowsocks cipher
  network?: string; // 'tcp' | 'ws' | 'grpc'
  security?: string; // 'none' | 'tls' | 'reality'
  insecure?: boolean; // Disables TLS certificate hostname validation
  sni?: string;
  fp?: string; // uTLS fingerprint: 'chrome' | 'firefox' | 'safari' | 'ios' | 'randomized'
  alpn?: string[]; // ALPN protocols: ['h2', 'http/1.1']
  headerType?: string; // 'none' | 'http' (for 3X-UI TCP HTTP obfuscation)
  pbk?: string; // Reality public key
  sid?: string; // Reality short id
  spx?: string; // Reality spiderX
  flow?: string; // xtls-rprx-vision
  path?: string; // ws / httpupgrade / http path
  host?: string; // ws / http / custom ISP host header
  serviceName?: string; // grpc service name
  rawConfig?: any; // If imported directly as sing-box outbound/JSON
  isLockedCode?: boolean; // True when imported from an encrypted manja:// locked code
  encryptedCode?: string; // Original encrypted manja:// share link
  isNetMod?: boolean; // True when imported from NetMod encrypted payload
  netModPayload?: string; // Raw NetMod configuration payload
  latency?: number; // ms
  createdAt: number;
}

export interface AppSettings {
  preset?: ConnectionPreset;
  mode: ProxyMode;
  socksPort: number;
  httpPort: number;
  clashApiPort: number;
  bypassLan: boolean;
  strictRoute: boolean;
  killSwitch: boolean;
  enableWarp: boolean;
  enableMultiplex?: boolean;
  enableLocalWarp?: boolean; // Local Cloudflare WARP SOCKS5 chaining (default 127.0.0.1:40000)
  warpLocalPort?: number; // Configurable local Cloudflare WARP port (default 40000)
  dnsProvider: 'cloudflare' | 'google' | 'quad9' | 'custom';
  customDns: string;
  autoConnectOnLaunch: boolean;
  launchOnStartup?: boolean;
  minimizeToTrayOnClose?: boolean;
  systemProxyMode?: boolean; // Windows System Proxy toggle (default ON)
  blockAdsAndTrackers?: boolean;
  localSocksPort?: number;
  localHttpPort?: number;
  allowLanConnections?: boolean;
}

export interface DataSessionRecord {
  id: string;
  serverId: string;
  serverName: string;
  protocol: string;
  mode: ProxyMode;
  startTime: number;
  endTime: number;
  durationSecs: number;
  totalDownloadBytes: number;
  totalUploadBytes: number;
}

export interface VpnStatus {
  state: 'Disconnected' | 'Connecting' | 'Connected' | 'Error';
  uptime_secs: number;
  active_server: {
    id: string;
    name: string;
    server: string;
    port: number;
    protocol: string;
    mode: string;
  } | null;
  error_message: string | null;
  socks_port?: number;
  http_port?: number;
  clash_api_port?: number;
}

export interface DynamicNetworkEnv {
  socks_port: number;
  http_port: number;
  clash_api_port: number;
  local_interface_ip: string;
  is_elevated: boolean;
}

export interface TrafficDataPoint {
  time: string;
  upload: number; // KB/s
  download: number; // KB/s
}
