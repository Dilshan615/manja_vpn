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

export function parseShareLink(raw: string): VpnProfile | null {
  const link = raw.trim();
  if (!link) return null;

  // 1. JSON Sing-box Outbound or Complete Config
  if (link.startsWith('{')) {
    try {
      const parsed = JSON.parse(link);
      const outbound = parsed.outbounds ? parsed.outbounds[0] : parsed;
      return {
        id: 'prof_' + Math.random().toString(36).substring(2, 9),
        name: outbound.tag || 'Sing-Box JSON Profile',
        protocol: (outbound.type || 'custom') as any,
        server: outbound.server || '127.0.0.1',
        port: outbound.server_port || 443,
        rawConfig: outbound,
        createdAt: Date.now(),
      };
    } catch (e) {
      // not valid JSON
    }
  }

  // 2. VLESS Link: vless://uuid@server:port?key=val#tag
  if (link.startsWith('vless://')) {
    try {
      const parsedUrl = new URL(link);
      const uuid = parsedUrl.username;
      const server = parsedUrl.hostname;
      const port = parseInt(parsedUrl.port || '443', 10);
      const tag = decodeURIComponent(parsedUrl.hash.replace(/^#/, '')) || `VLESS ${server}`;

      const params = parsedUrl.searchParams;
      const pbk = params.get('pbk') || params.get('publicKey') || '';
      let security = params.get('security') || 'none';
      if (pbk) {
        security = 'reality';
      }
      const insecureParam = params.get('insecure') || params.get('allowInsecure');
      const insecure = insecureParam !== null ? (insecureParam === '1' || insecureParam === 'true') : true;

      return {
        id: 'prof_' + Math.random().toString(36).substring(2, 9),
        name: tag,
        protocol: 'vless',
        server,
        port,
        uuid,
        network: params.get('type') || 'tcp',
        security,
        insecure,
        sni: params.get('sni') || '',
        fp: params.get('fp') || 'chrome',
        flow: params.get('flow') || '',
        pbk,
        sid: params.get('sid') || params.get('shortId') || '',
        path: params.get('path') || '',
        host: params.get('host') || '',
        serviceName: params.get('serviceName') || '',
        createdAt: Date.now(),
      };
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
        return {
          id: 'prof_' + Math.random().toString(36).substring(2, 9),
          name: json.ps || `VMess ${json.add}`,
          protocol: 'vmess',
          server: json.add,
          port: parseInt(json.port, 10),
          uuid: json.id,
          network: json.net || 'tcp',
          security: json.tls || 'none',
          insecure,
          sni: json.sni || json.host || '',
          fp: json.fp || 'chrome',
          path: json.path || '',
          host: json.host || '',
          createdAt: Date.now(),
        };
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

      return {
        id: 'prof_' + Math.random().toString(36).substring(2, 9),
        name: tag,
        protocol: 'trojan',
        server,
        port,
        password,
        network: params.get('type') || 'tcp',
        security: params.get('security') || 'tls',
        insecure,
        sni: params.get('sni') || '',
        fp: params.get('fp') || 'chrome',
        path: params.get('path') || '',
        host: params.get('host') || '',
        createdAt: Date.now(),
      };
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

      return {
        id: 'prof_' + Math.random().toString(36).substring(2, 9),
        name: tag,
        protocol: 'shadowsocks',
        server,
        port,
        password,
        method: method || '2022-blake3-aes-128-gcm',
        createdAt: Date.now(),
      };
    } catch (e) {
      console.error('Failed to parse shadowsocks link:', e);
    }
  }

  return null;
}
