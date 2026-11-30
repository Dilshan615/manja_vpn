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

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * NetMod (NM) Dedicated Encrypted & Base64 Configuration Parser Module
 * Supports nm:// and netmod:// links, parsing standard, JSON, and encrypted payloads safely into memory.
 */
export function parseNetModLink(raw: string): VpnProfile | null {
  const clean = raw.trim();
  if (!clean.toLowerCase().startsWith('nm://') && !clean.toLowerCase().startsWith('netmod://')) {
    return null;
  }

  const payload = clean.replace(/^(nm|netmod):\/\//i, '').trim();
  if (!payload) return null;

  // Try decoding base64 (including double-encoded or URL-encoded NetMod payloads)
  let decoded = safeAtob(payload);
  if (!decoded) {
    try {
      decoded = safeAtob(decodeURIComponent(payload)) || payload;
    } catch {
      decoded = payload;
    }
  } else if (
    !decoded.includes('://') &&
    !decoded.trim().startsWith('{') &&
    !decoded.includes('=')
  ) {
    const secondPass = safeAtob(decoded.trim());
    if (secondPass && (secondPass.includes('://') || secondPass.trim().startsWith('{') || secondPass.includes('='))) {
      decoded = secondPass.trim();
    }
  }

  // 1. Decoded is a wrapped standard URI (vless://, vmess://, trojan://, ss://, or sing-box JSON)
  if (
    decoded.startsWith('vless://') ||
    decoded.startsWith('vmess://') ||
    decoded.startsWith('trojan://') ||
    decoded.startsWith('ss://') ||
    decoded.startsWith('{')
  ) {
    const prof = parseShareLink(decoded);
    if (prof) {
      prof.isNetMod = true;
      prof.netModPayload = clean;
      if (!prof.name.toLowerCase().includes('nm') && !prof.name.toLowerCase().includes('netmod')) {
        prof.name = `[NM] ${prof.name}`;
      }
      return prof;
    }
  }

  // 2. Decoded is NetMod JSON configuration object
  try {
    const json = JSON.parse(decoded);
    if (typeof json === 'object' && json !== null) {
      const mode = (json.Mode || json.mode || json.type || json.protocol || 'vless').toLowerCase();
      const server = (json.Server || json.server || json.Host || json.host || json.add || '').trim();
      const port = parseInt(json.Port || json.port || json.server_port || '443', 10);
      const uuid = (json.UUID || json.uuid || json.id || '').trim();
      const password = (json.Password || json.password || json.pass || '').trim();
      const sni = (json.SNI || json.sni || json.ServerName || json.peer || '').trim();
      const host = (json.Host || json.host || json.authority || '').trim();
      const path = (json.Path || json.path || '/').trim();
      const net = (json.Type || json.type || json.Net || json.net || json.network || 'tcp').toLowerCase();
      const security = (json.Security || json.security || json.tls || (json.PublicKey || json.pbk ? 'reality' : 'none')).toLowerCase();
      const pbk = (json.PublicKey || json.publicKey || json.pbk || '').trim();
      const sid = (json.ShortId || json.shortId || json.sid || '').trim();
      const flow = (json.Flow || json.flow || '').trim();
      const remark = json.Remark || json.remark || json.Name || json.name || json.ps || `NetMod ${server}`;

      if (server && !isNaN(port) && port > 0 && port <= 65535) {
        return {
          id: 'prof_' + Math.random().toString(36).substring(2, 9),
          name: `[NM] ${remark}`,
          protocol: (mode === 'vmess' ? 'vmess' : mode === 'trojan' ? 'trojan' : mode === 'shadowsocks' ? 'shadowsocks' : 'vless') as any,
          server,
          port,
          uuid: uuid || undefined,
          password: password || undefined,
          network: net,
          security: pbk ? 'reality' : security,
          insecure: true,
          sni: sni || host || server,
          host: host || sni,
          path,
          pbk: pbk || undefined,
          sid: sid || undefined,
          flow: flow && flow.toLowerCase().startsWith('xtls-rprx') ? flow : undefined,
          fp: json.Fingerprint || json.fp || 'chrome',
          isNetMod: true,
          netModPayload: clean,
          createdAt: Date.now(),
        };
      }
    }
  } catch {
    // not JSON
  }

  // 3. Decoded is URL query string format: server=...&port=...&uuid=...
  if (decoded.includes('=') && (decoded.includes('server') || decoded.includes('host') || decoded.includes('uuid'))) {
    try {
      const params = new URLSearchParams(decoded);
      const server = (params.get('server') || params.get('host') || params.get('add') || '').trim();
      const port = parseInt(params.get('port') || '443', 10);
      const uuid = (params.get('uuid') || params.get('id') || '').trim();
      const proto = (params.get('protocol') || params.get('mode') || 'vless').toLowerCase();
      const remark = params.get('name') || params.get('remark') || `NetMod ${server}`;
      if (server && !isNaN(port) && port > 0) {
        return {
          id: 'prof_' + Math.random().toString(36).substring(2, 9),
          name: `[NM] ${remark}`,
          protocol: proto as any,
          server,
          port,
          uuid,
          sni: params.get('sni') || server,
          path: params.get('path') || '/',
          network: params.get('type') || params.get('net') || 'tcp',
          security: params.get('security') || 'tls',
          isNetMod: true,
          netModPayload: clean,
          createdAt: Date.now(),
        };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export function parseShareLink(
  raw: string,
  meta?: { isLockedCode?: boolean; encryptedCode?: string }
): VpnProfile | null {
  const link = raw.trim();
  if (!link) return null;

  // Dedicated NetMod (nm://) URI handling
  if (link.toLowerCase().startsWith('nm://') || link.toLowerCase().startsWith('netmod://')) {
    return parseNetModLink(link);
  }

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
      if (!outbound || !outbound.type) return null;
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
      if (!UUID_REGEX.test(uuid)) {
        console.warn('VLESS rejected: invalid UUID format:', uuid);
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
      } else if (security === 'reality' && !pbk) {
        security = 'none';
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
      const rawFlow = (params.get('flow') || '').trim();
      const flow = rawFlow.toLowerCase().startsWith('xtls-rprx') ? rawFlow : undefined;
      const rawSid = (params.get('sid') || params.get('shortId') || '').trim();
      const sid = rawSid || undefined;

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
        flow,
        pbk: pbk || undefined,
        sid,
        spx: decodeURIComponent(params.get('spx') || params.get('spiderX') || '').trim() || undefined,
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
        const uuid = (json.id || '').trim();
        const server = (json.add || '').trim();
        const port = parseInt(json.port, 10);
        if (!uuid || !server || isNaN(port) || port <= 0 || port > 65535) {
          return null;
        }
        if (!UUID_REGEX.test(uuid)) {
          console.warn('VMess rejected: invalid UUID format:', uuid);
          return null;
        }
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
          name: json.ps || `VMess ${server}`,
          protocol: 'vmess',
          server,
          port,
          uuid,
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
      const password = decodeURIComponent(parsedUrl.username).trim();
      const server = parsedUrl.hostname.replace(/^\[|\]$/g, '').trim();
      const port = parseInt(parsedUrl.port || '443', 10);
      if (!password || !server || isNaN(port) || port <= 0 || port > 65535) {
        return null;
      }
      const tag = decodeURIComponent(parsedUrl.hash.replace(/^#/, '')).trim() || `Trojan ${server}`;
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
      let server = parsedUrl.hostname.replace(/^\[|\]$/g, '').trim();
      let port = parseInt(parsedUrl.port || '8388', 10);
      let tag = decodeURIComponent(parsedUrl.hash.replace(/^#/, '')).trim() || `Shadowsocks ${server}`;

      if (parsedUrl.username && !parsedUrl.password) {
        // ss://base64(method:password)@server:port
        const decodedUserInfo = safeAtob(parsedUrl.username);
        const [m, p] = decodedUserInfo.split(':');
        method = (m || '').trim();
        password = (p || '').trim();
      } else if (parsedUrl.username && parsedUrl.password) {
        method = decodeURIComponent(parsedUrl.username).trim();
        password = decodeURIComponent(parsedUrl.password).trim();
      } else {
        // Whole string might be base64
        const rawPart = link.slice(5).split('#')[0];
        const decoded = safeAtob(rawPart);
        const match = decoded.match(/^(.*?):(.*?)@(.*?):(\d+)$/);
        if (match) {
          method = match[1].trim();
          password = match[2].trim();
          server = match[3].replace(/^\[|\]$/g, '').trim();
          port = parseInt(match[4], 10);
        }
      }

      if (!password || !server || isNaN(port) || port <= 0 || port > 65535) {
        return null;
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
