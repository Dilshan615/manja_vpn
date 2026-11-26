import React from 'react';
import {
  LayoutDashboard,
  Server,
  Sliders,
  BarChart3,
  Terminal,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { VpnStatus } from '../types/vpn';

export type ActiveTab = 'dashboard' | 'servers' | 'config' | 'history' | 'logs' | 'settings';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  status?: VpnStatus;
  serverCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  status,
  serverCount = 0,
}) => {
  const isConnected = status?.state === 'Connected';
  const isConnecting = status?.state === 'Connecting';

  const navItems = [
    {
      id: 'dashboard' as ActiveTab,
      label: 'DASHBOARD',
      icon: LayoutDashboard,
      color: 'text-cyan-400',
      activeBg: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]',
    },
    {
      id: 'servers' as ActiveTab,
      label: 'SERVER NODES',
      icon: Server,
      badge: typeof serverCount === 'number' ? serverCount : 0,
      color: 'text-purple-400',
      activeBg: 'bg-purple-500/15 border-purple-400/40 text-purple-300 shadow-[0_0_15px_rgba(139,92,246,0.15)]',
    },
    {
      id: 'config' as ActiveTab,
      label: 'SMART MODE',
      icon: Sliders,
      color: 'text-sky-400',
      activeBg: 'bg-sky-500/15 border-sky-400/40 text-sky-300 shadow-[0_0_15px_rgba(56,189,248,0.15)]',
    },
    {
      id: 'history' as ActiveTab,
      label: 'DATA HISTORY',
      icon: BarChart3,
      color: 'text-emerald-400',
      activeBg: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)]',
    },
    {
      id: 'logs' as ActiveTab,
      label: 'CONSOLE LOGS',
      icon: Terminal,
      color: 'text-amber-400',
      activeBg: 'bg-amber-500/15 border-amber-400/40 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.15)]',
    },
    {
      id: 'settings' as ActiveTab,
      label: 'SETTINGS',
      icon: Settings,
      color: 'text-pink-400',
      activeBg: 'bg-pink-500/15 border-pink-400/40 text-pink-300 shadow-[0_0_15px_rgba(236,72,153,0.15)]',
    },
  ];

  return (
    <aside
      className={`relative z-30 flex flex-col justify-between border-r border-white/5 bg-[#07090E] transition-all duration-300 select-none ${
        collapsed ? 'w-14' : 'w-44 sm:w-48'
      }`}
    >
      {/* Brand & Mini-Logo */}
      <div className="p-2.5 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center space-x-2 overflow-hidden">
          <div className="flex-shrink-0 relative flex items-center justify-center w-7 h-7 rounded-xl bg-black/60 border border-cyan-500/30 shadow-[0_0_15px_rgba(0,240,255,0.2)] overflow-hidden">
            <img src="/app-icon.png" alt="Manja VPN" className="w-4 h-4 object-contain" />
            <span
              className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-black ${
                isConnected
                  ? 'bg-emerald-400 animate-pulse'
                  : isConnecting
                  ? 'bg-amber-400 animate-ping'
                  : 'bg-slate-500'
              }`}
            />
          </div>
          {!collapsed && (
            <div className="flex flex-col truncate">
              <span className="text-xs font-black tracking-widest bg-gradient-to-r from-cyan-400 via-sky-300 to-purple-400 bg-clip-text text-transparent truncate">
                MANJA VPN
              </span>
              <span className="text-[9px] font-mono tracking-wider text-slate-400 truncate">
                FAST & SECURE
              </span>
            </div>
          )}
        </div>

        <button
          onClick={onToggleCollapse}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 px-2 py-2.5 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center rounded-xl font-mono text-[11px] transition-all ${
                collapsed ? 'justify-center p-2.5' : 'justify-between px-2.5 py-2'
              } border ${
                isActive
                  ? item.activeBg
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
              }`}
              title={collapsed ? item.label : undefined}
            >
              <div className="flex items-center space-x-2.5 overflow-hidden">
                <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? item.color : 'text-slate-400'}`} />
                {!collapsed && (
                  <span className={`tracking-wider truncate ${isActive ? 'font-bold' : ''}`}>
                    {item.label}
                  </span>
                )}
              </div>

              {!collapsed && item.badge !== undefined && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Live Status Pill */}
      <div className="p-2.5 border-t border-white/5">
        <div
          className={`flex items-center rounded-xl p-2 border transition-all ${
            isConnected
              ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
              : isConnecting
              ? 'bg-amber-950/30 border-amber-500/30 text-amber-300'
              : 'bg-black/30 border-white/5 text-slate-400'
          } ${collapsed ? 'justify-center' : 'justify-between'}`}
        >
          <div className="flex items-center space-x-1.5 truncate">
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${
                isConnected
                  ? 'bg-emerald-400 animate-ping'
                  : isConnecting
                  ? 'bg-amber-400 animate-bounce'
                  : 'bg-slate-600'
              }`}
            />
            {!collapsed && (
              <span className="text-[10px] font-mono font-bold tracking-wider truncate">
                {isConnected
                  ? 'Connected'
                  : isConnecting
                  ? 'Connecting...'
                  : 'Disconnected'}
              </span>
            )}
          </div>
          {!collapsed && isConnected && status?.uptime_secs !== undefined && (
            <span className="text-[10px] font-mono text-emerald-400 font-bold">
              {Math.floor(status.uptime_secs / 60)}m {status.uptime_secs % 60}s
            </span>
          )}
        </div>
      </div>
    </aside>
  );
};
export default Sidebar;
