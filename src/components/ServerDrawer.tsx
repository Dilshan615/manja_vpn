import React, { useState } from 'react';
import { VpnProfile } from '../types/vpn';
import { Server, Zap, Trash2, Check, Clipboard, Plus, Shield, Search } from 'lucide-react';

interface ServerDrawerProps {
  profiles: VpnProfile[];
  activeProfileId: string | null;
  onSelectProfile: (id: string) => void;
  onImportClipboard: () => void;
  onDeleteProfile: (id: string) => void;
  onPingAll: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  embedded?: boolean;
}

export const ServerDrawer: React.FC<ServerDrawerProps> = ({
  profiles,
  activeProfileId,
  onSelectProfile,
  onImportClipboard,
  onDeleteProfile,
  onPingAll,
  isOpen = true,
  onClose,
  embedded = false,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  if (!isOpen && !embedded) return null;

  const filteredProfiles = profiles.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.server.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.protocol.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getLatencyBadge = (latency?: number) => {
    if (latency === undefined) {
      return (
        <span className="text-[10px] font-mono text-slate-500 bg-black/40 px-1.5 py-0.5 rounded border border-white/5">
          -- ms
        </span>
      );
    }
    if (latency < 120) {
      return (
        <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
          {latency} ms
        </span>
      );
    }
    if (latency < 280) {
      return (
        <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-500/30">
          {latency} ms
        </span>
      );
    }
    return (
      <span className="text-[10px] font-mono font-bold text-rose-400 bg-rose-950/40 px-2 py-0.5 rounded-full border border-rose-500/30">
        {latency} ms
      </span>
    );
  };

  const getProtocolColor = (proto: string) => {
    switch (proto) {
      case 'vless':
        return 'text-cyan-400 border-cyan-500/40 bg-cyan-950/40';
      case 'vmess':
        return 'text-purple-400 border-purple-500/40 bg-purple-950/40';
      case 'trojan':
        return 'text-pink-400 border-pink-500/40 bg-pink-950/40';
      case 'shadowsocks':
        return 'text-amber-400 border-amber-500/40 bg-amber-950/40';
      default:
        return 'text-slate-300 border-slate-600 bg-slate-800';
    }
  };

  const content = (
    <div className="flex-1 flex flex-col h-full space-y-4">
      {/* Header if embedded */}
      {embedded ? (
        <div className="pb-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-purple-950/40 border border-purple-500/30 text-purple-400 shadow-[0_0_15px_rgba(139,92,246,0.2)]">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-mono tracking-wider text-slate-100">
                GATEWAY NODES & PROFILES [{profiles.length}]
              </h1>
              <p className="text-xs text-slate-400">
                Select active egress proxy, import VLESS/VMess/Trojan/Shadowsocks links, or ping test
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onPingAll}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 hover:text-white hover:border-cyan-400 transition-colors text-xs font-mono shadow-[0_0_12px_rgba(0,240,255,0.15)]"
              title="Measure Latency / Ping All Nodes"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>PING ALL</span>
            </button>
            <button
              onClick={onImportClipboard}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-purple-950/60 border border-purple-500/40 text-purple-300 hover:text-white hover:border-purple-400 transition-colors text-xs font-mono shadow-[0_0_12px_rgba(139,92,246,0.15)]"
            >
              <Clipboard className="w-3.5 h-3.5" />
              <span>PASTE LINK</span>
            </button>
            <button
              onClick={() => setShowManual(!showManual)}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-sky-950/60 border border-sky-500/40 text-sky-300 hover:text-white hover:border-sky-400 transition-colors text-xs font-mono"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>RAW JSON</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Server className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100">
              SERVER NODES [{profiles.length}]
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

      {/* Action Buttons if drawer */}
      {!embedded && (
        <div className="p-3 border-b border-white/5 grid grid-cols-2 gap-2">
          <button
            onClick={onImportClipboard}
            className="flex items-center justify-center space-x-1.5 py-2 px-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono hover:bg-cyan-500/20 hover:border-cyan-400 transition-all shadow-[0_0_10px_rgba(0,240,255,0.15)]"
          >
            <Clipboard className="w-3.5 h-3.5" />
            <span>PASTE LINK</span>
          </button>

          <button
            onClick={() => setShowManual(!showManual)}
            className="flex items-center justify-center space-x-1.5 py-2 px-2.5 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-mono hover:bg-purple-500/20 hover:border-purple-400 transition-all shadow-[0_0_10px_rgba(139,92,246,0.15)]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>RAW / JSON</span>
          </button>
        </div>
      )}

      {/* Manual Input Dropdown */}
      {showManual && (
        <div className="p-3.5 bg-black/60 border border-cyan-500/30 rounded-2xl space-y-2">
          <textarea
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Paste vless://, vmess://, trojan://, ss:// or raw sing-box JSON configuration..."
            className="w-full h-24 text-xs font-mono p-3 rounded-xl bg-[#07090E] border border-cyan-500/20 text-slate-200 focus:outline-none focus:border-cyan-400 resize-none"
          />
          <button
            onClick={() => {
              if (manualInput.trim()) {
                navigator.clipboard.writeText(manualInput.trim());
                onImportClipboard();
                setManualInput('');
                setShowManual(false);
              }
            }}
            className="w-full py-2 bg-gradient-to-r from-cyan-600 to-purple-600 rounded-xl text-xs font-mono font-bold text-white shadow-md hover:opacity-90"
          >
            IMPORT NODE TO VAULT
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter nodes by name, server IP, or protocol..."
          className="w-full pl-9 pr-4 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
      </div>

      {/* Node Cards List / Grid */}
      <div className={`flex-1 overflow-y-auto space-y-2.5 ${embedded ? 'grid grid-cols-1 md:grid-cols-2 gap-3 space-y-0' : ''}`}>
        {filteredProfiles.length === 0 ? (
          <div className="h-64 col-span-full flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-3">
            <Shield className="w-12 h-12 stroke-1 text-slate-600" />
            <p className="text-xs font-mono">No matching nodes found.</p>
            <p className="text-[11px] text-slate-400">
              Click &quot;PASTE LINK&quot; to import nodes from clipboard.
            </p>
          </div>
        ) : (
          filteredProfiles.map((p) => {
            const isSelected = p.id === activeProfileId;
            return (
              <div
                key={p.id}
                onClick={() => onSelectProfile(p.id)}
                className={`group relative p-3.5 rounded-2xl cursor-pointer border transition-all ${
                  isSelected
                    ? 'bg-cyan-950/40 border-cyan-400/80 shadow-[0_0_20px_rgba(0,240,255,0.15)] ring-1 ring-cyan-400/50'
                    : 'bg-black/30 border-white/5 hover:border-cyan-500/30 hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="flex items-center space-x-2 mb-1.5">
                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border ${getProtocolColor(
                          p.protocol
                        )}`}
                      >
                        {p.protocol}
                      </span>
                      {p.security && p.security !== 'none' && (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-purple-950/50 text-purple-300 border border-purple-500/30">
                          {p.security}
                        </span>
                      )}
                    </div>
                    <h3 className="text-xs font-bold text-slate-200 truncate group-hover:text-cyan-300 transition-colors">
                      {p.name}
                    </h3>
                    <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                      {p.server}:{p.port}
                    </div>
                  </div>

                  <div className="flex flex-col items-end space-y-2">
                    {getLatencyBadge(p.latency)}

                    <div className="flex items-center space-x-1.5">
                      {isSelected && (
                        <div className="p-1 rounded-full bg-cyan-400 text-black shadow-[0_0_10px_rgba(0,240,255,0.4)]">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProfile(p.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all"
                        title="Delete Profile"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (embedded) {
    return <div className="flex-1 flex flex-col h-full overflow-hidden p-6 max-w-5xl mx-auto w-full">{content}</div>;
  }

  return (
    <div className="fixed inset-y-11 right-0 w-80 sm:w-96 bg-[#0B0F19]/95 border-l border-cyan-500/20 backdrop-blur-2xl z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      {content}
    </div>
  );
};
