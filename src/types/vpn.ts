export type ProtocolType = 'vless' | 'vmess' | 'trojan' | 'shadowsocks' | 'custom';
export type ProxyMode = 'tun' | 'system_proxy';
export type ConnectionPreset = 'all_mode' | 'ai_unlock' | 'full_tun' | 'downloading';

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
  fp?: string; // uTLS fingerprint: 'chrome' | 'firefox' | 'safari' | 'ios'
  pbk?: string; // Reality public key
  sid?: string; // Reality short id
  flow?: string; // xtls-rprx-vision
  path?: string; // ws path
  host?: string; // ws host
  serviceName?: string; // grpc service name
  rawConfig?: any; // If imported directly as sing-box outbound/JSON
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
  dnsProvider: 'cloudflare' | 'google' | 'quad9' | 'custom';
  customDns: string;
  autoConnectOnLaunch: boolean;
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
}

export interface TrafficDataPoint {
  time: string;
  upload: number; // KB/s
  download: number; // KB/s
}
