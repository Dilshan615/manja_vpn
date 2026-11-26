import { useState, useEffect } from 'react';
import { VpnProfile, AppSettings, DataSessionRecord } from '../types/vpn';

const DEFAULT_SETTINGS: AppSettings = {
  preset: 'ai_unlock',
  mode: 'system_proxy',
  socksPort: 2080,
  httpPort: 2081,
  clashApiPort: 9090,
  bypassLan: true,
  strictRoute: false,
  killSwitch: false,
  enableWarp: true,
  dnsProvider: 'cloudflare',
  customDns: '',
  autoConnectOnLaunch: false,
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
      const saved = localStorage.getItem('manja_active_profile_id');
      return saved || (profiles.length > 0 ? profiles[0].id : null);
    } catch {
      return null;
    }
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('manja_vpn_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        const inferredPreset =
          parsed.preset ||
          (parsed.mode === 'tun' ? 'full_tun' : parsed.enableWarp ? 'ai_unlock' : 'smart');
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          preset: inferredPreset,
          socksPort: 2080,
          clashApiPort: 9090,
          bypassLan: true,
          dnsProvider: 'cloudflare',
        };
      }
      return DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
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
      }
    } catch (e) {
      console.error(e);
    }
  }, [activeProfileId]);

  useEffect(() => {
    try {
      localStorage.setItem('manja_vpn_settings', JSON.stringify(settings));
    } catch (e) {
      console.error(e);
    }
  }, [settings]);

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
      localStorage.setItem('manja_vpn_history', JSON.stringify(history));
    } catch (e) {
      console.error(e);
    }
  }, [history]);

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

  return {
    profiles,
    activeProfileId,
    setActiveProfileId,
    addProfile,
    removeProfile,
    updateProfileLatency,
    settings,
    updateSettings,
    history,
    addSessionRecord,
    clearHistory,
  };
}
