import { VpnProfile } from '../types/vpn';

function safeAtob(str: string): string {
  try {
    let clean = str.replace(/-/g, '+').replace(/_/g, '/');
    while (clean.length % 4) {
      clean += '=';
    }
    return atob(clean);
  } catch (e) {
    return '';
  }
}

export function parseShareLink(
  raw: string,
  meta?: { isLockedCode?: boolean; encryptedCode?: string }
): VpnProfile | null {
  const link = raw.trim();
  if (!link) return null;

  const attachMeta = (prof: VpnProfile | null): VpnProfile | null => {
    if (!prof) return null;
    if (meta?.isLockedCode) {
      prof.isLockedCode = true;
    }
    if (meta?.encryptedCode) {
      prof.encryptedCode = meta.encryptedCode;
    }
    return prof;
  };

  // 1. JSON Sing-box Outbound or Complete Config
  if (link.startsWith('{')) {
    try {
      const parsed = JSON.parse(link);
      const outbound = parsed.outbounds ? parsed.outbounds[0] : parsed;
      return attachMeta({
        id: 'prof_' + Math.random().toString(36).substring(2, 9),
        name: outbound.tag || 'Custom JSON Profile',
        protocol: (outbound.type || 'custom') as any,
        server: outbound.server || '127.0.0.1',
        port: outbound.server_port || 443,
        rawConfig: outbound,
        createdAt: Date.now(),
      });
    } catch (e) {
      // not valid JSON
    }
  }

  // 2. VLESS Link: vless://uuid@server:port?key=val#tag
  if (link.startsWith('vless://')) {
    try {
      const parsedUrl = new URL(link);
      const uuid = decodeURIComponent(parsedUrl.username).trim();
      const server = parsedUrl.hostname.replace(/^\[|\]$/g, '').trim();
      const port = parseInt(parsedUrl.port || '443', 10);
      if (!uuid || !server || isNaN(port) || port <= 0 || port > 65535) {
        return null;
      }
      const tag = decodeURIComponent(parsedUrl.hash.replace(/^#/, '')).trim() || `VLESS ${server}`;

      const params = parsedUrl.searchParams;
      const pbk = (params.get('pbk') || params.get('publicKey') || '').trim();
      let security = (params.get('security') || 'none').toLowerCase().trim();
      if (pbk) {
        security = 'reality';
      } else if (security === 'xtls') {
        security = 'tls';
      }
      const insecureParam = params.get('insecure') || params.get('allowInsecure');
      const insecure = insecureParam !== null ? (insecureParam === '1' || insecureParam === 'true') : true;

      const rawAlpn = params.get('alpn') || '';
      const alpn = rawAlpn
        ? decodeURIComponent(rawAlpn)
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean)
        : undefined;

      let rawType = (params.get('type') || params.get('net') || 'tcp').toLowerCase().trim();
      if (rawType === 'xhttp' || rawType === 'splithttp') {
        rawType = 'httpupgrade';
      }
      const headerType = (params.get('headerType') || 'none').toLowerCase().trim();
      const sni = (params.get('sni') || params.get('peer') || '').trim();
      const host = (params.get('host') || params.get('authority') || '').trim();
      const path = decodeURIComponent(params.get('path') || '').trim();
      const serviceName = decodeURIComponent(params.get('serviceName') || '').trim();

      return attachMeta({
        id: 'prof_' + Math.random().toString(36).substring(2, 9),
        name: tag,
        protocol: 'vless',
        server,
        port,
        uuid,
        network: rawType,
        headerType,
        security,
        insecure,
        sni,
        fp: (params.get('fp') || params.get('fingerprint') || 'chrome').trim(),
        alpn,
        flow: (params.get('flow') || '').trim(),
        pbk,
        sid: (params.get('sid') || params.get('shortId') || '').trim(),
        spx: decodeURIComponent(params.get('spx') || params.get('spiderX') || '').trim(),
        path,
        host,
        serviceName,
        createdAt: Date.now(),
      });
    } catch (e) {
      console.error('Failed to parse vless link:', e);
    }
  }

  // 3. VMess Link: vmess://base64json
  if (link.startsWith('vmess://')) {
    try {
      const base64Data = link.slice(8);
      const decoded = safeAtob(base64Data);
      if (decoded) {
        const json = JSON.parse(decoded);
        const insecure = json.insecure !== undefined ? (json.insecure === true || json.insecure === '1' || json.insecure === 1) : true;
        const rawAlpn = json.alpn || '';
        const alpn =
          typeof rawAlpn === 'string' && rawAlpn.trim()
            ? rawAlpn.split(',').map((a: string) => a.trim()).filter(Boolean)
            : Array.isArray(rawAlpn)
            ? rawAlpn
            : undefined;
        return attachMeta({
          id: 'prof_' + Math.random().toString(36).substring(2, 9),
          name: json.ps || `VMess ${json.add}`,
          protocol: 'vmess',
          server: json.add,
          port: parseInt(json.port, 10),
          uuid: json.id,
          network: (json.net || 'tcp').toLowerCase(),
          headerType: (json.type || 'none').toLowerCase(),
          security: (json.tls || 'none').toLowerCase(),
          insecure,
          sni: json.sni || json.host || '',
          fp: json.fp || 'chrome',
          alpn,
          path: json.path || '',
          host: json.host || '',
          serviceName: json.path || '',
          createdAt: Date.now(),
        });
      }
    } catch (e) {
      console.error('Failed to parse vmess link:', e);
    }
  }

  // 4. Trojan Link: trojan://password@server:port?key=val#tag
  if (link.startsWith('trojan://')) {
    try {
      const parsedUrl = new URL(link);
      const password = parsedUrl.username;
      const server = parsedUrl.hostname;
      const port = parseInt(parsedUrl.port || '443', 10);
      const tag = decodeURIComponent(parsedUrl.hash.replace(/^#/, '')) || `Trojan ${server}`;
      const params = parsedUrl.searchParams;
      const insecureParam = params.get('insecure') || params.get('allowInsecure');
      const insecure = insecureParam !== null ? (insecureParam === '1' || insecureParam === 'true') : true;

      const rawAlpn = params.get('alpn') || '';
      const alpn = rawAlpn
        ? decodeURIComponent(rawAlpn)
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean)
        : undefined;

      return attachMeta({
        id: 'prof_' + Math.random().toString(36).substring(2, 9),
        name: tag,
        protocol: 'trojan',
        server,
        port,
        password,
        network: (params.get('type') || 'tcp').toLowerCase(),
        headerType: (params.get('headerType') || 'none').toLowerCase(),
        security: (params.get('security') || 'tls').toLowerCase(),
        insecure,
        sni: params.get('sni') || params.get('peer') || '',
        fp: params.get('fp') || 'chrome',
        alpn,
        path: params.get('path') || '',
        host: params.get('host') || '',
        serviceName: params.get('serviceName') || '',
        createdAt: Date.now(),
      });
    } catch (e) {
      console.error('Failed to parse trojan link:', e);
    }
  }

  // 5. Shadowsocks Link: ss://base64(method:password)@server:port#tag OR ss://base64
  if (link.startsWith('ss://')) {
    try {
      const parsedUrl = new URL(link);
      let method = '';
      let password = '';
      let server = parsedUrl.hostname;
      let port = parseInt(parsedUrl.port || '8388', 10);
      let tag = decodeURIComponent(parsedUrl.hash.replace(/^#/, '')) || `Shadowsocks ${server}`;

      if (parsedUrl.username && !parsedUrl.password) {
        // ss://base64(method:password)@server:port
        const decodedUserInfo = safeAtob(parsedUrl.username);
        const [m, p] = decodedUserInfo.split(':');
        method = m;
        password = p;
      } else if (parsedUrl.username && parsedUrl.password) {
        method = parsedUrl.username;
        password = parsedUrl.password;
      } else {
        // Whole string might be base64
        const rawPart = link.slice(5).split('#')[0];
        const decoded = safeAtob(rawPart);
        const match = decoded.match(/^(.*?):(.*?)@(.*?):(\d+)$/);
        if (match) {
          method = match[1];
          password = match[2];
          server = match[3];
          port = parseInt(match[4], 10);
        }
      }

      return attachMeta({
        id: 'prof_' + Math.random().toString(36).substring(2, 9),
        name: tag,
        protocol: 'shadowsocks',
        server,
        port,
        password,
        method: method || '2022-blake3-aes-128-gcm',
        createdAt: Date.now(),
      });
    } catch (e) {
      console.error('Failed to parse shadowsocks link:', e);
    }
  }

  return null;
}
