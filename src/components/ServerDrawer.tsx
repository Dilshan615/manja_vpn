import React, { useState } from 'react';
import { VpnProfile } from '../types/vpn';
import { Server, Zap, Trash2, Check, Clipboard, Plus, Shield } from 'lucide-react';

interface ServerDrawerProps {
  profiles: VpnProfile[];
  activeProfileId: string | null;
  onSelectProfile: (id: string) => void;
  onImportClipboard: () => void;
  onDeleteProfile: (id: string) => void;
  onPingAll: () => void;
  isOpen: boolean;
  onClose: () => void;
}

export const ServerDrawer: React.FC<ServerDrawerProps> = ({
  profiles,
  activeProfileId,
  onSelectProfile,
  onImportClipboard,
  onDeleteProfile,
  onPingAll,
  isOpen,
  onClose,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [showManual, setShowManual] = useState(false);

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
        <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
          {latency} ms
        </span>
      );
    }
    if (latency < 280) {
      return (
        <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-500/30">
          {latency} ms
        </span>
      );
    }
    return (
      <span className="text-[10px] font-mono font-bold text-rose-400 bg-rose-950/40 px-1.5 py-0.5 rounded border border-rose-500/30">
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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-11 right-0 w-80 sm:w-96 bg-[#0B0F19]/95 border-l border-cyan-500/20 backdrop-blur-2xl z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      {/* Header */}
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
          <button
            onClick={onClose}
            className="text-xs font-mono text-slate-400 hover:text-white px-2 py-1"
          >
            ESC
          </button>
        </div>
      </div>

      {/* Action Buttons */}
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

      {/* Manual Input Dropdown */}
      {showManual && (
        <div className="p-3 bg-black/60 border-b border-white/10 space-y-2">
          <textarea
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Paste vless://, vmess://, trojan://, ss:// or sing-box JSON outbound..."
            className="w-full h-20 text-xs font-mono p-2 rounded-lg bg-[#07090E] border border-cyan-500/30 text-slate-200 focus:outline-none focus:border-cyan-400 resize-none"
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
            className="w-full py-1.5 bg-gradient-to-r from-cyan-600 to-purple-600 rounded-lg text-xs font-mono font-bold text-white shadow-md hover:opacity-90"
          >
            IMPORT NODE
          </button>
        </div>
      )}

      {/* Server List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {profiles.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-3">
            <Shield className="w-10 h-10 stroke-1 text-slate-600" />
            <p className="text-xs font-mono">No nodes imported yet.</p>
            <p className="text-[11px] text-slate-400">
              Import a share link (VLESS / VMess / Trojan / Shadowsocks) from your clipboard.
            </p>
          </div>
        ) : (
          profiles.map((p) => {
            const isSelected = p.id === activeProfileId;
            return (
              <div
                key={p.id}
                onClick={() => onSelectProfile(p.id)}
                className={`group relative p-3 rounded-xl cursor-pointer border transition-all ${isSelected
                    ? 'bg-cyan-950/40 border-cyan-400/80 shadow-[0_0_15px_rgba(0,240,255,0.2)]'
                    : 'bg-black/30 border-white/5 hover:border-cyan-500/30 hover:bg-white/[0.02]'
                  }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="flex items-center space-x-1.5 mb-1">
                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${getProtocolColor(
                          p.protocol
                        )}`}
                      >
                        {p.protocol}
                      </span>
                      <h3 className="text-xs font-bold text-slate-200 truncate group-hover:text-cyan-300 transition-colors">
                        {p.name}
                      </h3>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      {p.server}:{p.port}
                    </div>
                  </div>

                  <div className="flex flex-col items-end space-y-1.5">
                    {getLatencyBadge(p.latency)}

                    <div className="flex items-center space-x-1">
                      {isSelected && (
                        <div className="p-1 rounded-full bg-cyan-400 text-black">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProfile(p.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all"
                        title="Delete Profile"
                      >
                        <Trash2 className="w-3 h-3" />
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
};
