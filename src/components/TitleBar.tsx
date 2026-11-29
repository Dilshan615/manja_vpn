import React, { useState, useEffect } from 'react';
import { appWindow } from '@tauri-apps/api/window';
import { invoke } from '@tauri-apps/api/tauri';
import { Minus, Square, Copy, X } from 'lucide-react';
import { VpnStatus } from '../types/vpn';

interface TitleBarProps {
  status: VpnStatus;
  mode: string;
  onBeforeClose?: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({ status, mode, onBeforeClose }) => {
  const [isMax, setIsMax] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    let unlistenResize: (() => void) | null = null;

    const checkMaximized = async () => {
      try {
        const m = await appWindow.isMaximized();
        if (isMounted) setIsMax(m);
      } catch {
        // Outside Tauri
      }
    };
    checkMaximized();

    appWindow.onResized(async () => {
      try {
        const m = await appWindow.isMaximized();
        if (isMounted) setIsMax(m);
      } catch {
        // Outside Tauri
      }
    }).then((unsub) => {
      unlistenResize = unsub;
    }).catch(() => {});

    return () => {
      isMounted = false;
      if (unlistenResize) {
        try {
          unlistenResize();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleMinimize = async () => {
    try {
      await appWindow.hide();
    } catch (e) {
      console.error('Minimize error:', e);
    }
  };

  const handleMaximize = async () => {
    try {
      await appWindow.toggleMaximize();
      const m = await appWindow.isMaximized();
      setIsMax(m);
    } catch (e) {
      console.error('Maximize error:', e);
    }
  };

  const handleClose = async () => {
    try {
      if (onBeforeClose) {
        onBeforeClose();
      }
      await invoke('shutdown_and_wipe_app');
    } catch {
      try {
        await appWindow.close();
      } catch (e) {
        console.error('Close error:', e);
      }
    }
  };

  const stateStr = status?.state || 'Disconnected';
  const isConnected = stateStr === 'Connected';
  const isConnecting = stateStr === 'Connecting';
  const safeMode = (mode || 'system_proxy').toUpperCase();

  return (
    <div className="h-11 w-full bg-[#07090E] border-b border-cyan-500/15 flex items-center justify-between px-3 select-none z-50 fixed top-0 left-0">
      {/* Brand & Draggable Area */}
      <div
        data-tauri-drag-region
        className="flex-1 h-full flex items-center justify-between pr-4 cursor-default"
      >
        <div className="flex items-center space-x-2.5 pointer-events-none">
          <div className="relative flex items-center justify-center w-6 h-6 rounded-lg bg-black/60 border border-cyan-500/30 overflow-hidden">
            <img src="/app-icon.png" alt="Manja VPN" className="w-4 h-4 object-contain" />
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-black tracking-widest bg-gradient-to-r from-cyan-400 via-sky-300 to-purple-400 bg-clip-text text-transparent">
              MANJA // VPN
            </span>
            <span className="text-[9px] font-mono tracking-wider text-slate-400 uppercase px-1.5 py-0.5 rounded bg-black/40 border border-white/5">
              {safeMode}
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
            {status?.active_server ? status.active_server.name : 'NO GATEWAY SELECTED'}
          </span>
        </div>
      </div>

      {/* Window Controls (Isolated from drag) */}
      <div className="flex items-center space-x-1 z-50">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleMinimize();
          }}
          className="w-8 h-7 flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          title="Minimize to System Tray"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleMaximize();
          }}
          className="w-8 h-7 flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          title={isMax ? 'Restore Down' : 'Maximize / Full Screen'}
        >
          {isMax ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleClose();
          }}
          className="w-8 h-7 flex items-center justify-center rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/20 transition-colors"
          title="Close to System Tray"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
export default TitleBar;
