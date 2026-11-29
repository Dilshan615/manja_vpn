import { useState, useEffect } from 'react';
import { VpnProfile, AppSettings, DataSessionRecord } from '../types/vpn';

const DEFAULT_SETTINGS: AppSettings = {
  preset: 'normal_mode',
  mode: 'tun',
  socksPort: 10808,
  httpPort: 10809,
  clashApiPort: 9090,
  bypassLan: true,
  strictRoute: false,
  killSwitch: false,
  enableWarp: false,
  enableMultiplex: false,
  dnsProvider: 'cloudflare',
  customDns: '',
  autoConnectOnLaunch: false,
  launchOnStartup: false,
  minimizeToTrayOnClose: true,
  systemProxyMode: true,
  blockAdsAndTrackers: true,
  localSocksPort: 10808,
  localHttpPort: 10809,
  allowLanConnections: false,
};

const DEFAULT_PROFILES: VpnProfile[] = [];

export function useVpnStorage() {
  const [profiles, setProfiles] = useState<VpnProfile[]>(() => {
    try {
      const saved = localStorage.getItem('manja_vpn_profiles');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return DEFAULT_PROFILES;
    } catch {
      return DEFAULT_PROFILES;
    }
  });

  const [activeProfileId, setActiveProfileId] = useState<string | null>(() => {
    try {
      if (profiles.length === 0) {
        localStorage.removeItem('manja_active_profile_id');
        return null;
      }
      const saved = localStorage.getItem('manja_active_profile_id');
      if (saved && profiles.some((p) => p.id === saved)) {
        return saved;
      }
      return profiles[0].id;
    } catch {
      return null;
    }
  });

  const [history, setHistory] = useState<DataSessionRecord[]>(() => {
    try {
      const saved = localStorage.getItem('manja_vpn_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('manja_vpn_profiles', JSON.stringify(profiles));
    } catch (e) {
      console.error(e);
    }
  }, [profiles]);

  useEffect(() => {
    try {
      if (activeProfileId) {
        localStorage.setItem('manja_active_profile_id', activeProfileId);
      } else {
        localStorage.removeItem('manja_active_profile_id');
      }
    } catch (e) {
      console.error(e);
    }
  }, [activeProfileId]);

  useEffect(() => {
    try {
      localStorage.setItem('manja_vpn_history', JSON.stringify(history));
    } catch (e) {
      console.error(e);
    }
  }, [history]);

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('manja_vpn_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        const validPresets: AppSettings['preset'][] = [
          'normal_mode',
          'warp_mode',
        ];
        const resolvedPreset: NonNullable<AppSettings['preset']> = validPresets.includes(parsed.preset)
          ? parsed.preset
          : parsed.preset === 'ai_unlock' || parsed.enableWarp
          ? 'warp_mode'
          : 'normal_mode';

        const resolvedMode = 'tun';
        const resolvedStrict = false;
        const resolvedWarp = resolvedPreset === 'warp_mode';

        const validDns = ['cloudflare', 'google', 'quad9', 'custom'].includes(parsed.dnsProvider)
          ? parsed.dnsProvider
          : 'cloudflare';

        const resolvedSocksPort =
          Number(parsed.localSocksPort) > 1024
            ? Number(parsed.localSocksPort)
            : Number(parsed.socksPort) > 1024
            ? Number(parsed.socksPort)
            : DEFAULT_SETTINGS.socksPort;
        const resolvedHttpPort =
          Number(parsed.localHttpPort) > 1024
            ? Number(parsed.localHttpPort)
            : Number(parsed.httpPort) > 1024
            ? Number(parsed.httpPort)
            : DEFAULT_SETTINGS.httpPort;

        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          preset: resolvedPreset,
          mode: resolvedMode,
          strictRoute: resolvedStrict,
          enableWarp: resolvedWarp,
          socksPort: resolvedSocksPort,
          httpPort: resolvedHttpPort,
          localSocksPort: resolvedSocksPort,
          localHttpPort: resolvedHttpPort,
          clashApiPort: Number(parsed.clashApiPort) > 1024 ? Number(parsed.clashApiPort) : DEFAULT_SETTINGS.clashApiPort,
          bypassLan: parsed.bypassLan !== undefined ? Boolean(parsed.bypassLan) : true,
          dnsProvider: validDns,
        };
      }
      return DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('manja_vpn_settings', JSON.stringify(settings));
    } catch (e) {
      console.error(e);
    }
  }, [settings]);

  const addSessionRecord = (record: DataSessionRecord) => {
    setHistory((prev) => [record, ...prev.slice(0, 99)]);
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem('manja_vpn_history');
    } catch (e) {
      console.error(e);
    }
  };

  const clearEphemeralSession = () => {
    try {
      sessionStorage.clear();
    } catch (e) {
      console.error(e);
    }
  };

  const lockProfileInPlace = (id: string, encryptedCode: string) => {
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              id: p.id,
              name: p.name,
              protocol: p.protocol,
              server: 'LOCKED_NODE',
              port: 443,
              isLockedCode: true,
              encryptedCode,
              latency: p.latency,
              createdAt: p.createdAt,
            }
          : p
      )
    );
  };

  const addProfile = (newProfile: VpnProfile) => {
    setProfiles((prev) => [newProfile, ...prev]);
    setActiveProfileId(newProfile.id);
  };

  const removeProfile = (id: string) => {
    setProfiles((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      if (activeProfileId === id) {
        setActiveProfileId(updated.length > 0 ? updated[0].id : null);
      }
      return updated;
    });
  };

  const updateProfileLatency = (id: string, latency: number) => {
    setProfiles((prev) =>
      prev.map((p) => (p.id === id ? { ...p, latency } : p))
    );
  };

  const updateSettings = (partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    try {
      localStorage.setItem('manja_vpn_settings', JSON.stringify(DEFAULT_SETTINGS));
    } catch (e) {
      console.error(e);
    }
  };

  return {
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
  };
}
