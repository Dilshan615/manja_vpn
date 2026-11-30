import React, { useState, useEffect, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { listen } from '@tauri-apps/api/event';
import { TitleBar } from './components/TitleBar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { HeroConnectionHub } from './components/HeroConnectionHub';
import { LiveTelemetry } from './components/LiveTelemetry';
import { ServerDrawer } from './components/ServerDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SettingsScreen } from './components/SettingsScreen';
import { LogDrawer } from './components/LogDrawer';
import { DataHistoryScreen } from './components/DataHistoryScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useVpnStorage } from './hooks/useVpnStorage';
import { parseShareLink } from './utils/linkParser';
import { generateSingBoxConfig, validateProfile } from './utils/configGenerator';
import { VpnStatus, TrafficDataPoint, DataSessionRecord, DynamicNetworkEnv, VpnProfile } from './types/vpn';
import { Wifi, Cpu, ShieldCheck, Lock, Loader2, XCircle } from 'lucide-react';

export const App: React.FC = () => {
  const {
    profiles,
    activeProfileId,
    setActiveProfileId,
    addProfile,
    removeProfile,
    updateProfileLatency,
    settings,
    updateSettings,
    resetSettings,
    history,
    addSessionRecord,
    clearHistory,
    clearEphemeralSession,
    lockProfileInPlace,
  } = useVpnStorage();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [logs, setLogs] = useState<string[]>([
    `[System] Manja VPN started at ${new Date().toLocaleTimeString()}`,
    `[System] Ready to connect.`,
  ]);
  const [status, setStatus] = useState<VpnStatus>({
    state: 'Disconnected',
    uptime_secs: 0,
    active_server: null,
    error_message: null,
  });

  const [uploadSpeed, setUploadSpeed] = useState<number>(0);
  const [downloadSpeed, setDownloadSpeed] = useState<number>(0);
  const [trafficHistory, setTrafficHistory] = useState<TrafficDataPoint[]>([]);
  const [publicIp, setPublicIp] = useState<string>('Checking...');
  const [isIpMasked, setIsIpMasked] = useState<boolean>(true);
  const [loadingOverlayMsg, setLoadingOverlayMsg] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const connectionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Session data accumulation refs
  const sessionStartTimeRef = useRef<number | null>(null);
  const accumulatedDownRef = useRef<number>(0);
  const accumulatedUpRef = useRef<number>(0);
  const prevStatusStateRef = useRef<string>('Disconnected');

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;
  const statusRef = useRef(status);
  statusRef.current = status;

  const sessionContextRef = useRef({
    activeProfileId,
    activeProfile,
    mode: settings.mode,
    addSessionRecord,
  });
  sessionContextRef.current = {
    activeProfileId,
    activeProfile,
    mode: settings.mode,
    addSessionRecord,
  };

  const handleConnectToggleRef = useRef<() => void>();

  // Append log helper that works synchronously
  const appendLog = useCallback((msg: string) => {
    if (!msg) return;
    const lower = msg.toLowerCase();
    // Filter out normal disconnect, socket shutdown, and context canceled log noise
    if (
      lower.includes('use of closed network connection') ||
      lower.includes('dns: lookup failed') ||
      lower.includes('connection reset by peer') ||
      lower.includes('broken pipe') ||
      lower.includes('operation canceled') ||
      lower.includes('context canceled') ||
      lower.includes('ws: close')
    ) {
      return;
    }
    setLogs((prev) => [...prev.slice(-400), msg]);
  }, []);

  // Fetch Public IP
  const fetchPublicIp = useCallback(async () => {
    try {
      const res = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
      const data = await res.json();
      if (data && data.ip) {
        setPublicIp(data.ip);
        return;
      }
    } catch {
      // Fallback
    }

    try {
      const res2 = await fetch('https://ifconfig.me/all.json', { cache: 'no-store' });
      const data2 = await res2.json();
      if (data2 && data2.ip_addr) {
        setPublicIp(data2.ip_addr);
      }
    } catch {
      // Offline or blocked
    }
  }, []);

  // Top-level unconditioned event listeners mounted once on app startup (StrictMode-safe)
  useEffect(() => {
    let isCancelled = false;
    fetchPublicIp();

    // Dynamic zero-config hardware & port initialization on startup
    invoke<DynamicNetworkEnv>('get_dynamic_network_env')
      .then((env) => {
        if (isCancelled || !env) return;
        updateSettings({
          socksPort: env.socks_port,
          httpPort: env.http_port,
          clashApiPort: env.clash_api_port,
          localSocksPort: env.socks_port,
          localHttpPort: env.http_port,
        });
        appendLog(
          `[System] Dynamic network initialized (Interface: ${env.local_interface_ip}, SOCKS: ${env.socks_port}, HTTP: ${env.http_port}, API: ${env.clash_api_port}).`
        );
      })
      .catch(() => {
        // Fallback outside Tauri
      });

    let unlistenState: (() => void) | null = null;
    let unlistenError: (() => void) | null = null;
    let unlistenLog: (() => void) | null = null;
    let unlistenIp: (() => void) | null = null;
    let unlistenTrayToggle: (() => void) | null = null;

    listen<VpnStatus>('vpn-state-changed', (event) => {
      if (isCancelled || !event.payload) return;
      const nextState = event.payload.state;
      const prevState = prevStatusStateRef.current;
      prevStatusStateRef.current = nextState;

      setStatus(event.payload);

      if (nextState === 'Connected' || nextState === 'Disconnected' || nextState === 'Error') {
        if (connectionTimeoutRef.current) {
          clearTimeout(connectionTimeoutRef.current);
          connectionTimeoutRef.current = null;
        }
        setLoadingOverlayMsg(null);
      }

      // Session start
      if (nextState === 'Connected' && prevState !== 'Connected') {
        sessionStartTimeRef.current = Date.now();
        accumulatedDownRef.current = 0;
        accumulatedUpRef.current = 0;
        setTimeout(fetchPublicIp, 1200);
      }

      // Session ended -> Save session bandwidth record and reset live buffers
      if (prevState === 'Connected' && nextState !== 'Connected') {
        const ctx = sessionContextRef.current;
        const startTime = sessionStartTimeRef.current || Date.now() - 5000;
        const durationSecs = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        const sessionRecord: DataSessionRecord = {
          id: 'sess_' + Math.random().toString(36).substring(2, 9),
          serverId: event.payload.active_server?.id || ctx.activeProfileId || 'unknown',
          serverName: event.payload.active_server?.name || ctx.activeProfile?.name || 'Direct / Fallback',
          protocol: event.payload.active_server?.protocol || ctx.activeProfile?.protocol || 'vless',
          mode: ctx.mode,
          startTime,
          endTime: Date.now(),
          durationSecs,
          totalDownloadBytes: accumulatedDownRef.current,
          totalUploadBytes: accumulatedUpRef.current,
        };
        ctx.addSessionRecord(sessionRecord);
        sessionStartTimeRef.current = null;
        accumulatedDownRef.current = 0;
        accumulatedUpRef.current = 0;
        setTrafficHistory([]);
        setUploadSpeed(0);
        setDownloadSpeed(0);
      }
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenState = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] vpn-state-changed: ${String(err)}`);
      });

    listen<string>('vpn-error', (event) => {
      if (isCancelled || !event.payload) return;
      if (connectionTimeoutRef.current) {
        clearTimeout(connectionTimeoutRef.current);
        connectionTimeoutRef.current = null;
      }
      setLoadingOverlayMsg(null);
      setStatus((prev) => ({
        ...prev,
        state: 'Error',
        error_message: event.payload,
      }));
      appendLog(`[CRITICAL_ERROR] ${event.payload}`);
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenError = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] vpn-error: ${String(err)}`);
      });

    listen<string>('vpn-log', (event) => {
      if (isCancelled || !event.payload) return;
      appendLog(event.payload);
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenLog = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] vpn-log: ${String(err)}`);
      });

    listen<string>('vpn-verified-ip', (event) => {
      if (isCancelled || !event.payload) return;
      setPublicIp(event.payload);
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenIp = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] vpn-verified-ip: ${String(err)}`);
      });

    listen('tray-toggle-vpn', () => {
      if (isCancelled) return;
      appendLog('[System Tray] Toggle VPN requested via Tray menu.');
      handleConnectToggleRef.current?.();
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenTrayToggle = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] tray-toggle-vpn: ${String(err)}`);
      });

    const onUnhandledError = (e: ErrorEvent) => {
      console.error('[Window Unhandled Error]:', e.error);
      appendLog(`[SYSTEM UNHANDLED ERROR] ${e.message}`);
    };
    const onUnhandledRejection = (e: PromiseRejectionEvent) => {
      console.error('[Window Unhandled Rejection]:', e.reason);
      appendLog(`[SYSTEM PROMISE REJECTION] ${String(e.reason)}`);
    };
    const onBeforeUnload = () => {
      clearEphemeralSession();
    };
    window.addEventListener('error', onUnhandledError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('beforeunload', onBeforeUnload);

    const ipInterval = setInterval(() => {
      if (statusRef.current.state === 'Connected') {
        fetchPublicIp();
      }
    }, 15000);

    return () => {
      isCancelled = true;
      window.removeEventListener('error', onUnhandledError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (unlistenTrayToggle) unlistenTrayToggle();
      if (unlistenState) unlistenState();
      if (unlistenError) unlistenError();
      if (unlistenLog) unlistenLog();
      if (unlistenIp) unlistenIp();
      clearInterval(ipInterval);
    };
  }, [fetchPublicIp, appendLog]);

  // Sync VPN status polling for uptime and state integrity
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const s = await invoke<VpnStatus>('get_vpn_status');
        setStatus(s);
      } catch {
        // Dev outside Tauri
      }
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Clash API Traffic Polling via WebSocket / HTTP fallback
  useEffect(() => {
    let ws: WebSocket | null = null;
    let fallbackInterval: any = null;

    if (status.state === 'Connected') {
      const port = status.clash_api_port || settings.clashApiPort || 9090;
      try {
        ws = new WebSocket(`ws://127.0.0.1:${port}/traffic`);
        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            const upBytes = data.up || 0;
            const downBytes = data.down || 0;

            accumulatedDownRef.current += downBytes;
            accumulatedUpRef.current += upBytes;

            const up = Math.round(upBytes / 1024);
            const down = Math.round(downBytes / 1024);
            setUploadSpeed(up);
            setDownloadSpeed(down);
            setTrafficHistory((prev) => [
              ...prev.slice(-30),
              { time: new Date().toLocaleTimeString(), upload: up, download: down },
            ]);
          } catch {
            // JSON parse error
          }
        };

        ws.onerror = () => {
          if (!fallbackInterval) {
            fallbackInterval = setInterval(async () => {
              try {
                const res = await fetch(`http://127.0.0.1:${port}/traffic`);
                const data = await res.json();
                const upBytes = data.up || 0;
                const downBytes = data.down || 0;

                accumulatedDownRef.current += downBytes;
                accumulatedUpRef.current += upBytes;

                const up = Math.round(upBytes / 1024);
                const down = Math.round(downBytes / 1024);
                setUploadSpeed(up);
                setDownloadSpeed(down);
                setTrafficHistory((prev) => [
                  ...prev.slice(-30),
                  { time: new Date().toLocaleTimeString(), upload: up, download: down },
                ]);
              } catch {
                setUploadSpeed(0);
                setDownloadSpeed(0);
              }
            }, 1000);
          }
        };
      } catch {
        // Socket instantiation error
      }
    } else {
      setUploadSpeed(0);
      setDownloadSpeed(0);
      setTrafficHistory([]);
    }

    return () => {
      if (ws) ws.close();
      if (fallbackInterval) clearInterval(fallbackInterval);
    };
  }, [status.state, status.clash_api_port, settings.clashApiPort]);

  const abortActiveOperation = useCallback(async (reason?: string) => {
    if (connectionTimeoutRef.current) {
      clearTimeout(connectionTimeoutRef.current);
      connectionTimeoutRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLoadingOverlayMsg(null);
    try {
      await invoke('stop_vpn');
    } catch {
      // Ignore stop error on abort
    }
    if (reason) {
      appendLog(`[System] ${reason}`);
      setStatus((prev) => ({
        ...prev,
        state: 'Error',
        error_message: reason,
      }));
    } else {
      setStatus((prev) => ({
        ...prev,
        state: 'Disconnected',
        error_message: null,
      }));
    }
  }, [appendLog]);

  const startWithSettings = async (targetProfile: any, targetSettings: typeof settings) => {
    const validation = validateProfile(targetProfile);
    if (!validation.valid) {
      const err = `Invalid server configuration: ${validation.error}`;
      appendLog(`[UI ERROR] ${err}`);
      setStatus((prev) => ({
        ...prev,
        state: 'Error',
        error_message: err,
      }));
      setLoadingOverlayMsg(null);
      return;
    }

    if (connectionTimeoutRef.current) {
      clearTimeout(connectionTimeoutRef.current);
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoadingOverlayMsg('Optimizing Tunnel...');
    setStatus((prev) => ({ ...prev, state: 'Connecting', error_message: null }));
    appendLog(`[System] Connecting to ${targetProfile.name}...`);

    // Strict 10-second AbortController watchdog
    connectionTimeoutRef.current = setTimeout(() => {
      if (statusRef.current.state === 'Connecting' && !controller.signal.aborted) {
        abortActiveOperation('Connection timed out after 10 seconds. Please check your server or try again.');
      }
    }, 10000);

    try {
      let dynamicSettings = { ...targetSettings };
      try {
        const env = await invoke<DynamicNetworkEnv>('get_dynamic_network_env');
        if (controller.signal.aborted) return;
        if (env) {
          dynamicSettings = {
            ...dynamicSettings,
            socksPort: env.socks_port,
            httpPort: env.http_port,
            clashApiPort: env.clash_api_port,
            localSocksPort: env.socks_port,
            localHttpPort: env.http_port,
          };
          updateSettings({
            socksPort: env.socks_port,
            httpPort: env.http_port,
            clashApiPort: env.clash_api_port,
            localSocksPort: env.socks_port,
            localHttpPort: env.http_port,
          });
        }
      } catch {
        // Fallback if invoke unavailable
      }

      if (controller.signal.aborted) return;

      const generatedConfig = generateSingBoxConfig(targetProfile, dynamicSettings);
      const configJson = JSON.stringify(generatedConfig, null, 2);

      const needsBackendDecryption =
        Boolean(targetProfile.isLockedCode && targetProfile.encryptedCode) ||
        Boolean(targetProfile.isNetMod && targetProfile.netModPayload && (!targetProfile.uuid && !targetProfile.password));

      const serverInfo = {
        id: targetProfile.id,
        name: targetProfile.name,
        server: needsBackendDecryption ? 'LOCKED_NODE' : targetProfile.server,
        port: targetProfile.port || 443,
        protocol: targetProfile.protocol,
        mode: dynamicSettings.mode,
        kill_switch: dynamicSettings.killSwitch,
        system_proxy: dynamicSettings.systemProxyMode !== false,
        bypass_lan: Boolean(dynamicSettings.bypassLan),
        encrypted_code: needsBackendDecryption
          ? targetProfile.encryptedCode || targetProfile.netModPayload || null
          : null,
      };

      await invoke('start_vpn', { configJson, serverInfo });
    } catch (err: any) {
      if (controller.signal.aborted) return;
      if (connectionTimeoutRef.current) {
        clearTimeout(connectionTimeoutRef.current);
        connectionTimeoutRef.current = null;
      }
      setLoadingOverlayMsg(null);
      const errorStr = String(err);
      appendLog(`[UI ERROR] Failed to start VPN: ${errorStr}`);
      setStatus((prev) => ({
        ...prev,
        state: 'Error',
        error_message: errorStr,
      }));
    }
  };

  const isConfigLocked =
    status.state === 'Connected' || status.state === 'Connecting' || Boolean(loadingOverlayMsg);

  const handleSmartSettingsChange = async (
    partial: Partial<typeof settings>,
    _autoReconnect: boolean = false
  ) => {
    if (statusRef.current.state === 'Connected' || statusRef.current.state === 'Connecting') {
      appendLog('[UI LOCKED] Disconnect VPN to modify settings or servers.');
      return;
    }
    setLoadingOverlayMsg('Syncing Configuration...');
    updateSettings(partial);
    const merged = { ...settings, ...partial };
    appendLog(`[UI] Switched connection mode to: ${(merged.preset || merged.mode).toUpperCase()}`);
    setTimeout(() => {
      setLoadingOverlayMsg((prev) => (prev === 'Syncing Configuration...' ? null : prev));
    }, 350);
  };

  // Connect / Disconnect Handler
  const handleConnectToggle = async () => {
    appendLog(`[UI] Connect button clicked (current state: ${status.state})...`);

    if (status.state === 'Connected' || status.state === 'Connecting') {
      if (connectionTimeoutRef.current) {
        clearTimeout(connectionTimeoutRef.current);
        connectionTimeoutRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setLoadingOverlayMsg('Disconnecting & Clearing Ephemeral Config...');
      try {
        appendLog('[UI] Requesting stop_vpn from Rust backend...');
        await invoke('stop_vpn');
        setTrafficHistory([]);
        setUploadSpeed(0);
        setDownloadSpeed(0);
        appendLog('[System] Disconnected and temporary runtime config wiped clean.');
      } catch (err: any) {
        appendLog(`[UI ERROR] Failed to stop VPN: ${String(err)}`);
        console.error('Stop error:', err);
      } finally {
        setLoadingOverlayMsg(null);
      }
      return;
    }

    if (!activeProfile) {
      appendLog('[UI WARN] No server profile selected. Switching to servers tab.');
      alert('No server node selected. Please import or select a server node first.');
      setActiveTab('servers');
      return;
    }

    const validation = validateProfile(activeProfile);
    if (!validation.valid) {
      const errMsg = `Cannot connect: ${validation.error}`;
      appendLog(`[UI ERROR] ${errMsg}`);
      alert(errMsg);
      setActiveTab('servers');
      return;
    }

    await startWithSettings(activeProfile, settings);
  };

  // Ping Server Helper (Supports both standard profiles and irreversible Locked Codes via in-memory Rust probe)
  const handlePingProfile = async (profile: any) => {
    try {
      const targetAddr =
        profile.isLockedCode && profile.encryptedCode ? profile.encryptedCode : profile.server;
      const latency = await invoke<number>('ping_server', {
        address: targetAddr,
        port: profile.port || 443,
      });
      updateProfileLatency(profile.id, latency);
      return latency;
    } catch (e) {
      updateProfileLatency(profile.id, 999);
      return 999;
    }
  };

  const handlePingAll = async () => {
    appendLog('[System] Initiating latency diagnostic for all configured gateways...');
    for (const p of profiles) {
      await handlePingProfile(p);
    }
    appendLog('[System] Ping diagnostics completed across all nodes.');
  };

  handleConnectToggleRef.current = handleConnectToggle;

  // Import from clipboard (Supports both standard VLESS/VMess/Trojan/SS links and One-Way Encrypted Locked Codes)
  const handleImportClipboard = async () => {
    if (isConfigLocked) {
      appendLog('[UI LOCKED] Disconnect VPN to modify settings or servers.');
      return;
    }
    setLoadingOverlayMsg('Validating Server Code...');
    try {
      const rawText = (await navigator.clipboard.readText()).trim();
      if (!rawText) {
        alert('Clipboard is empty. Please copy a valid server link or locked code.');
        return;
      }

      if (
        rawText.startsWith('manja://') ||
        rawText.startsWith('manjavpn://') ||
        rawText.startsWith('MVPN1-')
      ) {
        try {
          const meta = await invoke<{
            is_locked: boolean;
            name: string;
            protocol: string;
            security: string;
            network: string;
            encrypted_code: string;
          }>('inspect_locked_link', { inputLink: rawText });

          if (meta && meta.is_locked) {
            const lockedProfile: VpnProfile = {
              id: 'prof_' + Math.random().toString(36).substring(2, 9),
              name: meta.name || 'Locked Gateway',
              protocol: (meta.protocol || 'vless') as any,
              server: 'LOCKED_NODE',
              port: 443,
              security: meta.security || 'reality',
              network: meta.network || 'tcp',
              isLockedCode: true,
              encryptedCode: meta.encrypted_code,
              createdAt: Date.now(),
            };
            addProfile(lockedProfile);
            handlePingProfile(lockedProfile);
            setActiveTab('servers');
            appendLog(
              `[UI] Successfully imported Protected Locked Code: "${lockedProfile.name}" (${lockedProfile.protocol.toUpperCase()})`
            );
            return;
          }
        } catch (lockErr: any) {
          alert('Locked Code Error: ' + String(lockErr));
          return;
        }
      }

      const parsed = parseShareLink(rawText);
      if (parsed) {
        addProfile(parsed);
        handlePingProfile(parsed);
        setActiveTab('servers');
        appendLog(
          `[UI] Successfully imported profile: "${parsed.name}" (${parsed.protocol.toUpperCase()})`
        );
      } else {
        alert(
          'Invalid share link format. Supported: nm:// (NetMod), manja:// (Locked Code), vless://, vmess://, trojan://, ss://, or JSON configuration'
        );
      }
    } catch (e: any) {
      appendLog(`[UI ERROR] Failed to read clipboard: ${String(e)}`);
      alert('Failed to read clipboard: ' + e);
    } finally {
      setTimeout(() => {
        setLoadingOverlayMsg(null);
      }, 250);
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#07090E] text-slate-100 font-sans select-none relative">
      {/* Frameless Cyberpunk Custom TitleBar */}
      <TitleBar
        status={status}
        mode={
          settings?.preset === 'warp_mode' || settings?.enableWarp
            ? 'AI & WORK MODE (WARP)'
            : 'NORMAL MODE'
        }
        onBeforeClose={() => {
          clearEphemeralSession();
        }}
      />

      {/* Full-Screen Blocking Modal Loading Overlay */}
      {loadingOverlayMsg && (
        <div className="fixed inset-0 top-11 z-50 flex flex-col items-center justify-center bg-black/75 backdrop-blur-sm select-none">
          <div className="p-6 rounded-2xl bg-[#0B0F19] border border-cyan-500/40 shadow-[0_0_35px_rgba(0,240,255,0.2)] flex flex-col items-center space-y-3.5 max-w-xs w-full mx-4">
            <div className="relative flex items-center justify-center">
              <div className="w-12 h-12 rounded-full border-2 border-cyan-500/20 animate-ping absolute" />
              <Loader2 className="w-9 h-9 text-cyan-400 animate-spin" />
            </div>
            <div className="text-center space-y-1">
              <div className="text-sm font-bold tracking-wide text-slate-100">
                {loadingOverlayMsg}
              </div>
              <div className="text-[11px] text-slate-400">
                Please wait while Manja VPN configures your secure connection.
              </div>
            </div>
            {status.state === 'Connecting' && (
              <button
                type="button"
                onClick={() => abortActiveOperation('Connection cancelled by user.')}
                className="mt-1 flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-300 text-xs font-mono transition-all"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Layout: Collapsible Sidebar + Dynamic View Area */}
      <div
        className={`flex flex-1 mt-11 h-[calc(100vh-2.75rem)] overflow-hidden ${
          loadingOverlayMsg ? 'pointer-events-none select-none' : ''
        }`}
      >
        {/* Modern Collapsible Left Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          collapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          status={status}
          serverCount={profiles.length}
        />

        {/* Dynamic Content Panel */}
        <main className="flex-1 h-full overflow-hidden flex flex-col bg-[#07090E] relative">
          <ErrorBoundary fallbackTab={() => setActiveTab('dashboard')} onErrorLog={appendLog}>
            {activeTab === 'dashboard' && (
              <div className="flex-1 p-3.5 sm:p-4 overflow-y-auto flex flex-col justify-between max-w-3xl mx-auto w-full space-y-2.5">
                {/* Active Node Quick Banner */}
                <div className="flex items-center justify-between px-3.5 py-2 rounded-2xl bg-black/40 border border-cyan-500/10 shadow-[0_0_15px_rgba(0,240,255,0.03)]">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="p-2 rounded-xl bg-cyan-950/40 border border-cyan-500/20 text-cyan-400 shrink-0">
                      <Wifi className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                        SELECTED SERVER
                      </div>
                      <div className="text-xs font-bold text-slate-200 truncate">
                        {activeProfile ? activeProfile.name : 'No Server Selected'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      onClick={() => setActiveTab('config')}
                      title={
                        isConfigLocked
                          ? 'Disconnect VPN to modify settings or servers'
                          : 'Switch Connection Mode'
                      }
                      className={`flex items-center space-x-1.5 text-[11px] font-mono px-2.5 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-300 transition-all ${
                        isConfigLocked ? 'opacity-60' : 'hover:bg-purple-500/20'
                      }`}
                    >
                      {isConfigLocked && <Lock className="w-3 h-3 text-amber-400" />}
                      <span>
                        {settings?.preset === 'warp_mode' || settings?.enableWarp
                          ? 'AI & WORK (WARP)'
                          : 'NORMAL MODE'}
                      </span>
                    </button>
                    <button
                      onClick={() => setActiveTab('servers')}
                      title={
                        isConfigLocked
                          ? 'Disconnect VPN to modify settings or servers'
                          : 'Select Server'
                      }
                      className={`flex items-center space-x-1.5 text-[11px] font-mono px-2.5 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 transition-all ${
                        isConfigLocked ? 'opacity-60' : 'hover:bg-cyan-500/20'
                      }`}
                    >
                      {isConfigLocked && <Lock className="w-3 h-3 text-amber-400" />}
                      <span>SERVERS</span>
                    </button>
                  </div>
                </div>

                {/* Central Hero Connection Hub */}
                <HeroConnectionHub
                  status={status}
                  activeProfile={activeProfile}
                  onConnectToggle={handleConnectToggle}
                  publicIp={publicIp}
                  isIpMasked={isIpMasked}
                  onToggleIpMask={() => setIsIpMasked(!isIpMasked)}
                  onOpenLogs={() => setActiveTab('logs')}
                />

                {/* Live Telemetry Data Gauges & Sparkline */}
                <LiveTelemetry
                  uploadSpeed={uploadSpeed}
                  downloadSpeed={downloadSpeed}
                  history={trafficHistory}
                />

                {/* Bottom Status Bar */}
                <footer className="flex items-center justify-between text-[10px] font-mono text-slate-400 px-2 pt-1 border-t border-white/5">
                  <div className="flex items-center space-x-3">
                    <span className="flex items-center space-x-1">
                      <Cpu className="w-3 h-3 text-cyan-400" />
                      <span>Status: {status.state === 'Connected' ? 'Protected' : 'Standby'}</span>
                    </span>
                    <span className="flex items-center space-x-1">
                      <ShieldCheck className="w-3 h-3 text-purple-400" />
                      <span>DNS: {(settings?.dnsProvider || 'Cloudflare').toUpperCase()}</span>
                    </span>
                  </div>
                  <div>MANJA VPN // SECURE CLIENT</div>
                </footer>
              </div>
            )}

            {activeTab === 'servers' && (
              <ServerDrawer
                embedded
                profiles={profiles}
                activeProfileId={activeProfileId}
                isLocked={isConfigLocked}
                onSelectProfile={(id) => {
                  if (isConfigLocked) {
                    appendLog('[UI LOCKED] Disconnect VPN to modify settings or servers.');
                    return;
                  }
                  setActiveProfileId(id);
                  appendLog(`[UI] Active profile changed to: "${profiles.find((p) => p.id === id)?.name}"`);
                }}
                onImportClipboard={handleImportClipboard}
                onDeleteProfile={(id) => {
                  if (isConfigLocked) {
                    appendLog('[UI LOCKED] Disconnect VPN to modify settings or servers.');
                    return;
                  }
                  removeProfile(id);
                }}
                onPingAll={handlePingAll}
                onLockProfile={(id, encryptedCode) => {
                  lockProfileInPlace(id, encryptedCode);
                  appendLog('[UI] Profile permanently locked with One-Way Encryption.');
                }}
              />
            )}

            {activeTab === 'config' && (
              <SettingsDrawer
                embedded
                settings={settings}
                onUpdateSettings={handleSmartSettingsChange}
                isConnected={isConfigLocked}
              />
            )}

            {activeTab === 'history' && (
              <DataHistoryScreen
                history={history}
                onClearHistory={clearHistory}
              />
            )}

            {activeTab === 'logs' && (
              <LogDrawer
                embedded
                logs={logs}
                onClearLogs={() => setLogs([])}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsScreen
                settings={settings}
                onUpdateSettings={(partial) => handleSmartSettingsChange(partial, false)}
                onResetSettings={resetSettings}
                onClearHistory={clearHistory}
                isLocked={isConfigLocked}
              />
            )}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};

export default App;
