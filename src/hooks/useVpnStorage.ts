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

const DEFAULT_PROFILES: VpnProfile[] = [
  {
    id: 'sample_vless_reality',
    name: 'Singapore Ultra Vision [REALITY]',
    protocol: 'vless',
    server: 'sg1.edge-node.net',
    port: 443,
    uuid: 'a8b2c4d6-1122-3344-5566-778899aabbcc',
    security: 'reality',
    sni: 'itunes.apple.com',
    fp: 'chrome',
    pbk: 'm1YQ2u_9w3j2k1l4m5n6o7p8q9r0s1t2u3v4w5x6y7z',
    sid: '12345678',
    flow: 'xtls-rprx-vision',
    createdAt: Date.now() - 100000,
  },
  {
    id: 'sample_vmess_tokyo',
    name: 'Tokyo Cyber Fast [VMess WS]',
    protocol: 'vmess',
    server: 'jp-hnd.streamline.org',
    port: 443,
    uuid: '99887766-5544-3322-1100-ffeeddccbbaa',
    security: 'tls',
    sni: 'jp-hnd.streamline.org',
    fp: 'chrome',
    network: 'ws',
    path: '/ray',
    createdAt: Date.now() - 50000,
  },
  {
    id: 'sample_trojan_frankfurt',
    name: 'Frankfurt Direct [Trojan TLS]',
    protocol: 'trojan',
    server: 'de-fra.netshield.io',
    port: 443,
    password: 'secure_neural_pass',
    security: 'tls',
    sni: 'de-fra.netshield.io',
    fp: 'chrome',
    createdAt: Date.now() - 20000,
  },
];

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
