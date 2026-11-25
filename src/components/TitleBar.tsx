import React, { useState, useEffect } from 'react';
import { appWindow } from '@tauri-apps/api/window';
import { Minus, Square, Copy, X, Shield } from 'lucide-react';
import { VpnStatus } from '../types/vpn';

interface TitleBarProps {
  status: VpnStatus;
  mode: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({ status, mode }) => {
  const [isMax, setIsMax] = useState<boolean>(false);

  useEffect(() => {
    const checkMaximized = async () => {
      try {
        const m = await appWindow.isMaximized();
        setIsMax(m);
      } catch {
        // Outside Tauri
      }
    };
    checkMaximized();

    const unlisten = appWindow.onResized(async () => {
      try {
        const m = await appWindow.isMaximized();
        setIsMax(m);
      } catch {
        // Outside Tauri
      }
    });

    return () => {
      unlisten.then((fn) => fn()).catch(() => {});
    };
  }, []);

  const handleMinimize = async () => {
    try {
      await appWindow.minimize();
    } catch (e) {
      console.error(e);
    }
  };

  const handleMaximize = async () => {
    try {
      await appWindow.toggleMaximize();
      const m = await appWindow.isMaximized();
      setIsMax(m);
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

  const isConnected = status.state === 'Connected';
  const isConnecting = status.state === 'Connecting';

  return (
    <div
      data-tauri-drag-region
      className="h-11 w-full bg-[#07090E]/90 border-b border-cyan-500/15 backdrop-blur-md flex items-center justify-between px-3 select-none z-50 fixed top-0 left-0"
    >
      {/* Brand & Status Indicator */}
      <div className="flex items-center space-x-2.5 pointer-events-none">
        <div className="relative flex items-center justify-center w-6 h-6 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400">
          <Shield className="w-3.5 h-3.5 text-cyan-300" />
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-xs font-black tracking-widest bg-gradient-to-r from-cyan-400 via-sky-300 to-purple-400 bg-clip-text text-transparent">
            MANJA // VPN
          </span>
          <span className="text-[9px] font-mono tracking-wider text-slate-400 uppercase px-1.5 py-0.5 rounded bg-black/40 border border-white/5">
            {mode.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Center Status / Server Indicator */}
      <div className="hidden sm:flex items-center space-x-2 pointer-events-none font-mono text-[11px]">
        <span
          className={`w-2 h-2 rounded-full ${
            isConnected
              ? 'bg-emerald-400 animate-pulse'
              : isConnecting
              ? 'bg-amber-400 animate-ping'
              : 'bg-slate-600'
          }`}
        />
        <span className="text-slate-300">
          {status.active_server ? status.active_server.name : 'NO GATEWAY SELECTED'}
        </span>
      </div>

      {/* Window Controls */}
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
          title={isMax ? 'Restore Down' : 'Maximize / Full Screen'}
        >
          {isMax ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
        </button>
        <button
          onClick={handleClose}
          className="w-8 h-7 flex items-center justify-center rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/20 transition-colors"
          title="Close application"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
