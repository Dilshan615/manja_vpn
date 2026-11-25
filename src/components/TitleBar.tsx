import React from 'react';
import { appWindow } from '@tauri-apps/api/window';
import { Minus, Square, X, Shield, Terminal, Settings2 } from 'lucide-react';

interface TitleBarProps {
  onToggleDrawer: (tab: 'servers' | 'settings' | 'logs') => void;
  activeDrawer: string | null;
  mode: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({ onToggleDrawer, activeDrawer, mode }) => {
  const handleMinimize = async () => {
    try {
      await appWindow.minimize();
    } catch (e) {
      console.error(e);
    }
  };

  const handleMaximize = async () => {
    try {
      const isMax = await appWindow.isMaximized();
      if (isMax) {
        await appWindow.unmaximize();
      } else {
        await appWindow.maximize();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleClose = async () => {
    try {
      await appWindow.close();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div
      data-tauri-drag-region
      className="h-11 w-full bg-[#07090E]/90 border-b border-cyan-500/15 backdrop-blur-md flex items-center justify-between px-3 select-none z-50 fixed top-0 left-0"
    >
      {/* Brand & Status Indicator */}
      <div className="flex items-center space-x-2.5 pointer-events-none">
        <div className="relative flex items-center justify-center w-7 h-7 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.25)]">
          <Shield className="w-4 h-4 text-cyan-300 animate-pulse" />
          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-cyan-400 ring-2 ring-black animate-ping" />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-black tracking-widest bg-gradient-to-r from-cyan-400 via-sky-300 to-purple-400 bg-clip-text text-transparent">
            MANJA // VPN
          </span>
          <span className="text-[9px] font-mono tracking-wider text-slate-400 uppercase -mt-0.5">
            NEURAL PROXY [{mode.toUpperCase()}]
          </span>
        </div>
      </div>

      {/* Center Navigation Shortcuts */}
      <div className="flex items-center space-x-1" data-tauri-drag-region="false">
        <button
          onClick={() => onToggleDrawer('servers')}
          className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-all flex items-center space-x-1.5 ${
            activeDrawer === 'servers'
              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-[0_0_10px_rgba(0,240,255,0.2)]'
              : 'bg-black/30 text-slate-400 border-white/5 hover:text-cyan-400 hover:border-cyan-500/30'
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
          <span>SERVERS</span>
        </button>

        <button
          onClick={() => onToggleDrawer('settings')}
          className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-all flex items-center space-x-1.5 ${
            activeDrawer === 'settings'
              ? 'bg-purple-500/20 text-purple-300 border-purple-500/50 shadow-[0_0_10px_rgba(139,92,246,0.2)]'
              : 'bg-black/30 text-slate-400 border-white/5 hover:text-purple-400 hover:border-purple-500/30'
          }`}
        >
          <Settings2 className="w-3 h-3" />
          <span>CONFIG</span>
        </button>

        <button
          onClick={() => onToggleDrawer('logs')}
          className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-all flex items-center space-x-1.5 ${
            activeDrawer === 'logs'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
              : 'bg-black/30 text-slate-400 border-white/5 hover:text-emerald-400 hover:border-emerald-500/30'
          }`}
        >
          <Terminal className="w-3 h-3" />
          <span>CONSOLE</span>
        </button>
      </div>

      {/* Windows Controls */}
      <div className="flex items-center space-x-1" data-tauri-drag-region="false">
        <button
          onClick={handleMinimize}
          className="w-8 h-7 flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          title="Minimize"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleMaximize}
          className="w-8 h-7 flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          title="Maximize/Restore"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={handleClose}
          className="w-8 h-7 flex items-center justify-center rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/20 transition-colors"
          title="Close (terminates core)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
