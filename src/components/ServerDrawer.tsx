import React, { useState } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { VpnProfile } from '../types/vpn';
import {
  Server,
  Zap,
  Trash2,
  Check,
  Clipboard,
  Plus,
  Shield,
  Search,
  Code,
  ChevronDown,
  Copy,
  CheckCheck,
  Eye,
  EyeOff,
  FileCode,
  Sparkles,
  Lock,
} from 'lucide-react';

interface ServerDrawerProps {
  profiles?: VpnProfile[];
  activeProfileId?: string | null;
  isLocked?: boolean;
  onSelectProfile: (id: string) => void;
  onImportClipboard: () => void;
  onDeleteProfile: (id: string) => void;
  onPingAll: () => void;
  onLockProfile?: (id: string, encryptedCode: string) => void;
  isOpen?: boolean;
  onClose?: () => void;
  embedded?: boolean;
}

export const ServerDrawer: React.FC<ServerDrawerProps> = ({
  profiles = [],
  activeProfileId = null,
  isLocked = false,
  onSelectProfile,
  onImportClipboard,
  onDeleteProfile,
  onPingAll,
  onLockProfile,
  isOpen = true,
  onClose,
  embedded = false,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCodeIds, setExpandedCodeIds] = useState<Record<string, boolean>>({});
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedLockId, setCopiedLockId] = useState<string | null>(null);
  const [lockAlert, setLockAlert] = useState(false);

  const buildShareUriFromProfile = (p: VpnProfile): string => {
    if (p.encryptedCode) return p.encryptedCode;
    if (p.protocol === 'vless') {
      const params = new URLSearchParams();
      if (p.network) params.set('type', p.network);
      if (p.security) params.set('security', p.security);
      if (p.sni) params.set('sni', p.sni);
      if (p.fp) params.set('fp', p.fp);
      if (p.pbk) params.set('pbk', p.pbk);
      if (p.sid) params.set('sid', p.sid);
      if (p.spx) params.set('spx', p.spx);
      if (p.flow) params.set('flow', p.flow);
      if (p.path) params.set('path', p.path);
      if (p.host) params.set('host', p.host);
      if (p.serviceName) params.set('serviceName', p.serviceName);
      if (p.headerType && p.headerType !== 'none') params.set('headerType', p.headerType);
      if (p.alpn && p.alpn.length > 0) params.set('alpn', p.alpn.join(','));
      const tag = encodeURIComponent(p.name || 'Manja_Server');
      return `vless://${p.uuid || ''}@${p.server}:${p.port}?${params.toString()}#${tag}`;
    }
    if (p.protocol === 'trojan') {
      const params = new URLSearchParams();
      if (p.network) params.set('type', p.network);
      if (p.security) params.set('security', p.security);
      if (p.sni) params.set('sni', p.sni);
      if (p.path) params.set('path', p.path);
      if (p.host) params.set('host', p.host);
      const tag = encodeURIComponent(p.name || 'Manja_Server');
      return `trojan://${p.password || ''}@${p.server}:${p.port}?${params.toString()}#${tag}`;
    }
    return JSON.stringify(getProfileOutboundJson(p, false));
  };

  const copyLockedCode = async (p: VpnProfile, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      let lockedUri = p.encryptedCode;
      if (!lockedUri) {
        const rawUri = buildShareUriFromProfile(p);
        lockedUri = await invoke<string>('encrypt_server_link', { rawLink: rawUri });
      }
      if (lockedUri) {
        await navigator.clipboard.writeText(lockedUri);
        if (!p.isLockedCode && onLockProfile) {
          onLockProfile(p.id, lockedUri);
        }
        setCopiedLockId(p.id);
        setTimeout(() => {
          setCopiedLockId(null);
        }, 2000);
      }
    } catch (err) {
      console.error('Failed to generate locked code:', err);
    }
  };

  const triggerLockAlert = () => {
    setLockAlert(true);
  };

  if (!isOpen && !embedded) return null;

  const safeProfiles = Array.isArray(profiles) ? profiles : [];
  const q = (searchQuery || '').trim().toLowerCase();

  const filteredProfiles = safeProfiles.filter((p) => {
    if (!p) return false;
    const nameStr = (p.name || '').toLowerCase();
    const protoStr = (p.protocol || '').toLowerCase();
    const serverStr = (p.server || '').toLowerCase();
    const secStr = (p.security || '').toLowerCase();
    return nameStr.includes(q) || protoStr.includes(q) || serverStr.includes(q) || secStr.includes(q);
  });

  const toggleCode = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedCodeIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const toggleRevealSecret = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRevealedSecrets((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const copyConfigJson = (id: string, jsonString: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(jsonString);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  const getLatencyBadge = (latency?: number) => {
    if (latency === undefined || latency === null || isNaN(latency)) {
      return (
        <span className="text-[10px] font-mono text-slate-500 bg-black/40 px-2 py-0.5 rounded-md border border-white/5">
          -- ms
        </span>
      );
    }
    if (latency < 120) {
      return (
        <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/50 px-2.5 py-0.5 rounded-full border border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.25)] flex items-center space-x-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>{latency} ms</span>
        </span>
      );
    }
    if (latency < 280) {
      return (
        <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-950/50 px-2.5 py-0.5 rounded-full border border-amber-500/30 flex items-center space-x-1">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          <span>{latency} ms</span>
        </span>
      );
    }
    return (
      <span className="text-[10px] font-mono font-bold text-rose-400 bg-rose-950/50 px-2.5 py-0.5 rounded-full border border-rose-500/30 flex items-center space-x-1">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
        <span>{latency} ms</span>
      </span>
    );
  };

  const getProtocolColor = (proto: string = '') => {
    switch ((proto || '').toLowerCase()) {
      case 'vless':
        return 'text-cyan-400 border-cyan-500/40 bg-cyan-950/40';
      case 'vmess':
        return 'text-purple-400 border-purple-500/40 bg-purple-950/40';
      case 'trojan':
        return 'text-pink-400 border-pink-500/40 bg-pink-950/40';
      case 'shadowsocks':
      case 'ss':
        return 'text-amber-400 border-amber-500/40 bg-amber-950/40';
      default:
        return 'text-slate-300 border-slate-600 bg-slate-800';
    }
  };

  const getProfileOutboundJson = (p: VpnProfile, maskSecrets: boolean) => {
    if (p.isLockedCode) {
      return {
        type: p.protocol || 'vless',
        tag: 'proxy',
        status: 'ONE_WAY_ENCRYPTED_CODE_LOCK',
        server: '[ENCRYPTED_IN_MEMORY_ONLY]',
        credentials: '[IRREVERSIBLY_LOCKED]',
        execution_mode: 'Direct In-Memory Native Engine',
      };
    }

    const mask = (str?: string) => {
      if (!str) return '';
      if (!maskSecrets) return str;
      if (str.length <= 8) return '••••••••';
      return `${str.slice(0, 4)}••••••••${str.slice(-4)}`;
    };

    const maskIp = (ip?: string) => {
      if (!ip) return '';
      if (!maskSecrets) return ip;
      const parts = ip.split('.');
      if (parts.length === 4) {
        return `${parts[0]}.${parts[1]}.***.***`;
      }
      if (ip.length > 8) {
        return `${ip.slice(0, 4)}***${ip.slice(-4)}`;
      }
      return '***.***.***.***';
    };

    if (p.rawConfig && typeof p.rawConfig === 'object') {
      return maskSecrets
        ? { ...p.rawConfig, server: maskIp(p.rawConfig.server) }
        : p.rawConfig;
    }

    if (p.protocol === 'vless') {
      const obj: any = {
        type: 'vless',
        tag: 'proxy',
        server: maskIp(p.server),
        server_port: p.port,
        uuid: mask(p.uuid),
        packet_encoding: 'xudp',
      };
      if (p.flow) obj.flow = p.flow;
      if (p.security === 'reality') {
        obj.tls = {
          enabled: true,
          server_name: p.sni || p.server,
          utls: { enabled: true, fingerprint: p.fp || 'chrome' },
          reality: {
            enabled: true,
            public_key: mask(p.pbk),
            short_id: mask(p.sid),
          },
        };
        obj.tcp_fast_open = true;
      } else if (p.security === 'tls') {
        obj.tls = {
          enabled: true,
          server_name: p.sni || p.server,
          insecure: p.insecure !== undefined ? p.insecure : true,
          utls: { enabled: true, fingerprint: p.fp || 'chrome' },
        };
        obj.tcp_fast_open = true;
      }
      if (p.network === 'ws') {
        obj.transport = {
          type: 'ws',
          path: p.path || '/',
          headers: p.host ? { Host: p.host } : undefined,
        };
      } else if (p.network === 'grpc') {
        obj.transport = {
          type: 'grpc',
          service_name: p.serviceName || '',
        };
      }
      return obj;
    }

    if (p.protocol === 'vmess') {
      const obj: any = {
        type: 'vmess',
        tag: 'proxy',
        server: maskIp(p.server),
        server_port: p.port,
        uuid: mask(p.uuid),
        security: 'auto',
        packet_encoding: 'xudp',
      };
      if (p.security === 'tls') {
        obj.tls = {
          enabled: true,
          server_name: p.sni || p.server,
          insecure: p.insecure !== undefined ? p.insecure : true,
          utls: { enabled: true, fingerprint: p.fp || 'chrome' },
        };
      }
      if (p.network === 'ws') {
        obj.transport = {
          type: 'ws',
          path: p.path || '/',
          headers: p.host ? { Host: p.host } : undefined,
        };
      }
      return obj;
    }

    if (p.protocol === 'trojan') {
      return {
        type: 'trojan',
        tag: 'proxy',
        server: maskIp(p.server),
        server_port: p.port,
        password: mask(p.password),
        tls: {
          enabled: true,
          server_name: p.sni || p.server,
          insecure: p.insecure !== undefined ? p.insecure : true,
        },
      };
    }

    if (p.protocol === 'shadowsocks') {
      return {
        type: 'shadowsocks',
        tag: 'proxy',
        server: maskIp(p.server),
        server_port: p.port,
        method: p.method || '2022-blake3-aes-128-gcm',
        password: mask(p.password),
      };
    }

    return {
      type: p.protocol || 'proxy',
      tag: 'proxy',
      server: maskIp(p.server),
      server_port: p.port,
    };
  };

  const renderSyntaxHighlightedLine = (line: string) => {
    const keyValueRegex = /^(\s*)"([^"]+)":\s*(.*)$/;
    const match = line.match(keyValueRegex);

    if (match) {
      const [, indent, key, rawValue] = match;
      let formattedVal = <span className="text-slate-300">{rawValue}</span>;

      const val = rawValue.trim();
      if (val.startsWith('"') && (val.endsWith('",') || val.endsWith('"'))) {
        formattedVal = <span className="text-emerald-400">{rawValue}</span>;
      } else if (val === 'true,' || val === 'true' || val === 'false,' || val === 'false') {
        formattedVal = <span className="text-pink-400 font-semibold">{rawValue}</span>;
      } else if (!isNaN(Number(val.replace(',', '')))) {
        formattedVal = <span className="text-amber-300 font-semibold">{rawValue}</span>;
      } else if (val.startsWith('{') || val.startsWith('[') || val.startsWith('}') || val.startsWith(']')) {
        formattedVal = <span className="text-slate-400 font-bold">{rawValue}</span>;
      }

      return (
        <span className="inline-block">
          <span>{indent}</span>
          <span className="text-cyan-400">"{key}"</span>
          <span className="text-slate-500">: </span>
          {formattedVal}
        </span>
      );
    }

    return <span className="text-slate-400">{line}</span>;
  };

  const content = (
    <div className="flex-1 flex flex-col h-full space-y-4 select-none">
      {/* Header if embedded */}
      {embedded ? (
        <div className="pb-4 border-b border-white/5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-500/30 text-purple-400 shadow-[0_0_15px_rgba(139,92,246,0.2)]">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base font-bold tracking-wide text-slate-100">
                  Server List [{safeProfiles.length}]
                </h1>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Choose a server to connect or paste a new server link from your clipboard.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onPingAll}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 hover:text-white hover:border-cyan-400 hover:bg-cyan-900/50 transition-all text-xs font-mono shadow-[0_0_12px_rgba(0,240,255,0.15)] active:scale-95"
              title="Measure Latency / Ping All Nodes"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>PING ALL</span>
            </button>
            <button
              onClick={() => {
                if (isLocked) {
                  triggerLockAlert();
                  return;
                }
                onImportClipboard();
              }}
              aria-disabled={isLocked}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-purple-950/60 border border-purple-500/40 text-purple-300 transition-all text-xs font-mono shadow-[0_0_12px_rgba(139,92,246,0.15)] ${
                isLocked
                  ? 'opacity-50 cursor-not-allowed'
                  : 'hover:text-white hover:border-purple-400 hover:bg-purple-900/50 active:scale-95'
              }`}
              title={
                isLocked
                  ? 'Disconnect VPN to modify settings or servers'
                  : 'Import NetMod (nm://), VLESS, VMess, or Trojan link from clipboard'
              }
            >
              {isLocked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Clipboard className="w-3.5 h-3.5" />}
              <span>PASTE LINK</span>
            </button>
            <button
              onClick={() => {
                if (isLocked) {
                  triggerLockAlert();
                  return;
                }
                setShowManual(!showManual);
              }}
              aria-disabled={isLocked}
              title={
                isLocked
                  ? 'Disconnect VPN to modify settings or servers'
                  : 'Import Raw JSON Configuration'
              }
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono transition-all ${
                isLocked
                  ? 'opacity-50 cursor-not-allowed bg-sky-950/40 border-sky-500/20 text-sky-300'
                  : showManual
                  ? 'bg-sky-600/30 border-sky-400 text-sky-200 shadow-[0_0_12px_rgba(14,165,233,0.3)] active:scale-95'
                  : 'bg-sky-950/60 border-sky-500/40 text-sky-300 hover:text-white hover:border-sky-400 active:scale-95'
              }`}
            >
              {isLocked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <FileCode className="w-3.5 h-3.5" />}
              <span>RAW JSON</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Server className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100">
              GATEWAY NODES [{safeProfiles.length}]
            </h2>
          </div>
          <div className="flex items-center space-x-1.5">
            <button
              onClick={onPingAll}
              className="p-1.5 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 hover:text-white hover:border-cyan-400 transition-colors"
              title="Measure Latency / Ping All"
            >
              <Zap className="w-3.5 h-3.5" />
            </button>
            {onClose && (
              <button onClick={onClose} className="text-xs font-mono text-slate-400 hover:text-white px-2 py-1">
                ESC
              </button>
            )}
          </div>
        </div>
      )}

      {/* Lock Notice Banner when VPN is Connected / Connecting */}
      {isLocked && (
        <div
          className={`flex items-center justify-between p-3.5 rounded-2xl border text-xs font-mono transition-all ${
            lockAlert
              ? 'bg-rose-950/50 border-rose-500/60 text-rose-200 shadow-[0_0_15px_rgba(244,63,94,0.25)]'
              : 'bg-amber-950/30 border-amber-500/30 text-amber-300'
          }`}
        >
          <div className="flex items-center space-x-2.5">
            <Lock className="w-4 h-4 shrink-0 text-amber-400" />
            <span className="font-bold">Disconnect VPN to modify settings or servers</span>
          </div>
          <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-black/40 border border-white/10">
            NODES LOCKED
          </span>
        </div>
      )}

      {/* Manual Input Dropdown / RAW JSON Editor */}
      {showManual && !isLocked && (
        <div className="p-4 bg-[#080C14] border border-cyan-500/30 rounded-2xl space-y-3 shadow-[0_0_25px_rgba(0,0,0,0.7)] animate-in fade-in duration-200">
          <div className="flex items-center justify-between text-xs font-mono text-slate-300">
            <div className="flex items-center space-x-2">
              <Code className="w-4 h-4 text-cyan-400" />
              <span className="font-bold text-cyan-300 uppercase">Config & JSON Vault Import</span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() =>
                  setManualInput(
                    `{\n  "type": "vless",\n  "tag": "proxy",\n  "server": "example.com",\n  "server_port": 443,\n  "uuid": "00000000-0000-0000-0000-000000000000",\n  "flow": "xtls-rprx-vision",\n  "packet_encoding": "xudp",\n  "tls": {\n    "enabled": true,\n    "server_name": "speedtest.net",\n    "utls": { "enabled": true, "fingerprint": "chrome" },\n    "reality": {\n      "enabled": true,\n      "public_key": "sample_public_key_here",\n      "short_id": "0123456789abcdef"\n    }\n  }\n}`
                  )
                }
                className="text-[10px] text-cyan-400 hover:underline px-2 py-0.5 rounded bg-cyan-950/40 border border-cyan-500/20"
              >
                Sample JSON
              </button>
              <button
                type="button"
                onClick={() => setManualInput('')}
                className="text-[10px] text-slate-400 hover:text-rose-400"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="relative rounded-xl border border-white/10 bg-[#05080E] overflow-hidden">
            <textarea
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Paste nm:// (NetMod), manja:// (Locked Code), vless://, vmess://, trojan://, ss:// link or raw JSON configuration here..."
              rows={6}
              className="w-full text-xs font-mono p-3 bg-transparent text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-400 resize-y leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end space-x-2">
            <button
              onClick={() => setShowManual(false)}
              className="px-3 py-1.5 rounded-xl border border-white/10 text-xs font-mono text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                if (manualInput.trim()) {
                  navigator.clipboard.writeText(manualInput.trim());
                  onImportClipboard();
                  setManualInput('');
                  setShowManual(false);
                }
              }}
              className="flex items-center space-x-1.5 px-4 py-2 bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 rounded-xl text-xs font-mono font-bold text-white shadow-[0_0_15px_rgba(0,240,255,0.2)] transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>IMPORT NODE TO VAULT</span>
            </button>
          </div>
        </div>
      )}

      {/* Search and Summary Bar */}
      <div className="flex items-center space-x-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter nodes by name, protocol, server address, or security..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition-colors"
          />
        </div>
        <div className="hidden sm:flex items-center space-x-2 font-mono text-[11px] text-slate-400 px-3 py-2 rounded-xl bg-black/40 border border-white/5">
          <span>Active:</span>
          <span className="text-cyan-300 font-bold">
            {safeProfiles.find((p) => p.id === activeProfileId)?.protocol?.toUpperCase() || 'NONE'}
          </span>
        </div>
      </div>

      {/* Row-by-Row Node List */}
      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar">
        {filteredProfiles.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-3 rounded-2xl bg-black/20 border border-white/5">
            <Shield className="w-12 h-12 stroke-1 text-slate-600" />
            <p className="text-xs font-mono">
              {safeProfiles.length === 0 ? 'No server nodes configured.' : 'No matching nodes found.'}
            </p>
            <p className="text-[11px] text-slate-400">
              Click &quot;PASTE LINK&quot; to import VLESS / VMess nodes from clipboard.
            </p>
          </div>
        ) : (
          filteredProfiles.map((p, index) => {
            const isSelected = p.id === activeProfileId;
            const isCodeExpanded = !!expandedCodeIds[p.id];
            const isRevealed = p.isLockedCode ? false : !!revealedSecrets[p.id];
            const isCopied = copiedId === p.id;
            const isLockCopied = copiedLockId === p.id;

            const outboundObj = getProfileOutboundJson(p, !isRevealed);
            const jsonString = JSON.stringify(outboundObj, null, 2);
            const codeLines = jsonString.split('\n');

            return (
              <div
                key={p.id}
                className={`group rounded-2xl border transition-all duration-200 overflow-hidden ${
                  isSelected
                    ? 'bg-gradient-to-r from-cyan-950/40 via-[#0B1526]/80 to-purple-950/30 border-cyan-400/80 shadow-[0_0_20px_rgba(0,240,255,0.15)] ring-1 ring-cyan-400/50'
                    : 'bg-[#0B0F19]/90 border-white/5 hover:border-cyan-500/30 hover:bg-[#0E1524]'
                }`}
              >
                {/* Main Node Row */}
                <div
                  onClick={() => {
                    if (isLocked) {
                      triggerLockAlert();
                      return;
                    }
                    onSelectProfile(p.id);
                  }}
                  title={
                    isLocked
                      ? 'Disconnect VPN to modify settings or servers'
                      : `Select ${p.name}`
                  }
                  className={`p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                    isLocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                  }`}
                >
                  {/* Left Column: Index, Active Radio, Protocols, Node Name & Route Info */}
                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                    {/* Index Number */}
                    <div className="font-mono text-[11px] font-bold text-slate-500 bg-white/5 px-2 py-0.5 rounded-md border border-white/5 select-none shrink-0">
                      #{String(index + 1).padStart(2, '0')}
                    </div>

                    {/* Radio Indicator */}
                    <div
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                        isSelected
                          ? 'border-cyan-400 bg-cyan-400/20 shadow-[0_0_8px_rgba(0,240,255,0.6)]'
                          : 'border-slate-600 bg-black/40 group-hover:border-slate-400'
                      }`}
                    >
                      {isSelected && <div className="w-2 h-2 rounded-full bg-cyan-400" />}
                    </div>

                    {/* Node Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {/* Protocol Badge */}
                        <span
                          className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border shadow-sm ${getProtocolColor(
                            p.protocol
                          )}`}
                        >
                          {p.protocol || 'PROXY'}
                        </span>

                        {/* Security Badge */}
                        {p.security && p.security !== 'none' && (
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-md bg-purple-950/60 text-purple-300 border border-purple-500/30">
                            {p.security}
                          </span>
                        )}

                        {/* Network Badge */}
                        {p.network && (
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                            {p.network}
                          </span>
                        )}

                        {/* Flow Badge */}
                        {p.flow && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-md bg-amber-950/50 text-amber-300 border border-amber-500/30">
                            {p.flow}
                          </span>
                        )}

                        {/* Locked Code Protection Badge */}
                        {p.isLockedCode && (
                          <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-950/60 text-emerald-300 border border-emerald-500/40 flex items-center space-x-1">
                            <Lock className="w-2.5 h-2.5 text-emerald-400" />
                            <span>LOCKED CODE</span>
                          </span>
                        )}
                      </div>

                      {/* Profile Name */}
                      <h3
                        className={`text-xs font-bold truncate transition-colors ${
                          isSelected ? 'text-cyan-200' : 'text-slate-200 group-hover:text-cyan-300'
                        }`}
                      >
                        {p.name || 'Unnamed Gateway'}
                      </h3>

                      {/* Route Subtext */}
                      <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5 flex items-center space-x-2">
                        <span className="flex items-center space-x-1 text-cyan-400/80">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block animate-pulse" />
                          <span>{p.isLockedCode ? 'Protected Master-Key Tunnel' : 'Encrypted Route'}</span>
                        </span>
                        <span>•</span>
                        <span className="text-slate-500 truncate">
                          {p.isLockedCode
                            ? 'Endpoint: [Protected by Code Lock]'
                            : `SNI: ${p.sni || 'direct'} : ${p.port || 443}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Latency Badge, Lock Code Export, Code Toggle, Active Check, Delete Button */}
                  <div className="flex items-center space-x-2 shrink-0 self-center">
                    {/* Latency / Ping Badge */}
                    {getLatencyBadge(p.latency)}

                    {/* Copy Master-Key Encrypted Locked Code Button */}
                    <button
                      onClick={(e) => copyLockedCode(p, e)}
                      className={`flex items-center space-x-1 px-2.5 py-1 rounded-xl text-xs font-mono border transition-all active:scale-95 ${
                        isLockCopied
                          ? 'bg-emerald-950 border-emerald-400 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.25)]'
                          : 'bg-purple-950/50 border-purple-500/30 text-purple-300 hover:text-white hover:border-purple-400'
                      }`}
                      title="Copy Encrypted Locked Share Code (manja://)"
                    >
                      {isLockCopied ? (
                        <>
                          <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-[10px] font-bold">LOCKED!</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span className="text-[10px] font-bold">LOCK LINK</span>
                        </>
                      )}
                    </button>

                    {/* Expandable Code Toggle Button */}
                    <button
                      onClick={(e) => toggleCode(p.id, e)}
                      className={`flex items-center space-x-1 px-2.5 py-1 rounded-xl text-xs font-mono border transition-all active:scale-95 ${
                        isCodeExpanded
                          ? 'bg-cyan-950 border-cyan-400 text-cyan-200 shadow-[0_0_10px_rgba(0,240,255,0.25)]'
                          : 'bg-black/40 border-white/10 text-slate-400 hover:text-white hover:border-white/20'
                      }`}
                      title="Inspect row-by-row configuration code"
                    >
                      <Code className="w-3.5 h-3.5" />
                      <span className="text-[10px] font-bold">CODE</span>
                      <ChevronDown
                        className={`w-3 h-3 transition-transform duration-200 ${
                          isCodeExpanded ? 'rotate-180 text-cyan-400' : ''
                        }`}
                      />
                    </button>

                    {/* Selected Badge */}
                    {isSelected && (
                      <div
                        className="p-1 rounded-full bg-cyan-400 text-black shadow-[0_0_10px_rgba(0,240,255,0.5)]"
                        title="Active Gateway Node"
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}

                    {/* Delete Profile Button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isLocked) {
                          triggerLockAlert();
                          return;
                        }
                        onDeleteProfile(p.id);
                      }}
                      aria-disabled={isLocked}
                      className={`p-1.5 rounded-lg transition-colors ${
                        isLocked
                          ? 'opacity-50 cursor-not-allowed text-slate-600'
                          : 'hover:bg-rose-500/20 text-slate-500 hover:text-rose-400'
                      }`}
                      title={
                        isLocked
                          ? 'Disconnect VPN to modify settings or servers'
                          : 'Delete Node Profile'
                      }
                    >
                      {isLocked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Collapsible Row-by-Row Code Inspector */}
                {isCodeExpanded && (
                  <div className="border-t border-cyan-500/20 bg-[#060911] animate-in fade-in duration-200">
                    {/* Code Inspector Header Bar */}
                    <div className="flex items-center justify-between px-4 py-2 bg-black/40 border-b border-white/5 text-xs font-mono">
                      <div className="flex items-center space-x-2 text-slate-400">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                        <span className="text-[11px] font-bold text-slate-200">SERVER CONFIGURATION DETAILS</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/30 text-emerald-400">
                          {codeLines.length} ROWS
                        </span>
                      </div>

                      <div className="flex items-center space-x-2">
                        {p.isLockedCode ? (
                          <span className="flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-mono text-emerald-300 bg-emerald-950/50 border border-emerald-500/30">
                            <Lock className="w-3 h-3 text-emerald-400" />
                            <span>Master-Key Locked (Credentials Protected)</span>
                          </span>
                        ) : (
                          <>
                            {/* Mask / Reveal Secret Toggle */}
                            <button
                              onClick={(e) => toggleRevealSecret(p.id, e)}
                              className="flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-mono text-slate-400 hover:text-white bg-white/5 border border-white/5 hover:border-white/10"
                              title={isRevealed ? 'Hide sensitive IP & UUID' : 'Reveal sensitive IP & UUID'}
                            >
                              {isRevealed ? (
                                <>
                                  <EyeOff className="w-3 h-3 text-amber-400" />
                                  <span>Mask</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3 h-3 text-cyan-400" />
                                  <span>Reveal</span>
                                </>
                              )}
                            </button>

                            {/* Copy Code Button */}
                            <button
                              onClick={(e) => copyConfigJson(p.id, jsonString, e)}
                              className="flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-mono text-cyan-300 hover:text-white bg-cyan-950/50 border border-cyan-500/30 hover:border-cyan-400 shadow-sm"
                              title="Copy raw outbound JSON"
                            >
                              {isCopied ? (
                                <>
                                  <CheckCheck className="w-3 h-3 text-emerald-400" />
                                  <span className="text-emerald-400 font-bold">COPIED!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>COPY JSON</span>
                                </>
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Row-by-Row Code Viewer */}
                    <div className="p-3 overflow-x-auto max-h-72 custom-scrollbar bg-[#05070D]">
                      <table className="w-full text-left font-mono text-[11px] border-collapse">
                        <tbody>
                          {codeLines.map((line, lineIndex) => (
                            <tr
                              key={lineIndex}
                              className="hover:bg-cyan-500/10 transition-colors leading-relaxed group/row"
                            >
                              <td className="w-10 pr-3 text-right text-slate-600 select-none border-r border-white/5 group-hover/row:text-cyan-400/80 font-mono text-[10px]">
                                {String(lineIndex + 1).padStart(2, '0')}
                              </td>
                              <td className="pl-3 py-0.5 whitespace-pre">
                                {renderSyntaxHighlightedLine(line)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (embedded) {
    return <div className="flex-1 flex flex-col h-full overflow-hidden p-4 sm:p-5 max-w-4xl mx-auto w-full">{content}</div>;
  }

  return (
    <div className="fixed inset-y-11 right-0 w-80 sm:w-96 bg-[#0B0F19] border-l border-cyan-500/20 z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      {content}
    </div>
  );
};

export default ServerDrawer;
