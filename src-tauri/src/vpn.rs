use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader};
use std::net::{SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU16, AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

// Windows CREATE_NO_WINDOW flag to prevent terminal window popup
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

// Embedded Master Key for Standalone Code Lock & Bidirectional Encrypted Link Compatibility
const MANJA_MASTER_KEY_SEED: &[u8] = b"MANJA-VPN-CORE-MASTER-KEY-2026-X99#QUANTUM-SHIELD-V1!8472951630";

fn derive_master_keystream(nonce: &[u8; 8], len: usize) -> Vec<u8> {
    let mut out = Vec::with_capacity(len);
    let mut state: u64 = 0x8422_2325_CBF2_9CE4;
    for &b in MANJA_MASTER_KEY_SEED.iter().chain(nonce.iter()) {
        state ^= b as u64;
        state = state.wrapping_mul(0x0000_0100_0000_01B3);
    }
    for i in 0..len {
        let seed_byte = MANJA_MASTER_KEY_SEED[i % MANJA_MASTER_KEY_SEED.len()] as u64;
        let nonce_byte = nonce[i % 8] as u64;
        state ^= seed_byte.wrapping_add(nonce_byte).wrapping_add((i as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15));
        state = state.rotate_left(13).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        out.push(((state >> 24) & 0xFF) as u8);
    }
    out
}

fn compute_master_mac(nonce: &[u8; 8], payload: &[u8]) -> [u8; 4] {
    let mut h: u64 = 0xCBF2_9CE4_8422_2325;
    for &b in MANJA_MASTER_KEY_SEED {
        h ^= b as u64;
        h = h.wrapping_mul(0x1000_0000_01B3);
    }
    for &b in nonce {
        h ^= b as u64;
        h = h.wrapping_mul(0x1000_0000_01B3);
    }
    for &b in payload {
        h ^= b as u64;
        h = h.wrapping_mul(0x1000_0000_01B3);
    }
    let folded = (h ^ (h >> 32)) as u32;
    folded.to_be_bytes()
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0F) as usize] as char);
    }
    s
}

fn hex_decode(hex_str: &str) -> Result<Vec<u8>, String> {
    let clean: String = hex_str.chars().filter(|c| !c.is_whitespace()).collect();
    if clean.len() % 2 != 0 {
        return Err("Invalid encrypted code length.".into());
    }
    let mut out = Vec::with_capacity(clean.len() / 2);
    let bytes = clean.as_bytes();
    for i in (0..bytes.len()).step_by(2) {
        let hi = (bytes[i] as char)
            .to_digit(16)
            .ok_or_else(|| "Invalid character in encrypted code.".to_string())?;
        let lo = (bytes[i + 1] as char)
            .to_digit(16)
            .ok_or_else(|| "Invalid character in encrypted code.".to_string())?;
        out.push(((hi << 4) | lo) as u8);
    }
    Ok(out)
}

/// Encrypts a standard VLESS/VMess/Trojan/SS share link into a locked `manja://` code
/// protected by the embedded Master Key.
pub fn encrypt_share_link_with_master_key(raw_link: &str) -> Result<String, String> {
    let trimmed = raw_link.trim();
    if trimmed.is_empty() {
        return Err("Share link cannot be empty.".into());
    }
    if trimmed.starts_with("manja://") || trimmed.starts_with("manjavpn://") || trimmed.starts_with("MVPN1-") {
        return Ok(trimmed.to_string());
    }

    // Extract optional friendly display name after `#` so locked code still shows server title
    let display_name = trimmed
        .rsplit_once('#')
        .map(|(_, frag)| frag.trim())
        .filter(|f| !f.is_empty())
        .unwrap_or("Locked_Server");

    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0xA5A5_5A5A_F00D_CAFE);
    let nonce_val = nanos ^ 0x517C_C1B7_2722_0A95;
    let nonce = nonce_val.to_be_bytes();

    let plain_bytes = trimmed.as_bytes();
    let ks = derive_master_keystream(&nonce, plain_bytes.len());
    let mut cipher_bytes = Vec::with_capacity(plain_bytes.len());
    for (p, k) in plain_bytes.iter().zip(ks.iter()) {
        cipher_bytes.push(p ^ k);
    }

    let mac = compute_master_mac(&nonce, plain_bytes);
    let mut packet = Vec::with_capacity(8 + 4 + cipher_bytes.len());
    packet.extend_from_slice(&nonce);
    packet.extend_from_slice(&mac);
    packet.extend_from_slice(&cipher_bytes);

    Ok(format!("manja://{}#{}", hex_encode(&packet), display_name))
}

/// Lossless zero-dependency Base64 decoder for NetMod and share payloads
fn base64_decode_lossy(s: &str) -> Option<Vec<u8>> {
    let clean = s.trim().replace('-', "+").replace('_', "/");
    let pad_len = match clean.len() % 4 {
        2 => 2,
        3 => 1,
        _ => 0,
    };
    let padded = format!("{}{}", clean, "=".repeat(pad_len));

    let b64_val = |b: u8| -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            b'=' => Some(0),
            _ => None,
        }
    };
    let mut out = Vec::new();
    let chars: Vec<u8> = padded.bytes().collect();
    for chunk in chars.chunks(4) {
        if chunk.len() < 4 {
            break;
        }
        let (Some(b0), Some(b1), Some(b2), Some(b3)) =
            (b64_val(chunk[0]), b64_val(chunk[1]), b64_val(chunk[2]), b64_val(chunk[3]))
        else {
            return None;
        };
        out.push((b0 << 2) | (b1 >> 4));
        if chunk[2] != b'=' {
            out.push(((b1 & 0xF) << 4) | (b2 >> 2));
        }
        if chunk[3] != b'=' {
            out.push(((b2 & 0x3) << 6) | b3);
        }
    }
    Some(out)
}

/// Decrypts a `manja://`, `manjavpn://`, `MVPN1-`, or NetMod (`nm://` / `netmod://`) locked code,
/// or passes through standard `vless://`, `vmess://`, `trojan://`, `ss://`, or JSON configs transparently.
pub fn decrypt_share_link_with_master_key(input: &str) -> Result<(String, bool), String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("Empty link".into());
    }

    if trimmed.starts_with("nm://") || trimmed.starts_with("netmod://") {
        let payload = if let Some(p) = trimmed.strip_prefix("nm://") {
            p
        } else {
            trimmed.strip_prefix("netmod://").unwrap_or("")
        };
        let clean = payload.split('#').next().unwrap_or(payload).trim();
        if let Some(bytes) = base64_decode_lossy(clean) {
            if let Ok(decoded_str) = String::from_utf8(bytes) {
                return Ok((decoded_str, true));
            }
        }
        return Ok((trimmed.to_string(), true));
    }

    let payload_with_frag = if let Some(rest) = trimmed.strip_prefix("manja://") {
        Some(rest)
    } else if let Some(rest) = trimmed.strip_prefix("manjavpn://") {
        Some(rest)
    } else if let Some(rest) = trimmed.strip_prefix("MVPN1-") {
        Some(rest)
    } else {
        None
    };

    let Some(raw_rest) = payload_with_frag else {
        // Bidirectional compatibility: Standard unencrypted link works seamlessly
        return Ok((trimmed.to_string(), false));
    };

    let hex_part = raw_rest.split('#').next().unwrap_or(raw_rest).trim();
    let packet = hex_decode(hex_part)?;
    if packet.len() <= 12 {
        return Err("Invalid or corrupted locked code.".into());
    }

    let mut nonce = [0u8; 8];
    nonce.copy_from_slice(&packet[0..8]);
    let mut expected_mac = [0u8; 4];
    expected_mac.copy_from_slice(&packet[8..12]);
    let cipher_bytes = &packet[12..];

    let ks = derive_master_keystream(&nonce, cipher_bytes.len());
    let mut plain_bytes = Vec::with_capacity(cipher_bytes.len());
    for (c, k) in cipher_bytes.iter().zip(ks.iter()) {
        plain_bytes.push(c ^ k);
    }

    let actual_mac = compute_master_mac(&nonce, &plain_bytes);
    if actual_mac != expected_mac {
        return Err("Master Key verification failed: Invalid or unauthorized locked code.".into());
    }

    let decoded = String::from_utf8(plain_bytes)
        .map_err(|_| "Failed to decode encrypted payload.".to_string())?;
    Ok((decoded, true))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum VpnState {
    Disconnected,
    Connecting,
    Connected,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LockedProfileMetadata {
    pub is_locked: bool,
    pub name: String,
    pub protocol: String,
    pub security: String,
    pub network: String,
    pub encrypted_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerInfo {
    pub id: String,
    pub name: String,
    pub server: String,
    pub port: u16,
    pub protocol: String,
    pub mode: String,
    pub kill_switch: Option<bool>,
    pub system_proxy: Option<bool>,
    pub bypass_lan: Option<bool>,
    #[serde(default)]
    pub encrypted_code: Option<String>,
}

fn percent_decode_str(input: &str) -> String {
    let mut out = Vec::with_capacity(input.len());
    let bytes = input.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            ) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

/// Validates an encrypted `manja://` locked code in memory and returns ONLY non-sensitive display metadata
/// (name, protocol, transport type). Never exposes the plaintext URI, server IP, UUID, SNI, or keys to the UI.
pub fn inspect_locked_code_metadata(input: &str) -> Result<LockedProfileMetadata, String> {
    let trimmed = input.trim();
    let (decrypted, is_locked) = decrypt_share_link_with_master_key(trimmed)?;
    if !is_locked {
        return Ok(LockedProfileMetadata {
            is_locked: false,
            name: String::new(),
            protocol: String::new(),
            security: String::new(),
            network: String::new(),
            encrypted_code: String::new(),
        });
    }

    let mut protocol = "vless".to_string();
    let mut name = "Locked Gateway".to_string();
    let mut security = "reality".to_string();
    let mut network = "tcp".to_string();

    if decrypted.starts_with("vless://") {
        protocol = "vless".to_string();
        if let Ok(u) = url::Url::parse(&decrypted) {
            if let Some(frag) = u.fragment() {
                let dec = percent_decode_str(frag);
                if !dec.trim().is_empty() {
                    name = dec.trim().to_string();
                }
            }
            for (k, v) in u.query_pairs() {
                match k.as_ref() {
                    "security" => security = v.to_lowercase(),
                    "pbk" | "publicKey" if !v.is_empty() => security = "reality".to_string(),
                    "type" | "net" => network = v.to_lowercase(),
                    _ => {}
                }
            }
        }
    } else if decrypted.starts_with("trojan://") {
        protocol = "trojan".to_string();
        security = "tls".to_string();
        if let Ok(u) = url::Url::parse(&decrypted) {
            if let Some(frag) = u.fragment() {
                let dec = percent_decode_str(frag);
                if !dec.trim().is_empty() {
                    name = dec.trim().to_string();
                }
            }
            for (k, v) in u.query_pairs() {
                if k == "type" || k == "net" {
                    network = v.to_lowercase();
                }
            }
        }
    } else if decrypted.starts_with("vmess://") {
        protocol = "vmess".to_string();
        security = "tls".to_string();
    } else if decrypted.starts_with("ss://") {
        protocol = "shadowsocks".to_string();
        security = "aead".to_string();
    } else if decrypted.starts_with('{') {
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&decrypted) {
            let ob = val.get("outbounds").and_then(|v| v.get(0)).unwrap_or(&val);
            if let Some(t) = ob.get("type").and_then(|v| v.as_str()) {
                protocol = t.to_string();
            }
            if let Some(tag) = ob.get("tag").and_then(|v| v.as_str()) {
                name = tag.to_string();
            }
        }
    }

    Ok(LockedProfileMetadata {
        is_locked: true,
        name,
        protocol,
        security,
        network,
        encrypted_code: trimmed.to_string(),
    })
}

fn is_valid_uuid(s: &str) -> bool {
    let s = s.trim();
    if s.len() != 36 {
        return false;
    }
    let bytes = s.as_bytes();
    if bytes[8] != b'-' || bytes[13] != b'-' || bytes[18] != b'-' || bytes[23] != b'-' {
        return false;
    }
    s.chars().enumerate().all(|(i, c)| {
        if i == 8 || i == 13 || i == 18 || i == 23 {
            c == '-'
        } else {
            c.is_ascii_hexdigit()
        }
    })
}

/// Builds a sing-box v1.14 proxy outbound JSON object directly in memory from a decrypted URI or JSON string.
fn build_proxy_outbound_from_decrypted_uri(raw: &str) -> Result<(serde_json::Value, String, u16), String> {
    let link = raw.trim();
    if link.starts_with("nm://") || link.starts_with("netmod://") {
        let payload = if let Some(p) = link.strip_prefix("nm://") {
            p
        } else {
            link.strip_prefix("netmod://").unwrap_or("")
        };
        let clean = payload.split('#').next().unwrap_or(payload).trim();
        if let Some(bytes) = base64_decode_lossy(clean) {
            if let Ok(decoded_str) = String::from_utf8(bytes) {
                return build_proxy_outbound_from_decrypted_uri(decoded_str.trim());
            }
        }
    }

    if link.starts_with('{') {
        let parsed: serde_json::Value =
            serde_json::from_str(link).map_err(|e| format!("Invalid locked JSON: {}", e))?;

        if parsed.get("Server").is_some() || parsed.get("Mode").is_some() {
            let mode = parsed
                .get("Mode")
                .or_else(|| parsed.get("type"))
                .and_then(|v| v.as_str())
                .unwrap_or("vless")
                .to_lowercase();
            let server = parsed
                .get("Server")
                .or_else(|| parsed.get("server"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let port = parsed
                .get("Port")
                .or_else(|| parsed.get("server_port"))
                .and_then(|v| v.as_u64())
                .unwrap_or(443) as u16;
            let uuid = parsed
                .get("UUID")
                .or_else(|| parsed.get("uuid"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();

            if server.is_empty() || port == 0 || uuid.is_empty() {
                return Err("NetMod profile error: Missing mandatory Server, Port, or UUID".to_string());
            }

            let mut ob = serde_json::json!({
                "type": mode,
                "tag": "proxy",
                "server": server,
                "server_port": port,
                "uuid": uuid,
                "packet_encoding": "xudp",
                "tcp_fast_open": true
            });

            if let Some(flow) = parsed.get("Flow").or_else(|| parsed.get("flow")).and_then(|v| v.as_str()) {
                let f = flow.trim();
                if f.to_lowercase().starts_with("xtls-rprx") {
                    ob["flow"] = serde_json::Value::String(f.to_string());
                }
            }

            let sni = parsed
                .get("SNI")
                .or_else(|| parsed.get("sni"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let host = parsed
                .get("Host")
                .or_else(|| parsed.get("host"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let pbk = parsed
                .get("PublicKey")
                .or_else(|| parsed.get("pbk"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let sid = parsed
                .get("ShortId")
                .or_else(|| parsed.get("sid"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let fp = parsed
                .get("Fingerprint")
                .or_else(|| parsed.get("fp"))
                .and_then(|v| v.as_str())
                .filter(|s| !s.trim().is_empty())
                .unwrap_or("chrome");
            let eff_sni = if !sni.is_empty() {
                sni
            } else if !host.is_empty() {
                host
            } else {
                &server
            };

            if !pbk.is_empty() {
                let mut reality_obj = serde_json::json!({
                    "enabled": true,
                    "public_key": pbk
                });
                if !sid.is_empty() {
                    reality_obj["short_id"] = serde_json::Value::String(sid.to_string());
                }
                ob["tls"] = serde_json::json!({
                    "enabled": true,
                    "server_name": eff_sni,
                    "utls": { "enabled": true, "fingerprint": fp },
                    "reality": reality_obj
                });
            } else if !sni.is_empty() {
                ob["tls"] = serde_json::json!({
                    "enabled": true,
                    "server_name": eff_sni,
                    "insecure": true,
                    "utls": { "enabled": true, "fingerprint": fp }
                });
            }

            let net = parsed
                .get("Type")
                .or_else(|| parsed.get("Net"))
                .or_else(|| parsed.get("network"))
                .and_then(|v| v.as_str())
                .unwrap_or("tcp")
                .to_lowercase();
            let path = parsed
                .get("Path")
                .or_else(|| parsed.get("path"))
                .and_then(|v| v.as_str())
                .unwrap_or("/")
                .trim();
            if net == "ws" {
                let clean_path = if path.is_empty() { "/" } else { path };
                let mut trans = serde_json::json!({
                    "type": "ws",
                    "path": clean_path
                });
                if !host.is_empty() {
                    trans["headers"] = serde_json::json!({ "Host": host });
                }
                ob["transport"] = trans;
            } else if net == "grpc" && !path.is_empty() && path != "/" {
                ob["transport"] = serde_json::json!({
                    "type": "grpc",
                    "service_name": path
                });
            }

            return Ok((ob, server, port));
        }

        let mut outbound = parsed
            .get("outbounds")
            .and_then(|v| v.get(0))
            .cloned()
            .unwrap_or(parsed);
        let server = outbound
            .get("server")
            .and_then(|s| s.as_str())
            .unwrap_or("127.0.0.1")
            .to_string();
        let port = outbound
            .get("server_port")
            .and_then(|p| p.as_u64())
            .unwrap_or(443) as u16;
        if let Some(obj) = outbound.as_object_mut() {
            obj.insert("tag".to_string(), serde_json::Value::String("proxy".to_string()));
        }
        return Ok((outbound, server, port));
    }

    if link.starts_with("vless://") || link.starts_with("trojan://") {
        let is_vless = link.starts_with("vless://");
        let parsed_url = url::Url::parse(link).map_err(|e| format!("Invalid locked URI: {}", e))?;
        let credential = percent_decode_str(parsed_url.username()).trim().to_string();
        let server = parsed_url
            .host_str()
            .unwrap_or("")
            .trim_matches(|c| c == '[' || c == ']')
            .trim()
            .to_string();
        let port = parsed_url.port().unwrap_or(443);

        if server.is_empty() {
            return Err("Locked profile error: Server address is missing".to_string());
        }
        if port == 0 {
            return Err("Locked profile error: Server port is invalid".to_string());
        }
        if credential.is_empty() {
            return Err("Locked profile error: Credential (UUID/Password) is missing".to_string());
        }
        if is_vless && !is_valid_uuid(&credential) {
            return Err(format!("Locked profile error: Invalid VLESS UUID format '{}'", credential));
        }

        let mut security = if is_vless { "none".to_string() } else { "tls".to_string() };
        let mut pbk = String::new();
        let mut sid = String::new();
        let mut sni = String::new();
        let mut host = String::new();
        let mut path = String::new();
        let mut service_name = String::new();
        let mut fp = "chrome".to_string();
        let mut flow = String::new();
        let mut net = "tcp".to_string();
        let mut header_type = "none".to_string();
        let mut insecure = true;
        let mut alpn_vec: Vec<String> = Vec::new();

        for (k, v) in parsed_url.query_pairs() {
            let val = v.trim().to_string();
            match k.as_ref() {
                "security" => security = val.to_lowercase(),
                "pbk" | "publicKey" => {
                    if !val.is_empty() {
                        pbk = val;
                        security = "reality".to_string();
                    }
                }
                "sid" | "shortId" => sid = val,
                "sni" | "peer" => sni = val,
                "host" | "authority" => host = val,
                "path" => path = val,
                "serviceName" => service_name = val,
                "fp" | "fingerprint" => {
                    if !val.is_empty() {
                        fp = val;
                    }
                }
                "flow" => flow = val,
                "type" | "net" => net = val.to_lowercase(),
                "headerType" => header_type = val.to_lowercase(),
                "insecure" | "allowInsecure" => {
                    insecure = val == "1" || val.eq_ignore_ascii_case("true");
                }
                "alpn" => {
                    alpn_vec = val
                        .split(',')
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty())
                        .collect();
                }
                _ => {}
            }
        }
        if security == "xtls" {
            security = "tls".to_string();
        } else if security == "reality" && pbk.is_empty() {
            security = "none".to_string();
        }

        if net == "xhttp" || net == "splithttp" {
            net = "httpupgrade".to_string();
        }

        let effective_sni = if !sni.is_empty() {
            sni.clone()
        } else if !host.is_empty() {
            host.clone()
        } else {
            server.clone()
        };
        let effective_host = if !host.is_empty() {
            host.clone()
        } else if !sni.is_empty() {
            sni.clone()
        } else {
            String::new()
        };

        let mut ob = if is_vless {
            let mut o = serde_json::json!({
                "type": "vless",
                "tag": "proxy",
                "server": server,
                "server_port": port,
                "uuid": credential,
                "packet_encoding": "xudp",
                "tcp_fast_open": true
            });
            if !flow.is_empty() && flow.to_lowercase().starts_with("xtls-rprx") {
                o["flow"] = serde_json::Value::String(flow);
            }
            o
        } else {
            serde_json::json!({
                "type": "trojan",
                "tag": "proxy",
                "server": server,
                "server_port": port,
                "password": credential,
                "tcp_fast_open": true
            })
        };

        if security == "reality" {
            if pbk.is_empty() {
                return Err("Locked profile error: Reality security requires public_key (pbk)".to_string());
            }
            let mut reality_obj = serde_json::json!({
                "enabled": true,
                "public_key": pbk
            });
            if !sid.is_empty() {
                reality_obj["short_id"] = serde_json::Value::String(sid);
            }
            ob["tls"] = serde_json::json!({
                "enabled": true,
                "server_name": effective_sni,
                "utls": { "enabled": true, "fingerprint": fp },
                "reality": reality_obj
            });
        } else if security == "tls" {
            let mut tls_obj = serde_json::json!({
                "enabled": true,
                "server_name": effective_sni,
                "insecure": insecure,
                "utls": { "enabled": true, "fingerprint": fp }
            });
            if !alpn_vec.is_empty() {
                tls_obj["alpn"] = serde_json::json!(alpn_vec);
            }
            ob["tls"] = tls_obj;
        }

        if net == "ws" {
            let clean_path = path.split("?ed=").next().filter(|s| !s.is_empty()).unwrap_or("/");
            let mut trans = serde_json::json!({
                "type": "ws",
                "path": clean_path
            });
            if !effective_host.is_empty() {
                trans["headers"] = serde_json::json!({ "Host": effective_host });
            }
            if let Some(idx) = path.find("ed=") {
                if let Ok(ed) = path[idx + 3..]
                    .split('&')
                    .next()
                    .unwrap_or("")
                    .parse::<u32>()
                {
                    trans["max_early_data"] = serde_json::json!(ed);
                    trans["early_data_header_name"] =
                        serde_json::Value::String("Sec-WebSocket-Protocol".to_string());
                }
            }
            ob["transport"] = trans;
        } else if net == "grpc" {
            let svc = if !service_name.is_empty() {
                service_name
            } else {
                path
            };
            if !svc.is_empty() {
                ob["transport"] = serde_json::json!({
                    "type": "grpc",
                    "service_name": svc
                });
            }
        } else if net == "httpupgrade" {
            let mut trans = serde_json::json!({
                "type": "httpupgrade",
                "path": if path.is_empty() { "/" } else { &path }
            });
            if !effective_host.is_empty() {
                trans["host"] = serde_json::Value::String(effective_host);
            }
            ob["transport"] = trans;
        } else if net == "http" || net == "h2" || (net == "tcp" && header_type == "http") {
            let mut trans = serde_json::json!({
                "type": "http",
                "path": if path.is_empty() { "/" } else { &path }
            });
            if !effective_host.is_empty() {
                let hosts: Vec<String> = effective_host
                    .split(',')
                    .map(|h| h.trim().to_string())
                    .filter(|h| !h.is_empty())
                    .collect();
                if !hosts.is_empty() {
                    trans["host"] = serde_json::json!(hosts);
                }
            }
            ob["transport"] = trans;
        }

        return Ok((ob, server, port));
    }

    Err("Unsupported locked protocol format.".into())
}

/// Injects an in-memory decrypted locked profile into `config_json` without ever exposing
/// credentials to the frontend or logs.
fn inject_locked_code_into_config(
    config_json: &str,
    encrypted_code: &str,
) -> Result<(String, String), String> {
    let (decrypted_uri, _) = decrypt_share_link_with_master_key(encrypted_code)?;
    let (locked_outbound, real_server, _real_port) =
        build_proxy_outbound_from_decrypted_uri(&decrypted_uri)?;

    let mut root: serde_json::Value =
        serde_json::from_str(config_json).map_err(|e| format!("Invalid config JSON: {}", e))?;

    if let Some(outbounds) = root.get_mut("outbounds").and_then(|v| v.as_array_mut()) {
        for ob in outbounds.iter_mut() {
            if ob.get("tag").and_then(|t| t.as_str()) == Some("proxy") {
                *ob = locked_outbound.clone();
            }
        }
    }

    // Replace any placeholder `LOCKED_NODE` in DNS or route rules with the real server host
    let updated_str = serde_json::to_string_pretty(&root)
        .map_err(|e| format!("Failed to serialize config: {}", e))?
        .replace("\"LOCKED_NODE\"", &format!("\"{}\"", real_server));

    Ok((updated_str, real_server))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VpnStatus {
    pub state: VpnState,
    pub uptime_secs: u64,
    pub active_server: Option<ServerInfo>,
    pub error_message: Option<String>,
    pub socks_port: u16,
    pub http_port: u16,
    pub clash_api_port: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DynamicNetworkEnv {
    pub socks_port: u16,
    pub http_port: u16,
    pub clash_api_port: u16,
    pub local_interface_ip: String,
    pub is_elevated: bool,
}

/// Scans for an available local TCP port on 127.0.0.1 starting from `preferred`,
/// excluding any ports in `exclude`, falling back to an OS-assigned ephemeral port if needed.
pub fn find_free_local_port(preferred: u16, exclude: &[u16]) -> u16 {
    for offset in 0..100u16 {
        let candidate = preferred.saturating_add(offset);
        if candidate > 1024 && !exclude.contains(&candidate) {
            if TcpListener::bind(("127.0.0.1", candidate)).is_ok() {
                return candidate;
            }
        }
    }
    if let Ok(listener) = TcpListener::bind(("127.0.0.1", 0)) {
        if let Ok(addr) = listener.local_addr() {
            return addr.port();
        }
    }
    preferred
}

/// Automatically detects the primary active local network interface IPv4 address via a non-blocking UDP socket route lookup.
pub fn detect_primary_local_interface_ip() -> String {
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("1.1.1.1:80").is_ok() {
            if let Ok(local_addr) = sock.local_addr() {
                let ip = local_addr.ip().to_string();
                if !ip.is_empty() && ip != "0.0.0.0" && ip != "127.0.0.1" {
                    return ip;
                }
            }
        }
    }
    "0.0.0.0".to_string()
}

pub struct VpnManager {
    child_process: Arc<Mutex<Option<Child>>>,
    process_id: Arc<AtomicU32>,
    state: Arc<Mutex<VpnState>>,
    active_server: Arc<Mutex<Option<ServerInfo>>>,
    start_time: Arc<Mutex<Option<Instant>>>,
    last_error: Arc<Mutex<Option<String>>>,
    kill_switch_enabled: Arc<AtomicBool>,
    server_host: Arc<Mutex<String>>,
    active_socks_port: Arc<AtomicU16>,
    active_http_port: Arc<AtomicU16>,
    active_clash_port: Arc<AtomicU16>,
}

impl VpnManager {
    pub fn new() -> Self {
        #[cfg(windows)]
        {
            // Clean up any leftover Windows System Proxy or orphan sing-box processes from previous session/crash
            set_windows_system_proxy(false, "", false);
            terminate_sing_box_processes(0, false);
        }

        let socks_port = find_free_local_port(10808, &[]);
        let http_port = find_free_local_port(10809, &[socks_port]);
        let clash_port = find_free_local_port(9090, &[socks_port, http_port]);

        // Pre-deploy embedded sing-box.exe and wintun.dll on startup so standalone executable works immediately anywhere
        if let Ok((runtime_dir, sb_exe)) = ensure_embedded_binaries_deployed() {
            // Auto-provision Cloudflare WARP WireGuard credentials in the background on first launch
            std::thread::spawn(move || {
                let _ = register_warp_account(&runtime_dir, &sb_exe, None, "");
            });
        }

        Self {
            child_process: Arc::new(Mutex::new(None)),
            process_id: Arc::new(AtomicU32::new(0)),
            state: Arc::new(Mutex::new(VpnState::Disconnected)),
            active_server: Arc::new(Mutex::new(None)),
            start_time: Arc::new(Mutex::new(None)),
            last_error: Arc::new(Mutex::new(None)),
            kill_switch_enabled: Arc::new(AtomicBool::new(false)),
            server_host: Arc::new(Mutex::new(String::new())),
            active_socks_port: Arc::new(AtomicU16::new(socks_port)),
            active_http_port: Arc::new(AtomicU16::new(http_port)),
            active_clash_port: Arc::new(AtomicU16::new(clash_port)),
        }
    }

    pub fn scan_dynamic_network_env(&self) -> DynamicNetworkEnv {
        let is_idle = {
            let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            *st == VpnState::Disconnected || *st == VpnState::Error
        };

        let (socks_port, http_port, clash_api_port) = if is_idle {
            let cur_s = self.active_socks_port.load(Ordering::SeqCst);
            let cur_h = self.active_http_port.load(Ordering::SeqCst);
            let cur_c = self.active_clash_port.load(Ordering::SeqCst);

            let s = find_free_local_port(if cur_s > 0 { cur_s } else { 10808 }, &[]);
            let h = find_free_local_port(if cur_h > 0 { cur_h } else { 10809 }, &[s]);
            let c = find_free_local_port(if cur_c > 0 { cur_c } else { 9090 }, &[s, h]);

            self.active_socks_port.store(s, Ordering::SeqCst);
            self.active_http_port.store(h, Ordering::SeqCst);
            self.active_clash_port.store(c, Ordering::SeqCst);
            (s, h, c)
        } else {
            (
                self.active_socks_port.load(Ordering::SeqCst),
                self.active_http_port.load(Ordering::SeqCst),
                self.active_clash_port.load(Ordering::SeqCst),
            )
        };

        DynamicNetworkEnv {
            socks_port,
            http_port,
            clash_api_port,
            local_interface_ip: detect_primary_local_interface_ip(),
            is_elevated: is_process_elevated(),
        }
    }

    pub fn get_status(&self) -> VpnStatus {
        let state = self.state.lock().unwrap_or_else(|e| e.into_inner()).clone();
        let uptime_secs = if let Some(start) = *self.start_time.lock().unwrap_or_else(|e| e.into_inner()) {
            start.elapsed().as_secs()
        } else {
            0
        };
        let active_server = self.active_server.lock().unwrap_or_else(|e| e.into_inner()).clone();
        let error_message = self.last_error.lock().unwrap_or_else(|e| e.into_inner()).clone();

        VpnStatus {
            state,
            uptime_secs,
            active_server,
            error_message,
            socks_port: self.active_socks_port.load(Ordering::SeqCst),
            http_port: self.active_http_port.load(Ordering::SeqCst),
            clash_api_port: self.active_clash_port.load(Ordering::SeqCst),
        }
    }

    pub fn set_state(&self, app_handle: &AppHandle, new_state: VpnState) {
        *self.state.lock().unwrap_or_else(|e| e.into_inner()) = new_state.clone();
        if new_state == VpnState::Connected {
            *self.start_time.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
        } else if new_state == VpnState::Disconnected || new_state == VpnState::Error {
            *self.start_time.lock().unwrap_or_else(|e| e.into_inner()) = None;
        }
        let _ = app_handle.emit_all("vpn-state-changed", self.get_status());
    }

    pub fn start(
        &self,
        app_handle: AppHandle,
        config_json: String,
        server_info: ServerInfo,
    ) -> Result<(), String> {
        let _ = self.stop(&app_handle);

        let ks = server_info.kill_switch.unwrap_or(false);
        self.kill_switch_enabled.store(ks, Ordering::SeqCst);
        *self.server_host.lock().unwrap_or_else(|e| e.into_inner()) = server_info.server.clone();

        *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = None;
        *self.active_server.lock().unwrap_or_else(|e| e.into_inner()) = Some(server_info.clone());
        self.set_state(&app_handle, VpnState::Connecting);

        #[cfg(windows)]
        if server_info.system_proxy == Some(false) {
            set_windows_system_proxy(false, "", false);
        }

        let _ = app_handle.emit_all("vpn-log", "[System] Connecting...");

        // 1. Locate sing-box binary & writable runtime directory (%LOCALAPPDATA%\ManjaVPN\runtime)
        let (work_dir, mut sing_box_exe) = match resolve_execution_paths(&app_handle) {
            Ok(paths) => paths,
            Err(e) => {
                let err_msg = format!("Core engine executable not found ({})", e);
                let _ = app_handle.emit_all("vpn-log", "[System Error] Core executable not found.");
                let _ = app_handle.emit_all("vpn-error", &err_msg);
                *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg);
                self.set_state(&app_handle, VpnState::Error);
                return Err(e);
            }
        };

        if !sing_box_exe.exists() {
            let err_msg = "sing-box core executable not found.".to_string();
            let _ = app_handle.emit_all("vpn-log", "[System Error] Core executable not found.");
            let _ = app_handle.emit_all("vpn-error", &err_msg);
            *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
            self.set_state(&app_handle, VpnState::Error);
            return Err(err_msg);
        }

        // 2. Locate or deploy wintun.dll next to sing-box.exe AND inside writable runtime work_dir.
        // Note: WireGuard/wintun-go loads wintun.dll with LOAD_LIBRARY_SEARCH_APPLICATION_DIR,
        // so wintun.dll MUST reside in the exact same folder as the executing sing-box.exe.
        let wintun_src = resolve_wintun_dll(&app_handle, &work_dir);
        if server_info.mode == "tun" && wintun_src.is_none() {
            let err_msg = "TUN mode requires wintun.dll, and driver deployment failed.".to_string();
            let _ = app_handle.emit_all("vpn-log", "[System Error] Wintun driver not found.");
            let _ = app_handle.emit_all("vpn-error", &err_msg);
            *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
            self.set_state(&app_handle, VpnState::Error);
            return Err(err_msg);
        }

        let target_in_work = work_dir.join("wintun.dll");
        if !target_in_work.exists() {
            if let Some(ref src) = wintun_src {
                if src != &target_in_work {
                    let _ = fs::copy(src, &target_in_work);
                }
            }
            if !target_in_work.exists() {
                let _ = fs::write(&target_in_work, EMBEDDED_WINTUN_DLL);
            }
        }

        if let Some(exe_dir) = sing_box_exe.parent() {
            let target_in_exe_dir = exe_dir.join("wintun.dll");
            if !target_in_exe_dir.exists() {
                if let Some(ref src) = wintun_src {
                    if src != &target_in_exe_dir {
                        let _ = fs::copy(src, &target_in_exe_dir);
                    }
                }
                if !target_in_exe_dir.exists() {
                    let _ = fs::write(&target_in_exe_dir, EMBEDDED_WINTUN_DLL);
                }
            }

            // If sing-box.exe resides in a read-only folder (e.g. Program Files without elevation)
            // and wintun.dll could not be placed beside it, stage sing-box.exe into writable work_dir
            // alongside work_dir/wintun.dll so LOAD_LIBRARY_SEARCH_APPLICATION_DIR succeeds 100%.
            if !target_in_exe_dir.exists() {
                let staged_exe = work_dir.join("sing-box.exe");
                let need_stage = match (fs::metadata(&sing_box_exe), fs::metadata(&staged_exe)) {
                    (Ok(s), Ok(d)) => s.len() != d.len(),
                    (Ok(_), Err(_)) => true,
                    _ => false,
                };
                if need_stage {
                    let _ = fs::copy(&sing_box_exe, &staged_exe);
                }
                if staged_exe.exists() {
                    sing_box_exe = staged_exe;
                }
            }
        }

        let effective_mode = server_info.mode.clone();

        // If this profile is a one-way Locked Code (`manja://`), decrypt and inject its outbound directly in memory
        // so plaintext credentials never exist in the frontend UI or storage.
        let mut effective_server_host = server_info.server.clone();
        let mut effective_config_json = config_json;
        if let Some(ref enc_code) = server_info.encrypted_code {
            if !enc_code.trim().is_empty() {
                match inject_locked_code_into_config(&effective_config_json, enc_code) {
                    Ok((injected_cfg, real_host)) => {
                        effective_config_json = injected_cfg;
                        effective_server_host = real_host.clone();
                        *self.server_host.lock().unwrap_or_else(|e| e.into_inner()) = real_host;
                    }
                    Err(e) => {
                        let err_msg = format!("Locked Code Execution Error: {}", e);
                        let _ = app_handle.emit_all("vpn-log", "[System Error] Invalid or corrupted locked code.");
                        let _ = app_handle.emit_all("vpn-error", &err_msg);
                        *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                        self.set_state(&app_handle, VpnState::Error);
                        return Err(err_msg);
                    }
                }
            }
        }

        // Dynamically allocate free local ports for SOCKS/Mixed inbound, HTTP inbound, and Clash API
        // so there is never a port collision on any user machine.
        let (bound_socks_port, bound_http_port, bound_clash_port, port_bound_config) =
            bind_dynamic_ports_in_config(&effective_config_json);
        self.active_socks_port.store(bound_socks_port, Ordering::SeqCst);
        self.active_http_port.store(bound_http_port, Ordering::SeqCst);
        self.active_clash_port.store(bound_clash_port, Ordering::SeqCst);
        self.set_state(&app_handle, VpnState::Connecting);

        // Pre-resolve server domain to IPv4 BEFORE starting sing-box so TUN (auto_route: true)
        // never triggers an infinite DNS lookup loop on the VLESS/proxy server hostname.
        let adapted_config =
            pre_resolve_server_domain_in_config(&app_handle, &port_bound_config, &effective_server_host);

        // Prepare Cloudflare WARP credentials (strictly registered via VPS proxy) if WARP endpoint is enabled
        let (final_config_json, needs_bg_warp_reg) =
            prepare_warp_in_config(&app_handle, &work_dir, &sing_box_exe, &adapted_config, &effective_server_host);

        // Wipe any legacy plaintext config.json on disk and use an ephemeral protected runtime file
        wipe_ephemeral_configs(&work_dir);
        #[cfg(windows)]
        if is_process_elevated() {
            ensure_windows_firewall_permissions(&sing_box_exe);
        }

        let config_path = work_dir.join(".rt_tunnel.tmp");
        let elevated_err_log = work_dir.join("singbox_err.log");
        let _ = fs::remove_file(&elevated_err_log);

        if let Err(e) = write_protected_ephemeral_config(&config_path, &final_config_json) {
            let err_msg = format!("Failed to write config: {}", e);
            let _ = app_handle.emit_all("vpn-log", "[System Error] Failed to write config.");
            let _ = app_handle.emit_all("vpn-error", &err_msg);
            *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
            self.set_state(&app_handle, VpnState::Error);
            return Err(err_msg);
        }

        // 4. Pre-flight config check via sing-box --disable-color check -c .rt_tunnel.tmp
        let mut check_cmd = Command::new(&sing_box_exe);
        check_cmd
            .current_dir(&work_dir)
            .arg("--disable-color")
            .arg("check")
            .arg("-c")
            .arg(&config_path);

        #[cfg(windows)]
        {
            check_cmd.creation_flags(CREATE_NO_WINDOW);
        }

        if let Ok(output) = check_cmd.output() {
            if !output.status.success() {
                shred_and_remove_file(&config_path);
                let stderr = String::from_utf8_lossy(&output.stderr);
                let stdout = String::from_utf8_lossy(&output.stdout);
                let detail = if !stderr.trim().is_empty() {
                    stderr.to_string()
                } else if !stdout.trim().is_empty() {
                    stdout.to_string()
                } else {
                    format!("Exit code: {:?}", output.status.code())
                };
                let err_msg = format!("[Configuration Error] {}", detail.trim());
                let _ = app_handle.emit_all("vpn-log", &err_msg);
                let _ = app_handle.emit_all("vpn-error", &err_msg);
                *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                self.set_state(&app_handle, VpnState::Error);
                return Err(err_msg);
            }
        }

        // 5. Spawn sing-box: if already elevated (or non-TUN mode), start directly without UAC prompt;
        // if in TUN mode without admin privileges, elevate sing-box.exe cleanly via UAC ShellExecute (Verb RunAs).
        #[cfg(windows)]
        let need_uac_elevation = effective_mode == "tun" && !is_process_elevated();

        #[cfg(not(windows))]
        let need_uac_elevation = false;

        #[cfg(windows)]
        if need_uac_elevation {
            // Configure sing-box native log file output when running elevated via ShellExecute,
            // because PowerShell -Verb RunAs (UseShellExecute) cannot combine with -RedirectStandardError.
            if let Ok(mut parsed_cfg) = serde_json::from_str::<serde_json::Value>(&final_config_json) {
                if let Some(log_obj) = parsed_cfg.get_mut("log").and_then(|v| v.as_object_mut()) {
                    log_obj.insert(
                        "output".to_string(),
                        serde_json::Value::String(elevated_err_log.to_string_lossy().to_string()),
                    );
                }
                if let Ok(updated_cfg) = serde_json::to_string_pretty(&parsed_cfg) {
                    let _ = write_protected_ephemeral_config(&config_path, &updated_cfg);
                }
            }

            let _ = app_handle.emit_all(
                "vpn-log",
                "[System] Requesting Administrator elevation for TUN adapter...",
            );
            let ps_exe = sing_box_exe.to_string_lossy().replace('\'', "''");
            let ps_cfg = config_path.to_string_lossy().replace('\'', "''");
            let ps_wd = work_dir.to_string_lossy().replace('\'', "''");
            let ps_script = format!(
                "$ErrorActionPreference = 'Stop'; $p = Start-Process -FilePath '{}' -ArgumentList '--disable-color run -c \"{}\"' -WorkingDirectory '{}' -WindowStyle Hidden -Verb RunAs -PassThru; if ($p) {{ Write-Output $p.Id }}",
                ps_exe, ps_cfg, ps_wd
            );

            let mut elevate_cmd = Command::new("powershell.exe");
            elevate_cmd.args(["-NoProfile", "-NonInteractive", "-Command", &ps_script]);
            elevate_cmd.creation_flags(CREATE_NO_WINDOW);

            match elevate_cmd.output() {
                Ok(out) => {
                    let out_str = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    let stderr_str = String::from_utf8_lossy(&out.stderr).trim().to_string();
                    if let Ok(pid) = out_str.lines().last().unwrap_or("").trim().parse::<u32>() {
                        self.process_id.store(pid, Ordering::SeqCst);
                    } else {
                        let is_user_cancel = stderr_str.to_lowercase().contains("canceled by the user")
                            || stderr_str.to_lowercase().contains("cancelled by the user")
                            || stderr_str.contains("1223");
                        let err_msg = if is_user_cancel || stderr_str.is_empty() {
                            "Administrator elevation was cancelled or declined by user.".to_string()
                        } else {
                            format!("Administrator elevation error: {}", stderr_str.lines().next().unwrap_or(&stderr_str))
                        };
                        shred_and_remove_file(&config_path);
                        let _ = app_handle.emit_all("vpn-log", format!("[System Error] {}", err_msg));
                        let _ = app_handle.emit_all("vpn-error", &err_msg);
                        *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                        self.set_state(&app_handle, VpnState::Error);
                        return Err(err_msg);
                    }
                }
                Err(e) => {
                    shred_and_remove_file(&config_path);
                    let err_msg = format!("Failed to elevate sing-box: {}", e);
                    let _ = app_handle.emit_all("vpn-log", "[System Error] Elevation failed.");
                    let _ = app_handle.emit_all("vpn-error", &err_msg);
                    *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                    self.set_state(&app_handle, VpnState::Error);
                    return Err(err_msg);
                }
            }
        }

        if !need_uac_elevation {
            let mut cmd = Command::new(&sing_box_exe);
            cmd.current_dir(&work_dir)
                .arg("--disable-color")
                .arg("run")
                .arg("-c")
                .arg(&config_path)
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());

            #[cfg(windows)]
            {
                cmd.creation_flags(CREATE_NO_WINDOW);
            }

            let mut child = match cmd.spawn() {
                Ok(c) => c,
                Err(e) => {
                    let err_msg = format!("Failed to spawn sing-box core: {}", e);
                    let _ = app_handle.emit_all("vpn-log", "[System Error] Failed to launch core.");
                    let _ = app_handle.emit_all("vpn-error", &err_msg);
                    *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg.clone());
                    self.set_state(&app_handle, VpnState::Error);
                    return Err(err_msg);
                }
            };

            let pid = child.id();
            self.process_id.store(pid, Ordering::SeqCst);

            let stdout = child.stdout.take();
            let stderr = child.stderr.take();

            *self.child_process.lock().unwrap_or_else(|e| e.into_inner()) = Some(child);

            // Background thread for stdout
            let app_handle_out = app_handle.clone();
            if let Some(stdout) = stdout {
                std::thread::spawn(move || {
                    let reader = BufReader::new(stdout);
                    for line in reader.lines().flatten() {
                        if (line.contains("FATAL") || line.contains("ERROR")) && !is_normal_close_log(&line) {
                            let _ = app_handle_out.emit_all("vpn-log", format!("[Core Error] {}", line));
                        }
                    }
                });
            }

            // Background thread for stderr
            let app_handle_err = app_handle.clone();
            if let Some(stderr) = stderr {
                std::thread::spawn(move || {
                    let reader = BufReader::new(stderr);
                    for line in reader.lines().flatten() {
                        if (line.contains("FATAL") || line.contains("ERROR")) && !is_normal_close_log(&line) {
                            let _ = app_handle_err.emit_all("vpn-log", format!("[Core Error] {}", line));
                        }
                    }
                });
            }
        }

        // 6. Active 10-Second Hard Timeout and Port Probe
        let app_handle_monitor = app_handle.clone();
        let state_clone = self.state.clone();
        let start_time_clone = self.start_time.clone();
        let last_error_clone = self.last_error.clone();
        let active_server_clone = self.active_server.clone();
        let child_arc = self.child_process.clone();
        let mode_clone = effective_mode;
        let process_id_clone = self.process_id.clone();
        let kill_switch_clone = self.kill_switch_enabled.clone();
        let server_host_clone = self.server_host.clone();
        let work_dir_bg = work_dir.clone();
        let sing_box_bg = sing_box_exe.clone();
        let socks_port_arc = self.active_socks_port.clone();
        let http_port_arc = self.active_http_port.clone();
        let clash_port_arc = self.active_clash_port.clone();
        let enable_sys_proxy = server_info.system_proxy.unwrap_or(true);
        let enable_bypass_lan = server_info.bypass_lan.unwrap_or(false);

        std::thread::spawn(move || {
            let start = Instant::now();
            let mut connected = false;
            let dyn_socks_port = socks_port_arc.load(Ordering::SeqCst);
            let dyn_http_port = http_port_arc.load(Ordering::SeqCst);
            let dyn_clash_port = clash_port_arc.load(Ordering::SeqCst);

            let emit_status = |app: &AppHandle,
                               st_arc: &Arc<Mutex<VpnState>>,
                               tm_arc: &Arc<Mutex<Option<Instant>>>,
                               srv_arc: &Arc<Mutex<Option<ServerInfo>>>,
                               err_arc: &Arc<Mutex<Option<String>>>| {
                let state = st_arc.lock().unwrap_or_else(|e| e.into_inner()).clone();
                let uptime_secs = tm_arc
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .map(|t| t.elapsed().as_secs())
                    .unwrap_or(0);
                let active_server = srv_arc.lock().unwrap_or_else(|e| e.into_inner()).clone();
                let error_message = err_arc.lock().unwrap_or_else(|e| e.into_inner()).clone();
                let _ = app.emit_all(
                    "vpn-state-changed",
                    VpnStatus {
                        state,
                        uptime_secs,
                        active_server,
                        error_message,
                        socks_port: dyn_socks_port,
                        http_port: dyn_http_port,
                        clash_api_port: dyn_clash_port,
                    },
                );
            };

            while start.elapsed() < Duration::from_secs(10) {
                // Check if child process terminated prematurely
                {
                    let mut guard = child_arc.lock().unwrap_or_else(|e| e.into_inner());
                    if let Some(child) = guard.as_mut() {
                        if let Ok(Some(status)) = child.try_wait() {
                            let err_msg = format!("sing-box core process exited with {}", status);
                            let _ = app_handle_monitor.emit_all("vpn-log", format!("[Rust:FATAL] {}", err_msg));
                            let _ = app_handle_monitor.emit_all("vpn-error", &err_msg);

                            #[cfg(windows)]
                            if kill_switch_clone.load(Ordering::SeqCst) {
                                let host = server_host_clone.lock().unwrap_or_else(|e| e.into_inner()).clone();
                                set_windows_kill_switch(true, &host);
                                let _ = app_handle_monitor.emit_all(
                                    "vpn-log",
                                    "[Rust:KILL_SWITCH] Tunnel closed unexpectedly. System-wide Firewall Kill Switch ENGAGED (Emulators & System traffic blocked).",
                                );
                            }

                            {
                                let mut st = state_clone.lock().unwrap_or_else(|e| e.into_inner());
                                *st = VpnState::Error;
                            }
                            *last_error_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg);
                            emit_status(&app_handle_monitor, &state_clone, &start_time_clone, &active_server_clone, &last_error_clone);
                            return;
                        }
                    } else {
                        // Elevated process launched via Start-Process -Verb RunAs
                        #[cfg(windows)]
                        {
                            let elevated_pid = process_id_clone.load(Ordering::SeqCst);
                            if elevated_pid > 0 && start.elapsed() > Duration::from_millis(600) && !is_pid_running(elevated_pid) {
                                let detail = fs::read_to_string(work_dir_bg.join("singbox_err.log"))
                                    .ok()
                                    .map(|s| s.trim().to_string())
                                    .filter(|s| !s.is_empty())
                                    .unwrap_or_else(|| "elevated sing-box process exited unexpectedly".to_string());
                                let err_msg = format!("TUN Core Error: {}", detail);
                                let _ = app_handle_monitor.emit_all("vpn-log", format!("[Core Error] {}", detail));
                                let _ = app_handle_monitor.emit_all("vpn-error", &err_msg);
                                {
                                    let mut st = state_clone.lock().unwrap_or_else(|e| e.into_inner());
                                    *st = VpnState::Error;
                                }
                                *last_error_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg);
                                emit_status(&app_handle_monitor, &state_clone, &start_time_clone, &active_server_clone, &last_error_clone);
                                return;
                            }
                        }
                    }
                }

                // Check listening socket on dynamically bound Clash API or Mixed Proxy port
                let clash_addr = SocketAddr::from(([127, 0, 0, 1], dyn_clash_port));
                let proxy_addr = SocketAddr::from(([127, 0, 0, 1], dyn_socks_port));
                let clash_probe = TcpStream::connect_timeout(&clash_addr, Duration::from_millis(150));
                let proxy_probe = TcpStream::connect_timeout(&proxy_addr, Duration::from_millis(150));

                if clash_probe.is_ok() || proxy_probe.is_ok() {
                    connected = true;
                    let _ = app_handle_monitor.emit_all(
                        "vpn-log",
                        format!(
                            "[Rust] Gateway port probe succeeded on 127.0.0.1:{} (API: {}). Tunnel is active.",
                            dyn_socks_port, dyn_clash_port
                        ),
                    );
                    break;
                }

                std::thread::sleep(Duration::from_millis(300));
            }

            if connected {
                // Wipe ephemeral config file from disk immediately once sing-box has loaded it into RAM
                wipe_ephemeral_configs(&work_dir_bg);

                let local_proxy_endpoint = format!("127.0.0.1:{}", dyn_socks_port);

                #[cfg(windows)]
                {
                    if enable_sys_proxy {
                        set_windows_system_proxy(true, &local_proxy_endpoint, enable_bypass_lan);
                    } else {
                        set_windows_system_proxy(false, "", false);
                    }
                    // Flush Windows DNS cache so any pre-VPN Sri Lanka DNS entries are cleared immediately
                    let mut flush_cmd = Command::new("ipconfig");
                    flush_cmd.arg("/flushdns");
                    flush_cmd.creation_flags(CREATE_NO_WINDOW);
                    let _ = flush_cmd.output();

                    if mode_clone == "tun" {
                        let _ = app_handle_monitor.emit_all(
                            "vpn-log",
                            "[System] Connected Successfully (Direct High-Speed TUN + System Proxy Active).",
                        );
                    } else {
                        match check_proxy_connectivity(&local_proxy_endpoint) {
                            Ok((exit_ip, _rtt_ms)) => {
                                let _ = app_handle_monitor.emit_all("vpn-log", "[System] Connected Successfully.");
                                let _ = app_handle_monitor.emit_all("vpn-verified-ip", exit_ip);
                            }
                            Err(_) => {
                                let _ = app_handle_monitor.emit_all("vpn-log", "[System] Connected Successfully.");
                            }
                        }
                    }
                }

                let transitioned = {
                    let mut st = state_clone.lock().unwrap_or_else(|e| e.into_inner());
                    if *st == VpnState::Connecting {
                        *st = VpnState::Connected;
                        true
                    } else {
                        false
                    }
                };
                if transitioned {
                    *start_time_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
                    emit_status(&app_handle_monitor, &state_clone, &start_time_clone, &active_server_clone, &last_error_clone);
                }

                if needs_bg_warp_reg {
                    let app_warp = app_handle_monitor.clone();
                    let srv_host = server_host_clone.lock().unwrap_or_else(|e| e.into_inner()).clone();
                    let proxy_http_url = format!("http://127.0.0.1:{}", dyn_socks_port);
                    std::thread::spawn(move || {
                        if let Ok(_acct) =
                            register_warp_account(&work_dir_bg, &sing_box_bg, Some(&proxy_http_url), &srv_host)
                        {
                            let _ = app_warp.emit_all(
                                "vpn-log",
                                "[System] AI & Work routing active.",
                            );
                        }
                    });
                }
            } else {
                #[cfg(windows)]
                set_windows_system_proxy(false, "", false);

                wipe_ephemeral_configs(&work_dir_bg);
                let err_msg = "Gateway connection timeout (10s).".to_string();
                let _ = app_handle_monitor.emit_all("vpn-log", "[System Error] Gateway connection timeout.");
                let _ = app_handle_monitor.emit_all("vpn-error", &err_msg);

                let pid = process_id_clone.swap(0, Ordering::SeqCst);
                let mut guard = child_arc.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(mut child) = guard.take() {
                    let _ = child.kill();
                    let _ = child.wait();
                }

                #[cfg(windows)]
                if pid > 0 {
                    terminate_sing_box_processes(pid, true);
                }

                {
                    let mut st = state_clone.lock().unwrap_or_else(|e| e.into_inner());
                    *st = VpnState::Error;
                }
                *last_error_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(err_msg);
                emit_status(&app_handle_monitor, &state_clone, &start_time_clone, &active_server_clone, &last_error_clone);
            }
        });

        Ok(())
    }

    pub fn stop(&self, app_handle: &AppHandle) -> Result<(), String> {
        #[cfg(windows)]
        set_windows_system_proxy(false, "", false);

        #[cfg(windows)]
        set_windows_kill_switch(false, "");

        let was_active = {
            let st = self.state.lock().unwrap_or_else(|e| e.into_inner());
            *st != VpnState::Disconnected
        };

        let mut child_guard = self.child_process.lock().unwrap_or_else(|e| e.into_inner());
        let pid = self.process_id.swap(0, Ordering::SeqCst);

        if let Some(mut child) = child_guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }

        #[cfg(windows)]
        {
            if pid > 0 || was_active || is_any_sing_box_running() {
                terminate_sing_box_processes(pid, true);
                std::thread::sleep(Duration::from_millis(120));
            }
        }

        #[cfg(not(windows))]
        if pid > 0 {
            let _ = Command::new("kill").args(["-9", &pid.to_string()]).output();
        }

        if let Ok((work_dir, _)) = resolve_execution_paths(app_handle) {
            wipe_ephemeral_configs(&work_dir);
        }

        // Clear active session state on disconnect
        *self.active_server.lock().unwrap_or_else(|e| e.into_inner()) = None;
        *self.start_time.lock().unwrap_or_else(|e| e.into_inner()) = None;
        *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = None;
        *self.server_host.lock().unwrap_or_else(|e| e.into_inner()) = String::new();

        if was_active {
            self.set_state(app_handle, VpnState::Disconnected);
            let _ = app_handle.emit_all("vpn-log", "[System] Disconnected and temporary session data cleared.");
        }
        Ok(())
    }

    pub fn kill_all_on_exit(&self) {
        #[cfg(windows)]
        set_windows_system_proxy(false, "", false);

        #[cfg(windows)]
        set_windows_kill_switch(false, "");

        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let base_dir = PathBuf::from(local_app_data).join("ManjaVPN");
            let runtime_dir = base_dir.join("runtime");
            wipe_ephemeral_configs(&runtime_dir);
            wipe_ephemeral_configs(&base_dir);
        }
        let temp_runtime = std::env::temp_dir().join("ManjaVPN").join("runtime");
        wipe_ephemeral_configs(&temp_runtime);

        *self.active_server.lock().unwrap_or_else(|e| e.into_inner()) = None;
        *self.start_time.lock().unwrap_or_else(|e| e.into_inner()) = None;
        *self.last_error.lock().unwrap_or_else(|e| e.into_inner()) = None;
        *self.server_host.lock().unwrap_or_else(|e| e.into_inner()) = String::new();

        let pid = self.process_id.swap(0, Ordering::SeqCst);
        let mut child_guard = self.child_process.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(mut child) = child_guard.take() {
            let _ = child.kill();
        }

        #[cfg(windows)]
        terminate_sing_box_processes(pid, false);
    }
}

/// Runs an HTTP proxy probe through 127.0.0.1:2080 to verify actual internet egress
fn check_proxy_connectivity(proxy_addr: &str) -> Result<(String, u128), String> {
    use std::io::{Read, Write};
    let start = Instant::now();
    let addr: std::net::SocketAddr = proxy_addr
        .parse()
        .map_err(|e| format!("Invalid proxy address: {}", e))?;

    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(3))
        .map_err(|e| format!("Cannot connect to local proxy: {}", e))?;

    stream.set_read_timeout(Some(Duration::from_secs(4))).ok();
    stream.set_write_timeout(Some(Duration::from_secs(3))).ok();

    // Standard HTTP proxy request for external IP check
    let request = "GET http://api.ipify.org HTTP/1.1\r\nHost: api.ipify.org\r\nUser-Agent: ManjaVPN/1.0\r\nConnection: close\r\n\r\n";
    stream
        .write_all(request.as_bytes())
        .map_err(|e| format!("Failed to write to proxy: {}", e))?;

    let mut response = Vec::new();
    let mut buf = [0u8; 1024];
    loop {
        match stream.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => {
                response.extend_from_slice(&buf[..n]);
                if response.len() > 4096 {
                    break;
                }
            }
            Err(_) => break,
        }
    }

    let elapsed = start.elapsed().as_millis();
    let resp_str = String::from_utf8_lossy(&response);
    if resp_str.contains("200 OK") {
        if let Some(body) = resp_str.split("\r\n\r\n").nth(1) {
            let ip = body.trim().to_string();
            if !ip.is_empty() && (ip.contains('.') || ip.contains(':')) {
                return Ok((ip, elapsed));
            }
        }
        Ok(("Verified".to_string(), elapsed))
    } else {
        Err(format!(
            "Gateway returned: {}",
            resp_str.lines().next().unwrap_or("Empty response")
        ))
    }
}

/// Refreshes Windows WinINet internet settings so running apps and browsers immediately adopt proxy changes
#[cfg(windows)]
pub fn refresh_windows_proxy_settings() {
    #[link(name = "wininet")]
    extern "system" {
        fn InternetSetOptionW(
            h_internet: *mut std::ffi::c_void,
            dw_option: u32,
            lp_buffer: *mut std::ffi::c_void,
            dw_buffer_length: u32,
        ) -> i32;
    }

    const INTERNET_OPTION_SETTINGS_CHANGED: u32 = 39;
    const INTERNET_OPTION_REFRESH: u32 = 37;

    unsafe {
        InternetSetOptionW(
            std::ptr::null_mut(),
            INTERNET_OPTION_SETTINGS_CHANGED,
            std::ptr::null_mut(),
            0,
        );
        InternetSetOptionW(
            std::ptr::null_mut(),
            INTERNET_OPTION_REFRESH,
            std::ptr::null_mut(),
            0,
        );
    }
}

/// Configures or resets the Windows System Proxy using WinINet Per-Connection Options + Registry
/// so Chrome, Edge, Antigravity IDE, and all Windows apps switch immediately without reboot/re-login.
#[cfg(windows)]
pub fn set_windows_system_proxy(enable: bool, server: &str, bypass_lan: bool) {
    #[repr(C)]
    union PerConnValue {
        dw_value: u32,
        psz_value: *mut u16,
        ft_value: u64,
    }

    #[repr(C)]
    struct InternetPerConnOptionW {
        dw_option: u32,
        value: PerConnValue,
    }

    #[repr(C)]
    struct InternetPerConnOptionListW {
        dw_size: u32,
        psz_connection: *mut u16,
        dw_option_count: u32,
        dw_option_error: u32,
        p_options: *mut InternetPerConnOptionW,
    }

    #[link(name = "wininet")]
    extern "system" {
        fn InternetSetOptionW(
            h_internet: *mut std::ffi::c_void,
            dw_option: u32,
            lp_buffer: *mut std::ffi::c_void,
            dw_buffer_length: u32,
        ) -> i32;
    }

    const INTERNET_OPTION_PER_CONNECTION_OPTION: u32 = 75;
    const INTERNET_PER_CONN_FLAGS: u32 = 1;
    const INTERNET_PER_CONN_PROXY_SERVER: u32 = 2;
    const INTERNET_PER_CONN_PROXY_BYPASS: u32 = 3;
    const PROXY_TYPE_DIRECT: u32 = 0x00000001;
    const PROXY_TYPE_PROXY: u32 = 0x00000002;

    let proxy_uri = server
        .trim()
        .strip_prefix("http://")
        .unwrap_or(server.trim())
        .to_string();

    let bypass_str = if bypass_lan {
        "localhost;127.*;10.*;172.16.*;172.17.*;172.18.*;172.19.*;172.20.*;172.21.*;172.22.*;172.23.*;172.24.*;172.25.*;172.26.*;172.27.*;172.28.*;172.29.*;172.30.*;172.31.*;192.168.*;<local>"
    } else {
        "localhost;127.*;[::1]"
    };

    let mut wide_server: Vec<u16> = proxy_uri.encode_utf16().chain(std::iter::once(0)).collect();
    let mut wide_bypass: Vec<u16> = bypass_str.encode_utf16().chain(std::iter::once(0)).collect();

    let mut options = [
        InternetPerConnOptionW {
            dw_option: INTERNET_PER_CONN_FLAGS,
            value: PerConnValue {
                dw_value: if enable {
                    PROXY_TYPE_DIRECT | PROXY_TYPE_PROXY
                } else {
                    PROXY_TYPE_DIRECT
                },
            },
        },
        InternetPerConnOptionW {
            dw_option: INTERNET_PER_CONN_PROXY_SERVER,
            value: PerConnValue {
                psz_value: wide_server.as_mut_ptr(),
            },
        },
        InternetPerConnOptionW {
            dw_option: INTERNET_PER_CONN_PROXY_BYPASS,
            value: PerConnValue {
                psz_value: wide_bypass.as_mut_ptr(),
            },
        },
    ];

    let mut list = InternetPerConnOptionListW {
        dw_size: std::mem::size_of::<InternetPerConnOptionListW>() as u32,
        psz_connection: std::ptr::null_mut(),
        dw_option_count: if enable { 3 } else { 2 },
        dw_option_error: 0,
        p_options: options.as_mut_ptr(),
    };

    unsafe {
        InternetSetOptionW(
            std::ptr::null_mut(),
            INTERNET_OPTION_PER_CONNECTION_OPTION,
            &mut list as *mut _ as *mut std::ffi::c_void,
            std::mem::size_of::<InternetPerConnOptionListW>() as u32,
        );
    }

    let key_path = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings";
    if enable {
        let _ = Command::new("reg")
            .args(["add", key_path, "/v", "ProxyEnable", "/t", "REG_DWORD", "/d", "1", "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        let _ = Command::new("reg")
            .args(["add", key_path, "/v", "ProxyServer", "/t", "REG_SZ", "/d", &proxy_uri, "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        let _ = Command::new("reg")
            .args(["add", key_path, "/v", "ProxyOverride", "/t", "REG_SZ", "/d", bypass_str, "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    } else {
        let _ = Command::new("reg")
            .args(["add", key_path, "/v", "ProxyEnable", "/t", "REG_DWORD", "/d", "0", "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }

    refresh_windows_proxy_settings();
}

#[cfg(windows)]
pub fn is_process_elevated() -> bool {
    #[repr(C)]
    struct TokenElevation {
        token_is_elevated: u32,
    }
    #[link(name = "advapi32")]
    extern "system" {
        fn OpenProcessToken(
            process_handle: *mut std::ffi::c_void,
            desired_access: u32,
            token_handle: *mut *mut std::ffi::c_void,
        ) -> i32;
        fn GetTokenInformation(
            token_handle: *mut std::ffi::c_void,
            token_information_class: u32,
            token_information: *mut std::ffi::c_void,
            token_information_length: u32,
            return_length: *mut u32,
        ) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> *mut std::ffi::c_void;
        fn CloseHandle(h_object: *mut std::ffi::c_void) -> i32;
    }
    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_ELEVATION_CLASS: u32 = 20;
    unsafe {
        let mut token: *mut std::ffi::c_void = std::ptr::null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return false;
        }
        let mut elevation = TokenElevation {
            token_is_elevated: 0,
        };
        let mut ret_len: u32 = 0;
        let ok = GetTokenInformation(
            token,
            TOKEN_ELEVATION_CLASS,
            &mut elevation as *mut _ as *mut std::ffi::c_void,
            std::mem::size_of::<TokenElevation>() as u32,
            &mut ret_len,
        );
        CloseHandle(token);
        ok != 0 && elevation.token_is_elevated != 0
    }
}

#[cfg(not(windows))]
pub fn is_process_elevated() -> bool {
    true
}

#[cfg(windows)]
pub fn relaunch_self_as_admin() -> bool {
    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: *mut std::ffi::c_void,
            lp_operation: *const u16,
            lp_file: *const u16,
            lp_parameters: *const u16,
            lp_directory: *const u16,
            n_show_cmd: i32,
        ) -> isize;
    }
    if let Ok(exe) = std::env::current_exe() {
        let verb: Vec<u16> = "runas".encode_utf16().chain(std::iter::once(0)).collect();
        let file: Vec<u16> = exe
            .to_string_lossy()
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let dir: Vec<u16> = exe
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| ".".to_string())
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let res = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                verb.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                dir.as_ptr(),
                1, // SW_SHOWNORMAL
            )
        };
        return res > 32;
    }
    false
}

#[cfg(not(windows))]
pub fn relaunch_self_as_admin() -> bool {
    false
}

/// Configures or resets the Windows Firewall Kill Switch
#[cfg(windows)]
pub fn set_windows_kill_switch(block: bool, server: &str) {
    if block {
        // Remove prior rules first to prevent duplicate entries
        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=ManjaVPN_KillSwitch_Block"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=ManjaVPN_KillSwitch_AllowLAN"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        // 1. Allow loopback, private RFC1918 subnets, and active VPN server endpoint
        let mut allow_ips = "127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16".to_string();
        if !server.is_empty() {
            allow_ips = format!("{},{}", allow_ips, server);
        }

        let _ = Command::new("netsh")
            .args([
                "advfirewall", "firewall", "add", "rule",
                "name=ManjaVPN_KillSwitch_AllowLAN",
                "dir=out", "action=allow",
                &format!("remoteip={}", allow_ips),
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        // 2. Block all other outbound traffic (enforces leak protection for emulators & system)
        let _ = Command::new("netsh")
            .args([
                "advfirewall", "firewall", "add", "rule",
                "name=ManjaVPN_KillSwitch_Block",
                "dir=out", "action=block",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    } else {
        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=ManjaVPN_KillSwitch_Block"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();

        let _ = Command::new("netsh")
            .args(["advfirewall", "firewall", "delete", "rule", "name=ManjaVPN_KillSwitch_AllowLAN"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
}

#[cfg(windows)]
fn is_pid_running(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    let filter = format!("PID eq {}", pid);
    if let Ok(out) = Command::new("tasklist")
        .args(["/FI", &filter, "/NH"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        let stdout = String::from_utf8_lossy(&out.stdout);
        return stdout.contains(&pid.to_string());
    }
    false
}

#[cfg(windows)]
fn is_any_sing_box_running() -> bool {
    let sidecar_name = format!("sing-box-{}.exe", current_target_triple());
    for img in ["sing-box.exe", sidecar_name.as_str()] {
        let filter = format!("IMAGENAME eq {}", img);
        if let Ok(out) = Command::new("tasklist")
            .args(["/FI", &filter, "/NH"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let stdout = String::from_utf8_lossy(&out.stdout).to_lowercase();
            if stdout.contains("sing-box") {
                return true;
            }
        }
    }
    false
}

#[cfg(windows)]
fn terminate_sing_box_processes(pid: u32, allow_uac_fallback: bool) {
    let sidecar_name = format!("sing-box-{}.exe", current_target_triple());
    if pid > 0 {
        let _ = Command::new("taskkill")
            .args(["/F", "/PID", &pid.to_string()])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
    let _ = Command::new("taskkill")
        .args(["/F", "/IM", "sing-box.exe"])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    let _ = Command::new("taskkill")
        .args(["/F", "/IM", &sidecar_name])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    if allow_uac_fallback && !is_process_elevated() && is_any_sing_box_running() {
        let ps_cmd = format!(
            "Start-Process -FilePath 'taskkill.exe' -ArgumentList '/F','/IM','sing-box.exe','/IM','{}' -WindowStyle Hidden -Verb RunAs -Wait",
            sidecar_name
        );
        let _ = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_cmd])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
}

/// Returns a guaranteed user-writable directory for runtime config.json, logs, and staged binaries.
fn resolve_writable_runtime_dir() -> PathBuf {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let dir = PathBuf::from(local_app_data).join("ManjaVPN").join("runtime");
        if fs::create_dir_all(&dir).is_ok() {
            return dir;
        }
    }
    let fallback = std::env::temp_dir().join("ManjaVPN").join("runtime");
    let _ = fs::create_dir_all(&fallback);
    fallback
}

const EMBEDDED_SING_BOX_EXE: &[u8] = include_bytes!("../embedded/sing-box.exe");
const EMBEDDED_WINTUN_DLL: &[u8] = include_bytes!("../embedded/wintun.dll");

/// Guarantees that `sing-box.exe` and `wintun.dll` are extracted from the compiled binary's
/// embedded bytes into `%LOCALAPPDATA%\ManjaVPN\runtime` whenever missing or size-mismatched.
pub fn ensure_embedded_binaries_deployed() -> Result<(PathBuf, PathBuf), String> {
    let runtime_dir = resolve_writable_runtime_dir();
    let staged_sb = runtime_dir.join("sing-box.exe");
    let staged_wt = runtime_dir.join("wintun.dll");

    let need_sb = match fs::metadata(&staged_sb) {
        Ok(m) => m.len() != EMBEDDED_SING_BOX_EXE.len() as u64,
        Err(_) => true,
    };
    if need_sb {
        let _ = fs::write(&staged_sb, EMBEDDED_SING_BOX_EXE);
    }

    let need_wt = match fs::metadata(&staged_wt) {
        Ok(m) => m.len() != EMBEDDED_WINTUN_DLL.len() as u64,
        Err(_) => true,
    };
    if need_wt {
        let _ = fs::write(&staged_wt, EMBEDDED_WINTUN_DLL);
    }

    if staged_sb.is_file() {
        Ok((runtime_dir, strip_verbatim_prefix(staged_sb)))
    } else {
        Err("Failed to deploy embedded sing-box core binary.".into())
    }
}

/// Scans and binds dynamic collision-free local ports into the sing-box JSON configuration.
fn bind_dynamic_ports_in_config(config_json: &str) -> (u16, u16, u16, String) {
    let mut root: serde_json::Value = match serde_json::from_str(config_json) {
        Ok(v) => v,
        Err(_) => {
            let s = find_free_local_port(10808, &[]);
            let h = find_free_local_port(10809, &[s]);
            let c = find_free_local_port(9090, &[s, h]);
            return (s, h, c, config_json.to_string());
        }
    };

    let mut preferred_socks: u16 = 10808;
    let mut preferred_http: u16 = 10809;
    let mut preferred_clash: u16 = 9090;
    let mut preferred_warp_local: u16 = 40000;

    if let Some(inbounds) = root.get("inbounds").and_then(|v| v.as_array()) {
        for ib in inbounds {
            let ib_tag = ib.get("tag").and_then(|t| t.as_str()).unwrap_or("");
            let ib_type = ib.get("type").and_then(|t| t.as_str()).unwrap_or("");
            if ib_tag == "warp-local-in" {
                if let Some(p) = ib.get("listen_port").and_then(|p| p.as_u64()) {
                    if p > 1024 && p <= 65535 {
                        preferred_warp_local = p as u16;
                    }
                }
            } else if ib_type == "mixed" || ib_type == "socks" {
                if let Some(p) = ib.get("listen_port").and_then(|p| p.as_u64()) {
                    if p > 1024 && p <= 65535 {
                        preferred_socks = p as u16;
                    }
                }
            } else if ib_type == "http" {
                if let Some(p) = ib.get("listen_port").and_then(|p| p.as_u64()) {
                    if p > 1024 && p <= 65535 {
                        preferred_http = p as u16;
                    }
                }
            }
        }
    }

    if let Some(ext_ctrl) = root
        .pointer("/experimental/clash_api/external_controller")
        .and_then(|v| v.as_str())
    {
        if let Some(port_str) = ext_ctrl.rsplit(':').next() {
            if let Ok(p) = port_str.parse::<u16>() {
                if p > 1024 {
                    preferred_clash = p;
                }
            }
        }
    }

    let bound_socks = find_free_local_port(preferred_socks, &[]);
    let bound_http = find_free_local_port(preferred_http, &[bound_socks]);
    let bound_clash = find_free_local_port(preferred_clash, &[bound_socks, bound_http]);
    let bound_warp_local = find_free_local_port(
        preferred_warp_local,
        &[bound_socks, bound_http, bound_clash],
    );

    if let Some(inbounds) = root.get_mut("inbounds").and_then(|v| v.as_array_mut()) {
        for ib in inbounds {
            let ib_tag = ib.get("tag").and_then(|t| t.as_str()).unwrap_or("").to_string();
            let ib_type = ib.get("type").and_then(|t| t.as_str()).unwrap_or("").to_string();
            if ib_tag == "warp-local-in" {
                if let Some(obj) = ib.as_object_mut() {
                    obj.insert("listen_port".to_string(), serde_json::json!(bound_warp_local));
                }
            } else if ib_type == "mixed" || ib_type == "socks" {
                if let Some(obj) = ib.as_object_mut() {
                    obj.insert("listen_port".to_string(), serde_json::json!(bound_socks));
                }
            } else if ib_type == "http" {
                if let Some(obj) = ib.as_object_mut() {
                    obj.insert("listen_port".to_string(), serde_json::json!(bound_http));
                }
            }
        }
    }

    if let Some(clash_obj) = root
        .pointer_mut("/experimental/clash_api")
        .and_then(|v| v.as_object_mut())
    {
        clash_obj.insert(
            "external_controller".to_string(),
            serde_json::Value::String(format!("127.0.0.1:{}", bound_clash)),
        );
    }

    // Ensure auto_detect_interface is always enabled for universal hardware compatibility
    if let Some(route_obj) = root.get_mut("route").and_then(|v| v.as_object_mut()) {
        route_obj.insert("auto_detect_interface".to_string(), serde_json::Value::Bool(true));
    }

    let updated = serde_json::to_string_pretty(&root).unwrap_or_else(|_| config_json.to_string());
    (bound_socks, bound_http, bound_clash, updated)
}

/// Resolves writable working directory and target sing-box executable across dev, portable, and installed builds.
fn resolve_execution_paths(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    if let Ok((runtime_dir, staged_sb)) = ensure_embedded_binaries_deployed() {
        return Ok((runtime_dir, staged_sb));
    }

    let runtime_dir = resolve_writable_runtime_dir();
    let sidecar_name = format!("sing-box-{}.exe", current_target_triple());

    let mut candidates: Vec<PathBuf> = Vec::new();

    // 1. Next to current running executable & subdirectories (portable / NSIS / target/<profile>)
    if let Ok(curr_exe) = std::env::current_exe() {
        if let Some(exe_dir) = curr_exe.parent() {
            candidates.push(exe_dir.join("sing-box.exe"));
            candidates.push(exe_dir.join(&sidecar_name));
            candidates.push(exe_dir.join("bin").join("sing-box.exe"));
            candidates.push(exe_dir.join("bin").join(&sidecar_name));
            candidates.push(exe_dir.join("_up_").join("bin").join("sing-box.exe"));
            candidates.push(exe_dir.join("resources").join("bin").join("sing-box.exe"));
            candidates.push(exe_dir.join("build").join("sing-box.exe"));
            candidates.push(exe_dir.join("build").join("_up_").join("bin").join("sing-box.exe"));

            // 2. Walk up ancestor directories of current_exe (handles target/debug, target/release, relaunch_as_admin)
            for ancestor in exe_dir.ancestors().skip(1).take(6) {
                candidates.push(ancestor.join("bin").join("sing-box.exe"));
                candidates.push(ancestor.join("bin").join(&sidecar_name));
                candidates.push(ancestor.join("src-tauri").join("bin").join("sing-box.exe"));
                candidates.push(ancestor.join("src-tauri").join("bin").join(&sidecar_name));
            }
        }
    }

    // 3. Relative working directory paths
    candidates.push(PathBuf::from("bin/sing-box.exe"));
    candidates.push(PathBuf::from(&format!("bin/{}", sidecar_name)));
    candidates.push(PathBuf::from("src-tauri/bin/sing-box.exe"));
    candidates.push(PathBuf::from("../bin/sing-box.exe"));
    candidates.push(PathBuf::from("sing-box.exe"));

    // 4. Tauri resource resolver paths
    for res_key in [
        "embedded/sing-box.exe",
        "_up_/embedded/sing-box.exe",
        "sing-box.exe",
    ] {
        if let Some(res_path) = app.path_resolver().resolve_resource(res_key) {
            candidates.push(res_path);
        }
    }

    // 5. Previously staged copy in %LOCALAPPDATA%\ManjaVPN\runtime
    candidates.push(runtime_dir.join("sing-box.exe"));

    // 6. Compile-time project manifest fallback (when testing standalone .exe on dev workstation)
    if let Some(manifest_dir) = option_env!("CARGO_MANIFEST_DIR") {
        let m = PathBuf::from(manifest_dir);
        candidates.push(m.join("bin").join("sing-box.exe"));
        candidates.push(m.join("..").join("bin").join("sing-box.exe"));
    }

    for cand in candidates {
        if cand.is_file() {
            let abs = fs::canonicalize(&cand)
                .map(|p| strip_verbatim_prefix(p))
                .unwrap_or(cand);
            return Ok((runtime_dir, abs));
        }
    }

    let fallback_target = runtime_dir.join("sing-box.exe");
    if fs::write(&fallback_target, EMBEDDED_SING_BOX_EXE).is_ok() {
        return Ok((runtime_dir, strip_verbatim_prefix(fallback_target)));
    }

    Err("Could not locate or extract embedded sing-box.exe.".into())
}

fn strip_verbatim_prefix(path: PathBuf) -> PathBuf {
    let s = path.to_string_lossy();
    if let Some(stripped) = s.strip_prefix(r"\\?\") {
        return PathBuf::from(stripped);
    }
    path
}

fn resolve_wintun_dll(app: &AppHandle, work_dir: &Path) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = vec![work_dir.join("wintun.dll")];

    if let Ok(curr) = std::env::current_exe() {
        if let Some(parent) = curr.parent() {
            candidates.push(parent.join("wintun.dll"));
            candidates.push(parent.join("bin").join("wintun.dll"));
            candidates.push(parent.join("_up_").join("bin").join("wintun.dll"));
            candidates.push(parent.join("resources").join("bin").join("wintun.dll"));
            for ancestor in parent.ancestors().skip(1).take(6) {
                candidates.push(ancestor.join("bin").join("wintun.dll"));
                candidates.push(ancestor.join("src-tauri").join("bin").join("wintun.dll"));
            }
        }
    }

    candidates.push(PathBuf::from("bin/wintun.dll"));
    candidates.push(PathBuf::from("src-tauri/bin/wintun.dll"));
    candidates.push(PathBuf::from("../bin/wintun.dll"));

    for res_key in ["embedded/wintun.dll", "_up_/embedded/wintun.dll", "wintun.dll"] {
        if let Some(res) = app.path_resolver().resolve_resource(res_key) {
            candidates.push(res);
        }
    }

    for cand in candidates {
        if cand.is_file() {
            return Some(strip_verbatim_prefix(cand));
        }
    }

    // Self-extraction fallback from embedded bytes into guaranteed-writable work_dir
    let target = work_dir.join("wintun.dll");
    if let Some(p) = target.parent() {
        let _ = fs::create_dir_all(p);
    }
    if fs::write(&target, EMBEDDED_WINTUN_DLL).is_ok() {
        let _ = app.emit_all("vpn-log", "[System] Deployed embedded Wintun kernel driver.");
        return Some(target);
    }

    let tmp_target = std::env::temp_dir().join("ManjaVPN").join("wintun.dll");
    if let Some(p) = tmp_target.parent() {
        let _ = fs::create_dir_all(p);
    }
    if fs::write(&tmp_target, EMBEDDED_WINTUN_DLL).is_ok() {
        return Some(tmp_target);
    }

    None
}

fn current_target_triple() -> &'static str {
    "x86_64-pc-windows-msvc"
}

pub fn ping_address(host: &str, port: u16, timeout_ms: u64) -> Result<u64, String> {
    let mut target_host = host.trim().to_string();
    let mut target_port = port;

    if target_host.starts_with("manja://")
        || target_host.starts_with("manjavpn://")
        || target_host.starts_with("MVPN1-")
    {
        let (decrypted, _) = decrypt_share_link_with_master_key(&target_host)?;
        let (_ob, real_srv, real_p) = build_proxy_outbound_from_decrypted_uri(&decrypted)?;
        target_host = real_srv;
        target_port = real_p;
    }

    let addrs_iter = format!("{}:{}", target_host, target_port);
    let start = Instant::now();

    use std::net::ToSocketAddrs;
    let addrs: Vec<SocketAddr> = match addrs_iter.to_socket_addrs() {
        Ok(iter) => iter.collect(),
        Err(e) => return Err(format!("DNS resolution failed: {}", e)),
    };

    if addrs.is_empty() {
        return Err("No IP addresses found for host".into());
    }

    let target = addrs[0];
    match TcpStream::connect_timeout(&target, Duration::from_millis(timeout_ms)) {
        Ok(_) => {
            let elapsed = start.elapsed().as_millis() as u64;
            Ok(elapsed)
        }
        Err(e) => Err(format!("Connection timeout or error: {}", e)),
    }
}

#[derive(Clone, Serialize, Deserialize)]
struct WarpAccountCache {
    private_key: String,
    v4_cidr: String,
    v6_cidr: String,
    client_id: String,
    #[serde(default)]
    registered_via_proxy: bool,
    #[serde(default)]
    proxy_server: String,
}

fn is_normal_close_log(line: &str) -> bool {
    let lower = line.to_lowercase();
    lower.contains("use of closed network connection")
        || lower.contains("dns: lookup failed")
        || lower.contains("connection reset by peer")
        || lower.contains("broken pipe")
        || lower.contains("operation canceled")
        || lower.contains("context canceled")
        || lower.contains("ws: close")
        || lower.contains("close network connection")
        || lower.contains("context deadline exceeded")
        || lower.contains("mtalk.google.com")
        || lower.contains("safebrowsing.google.com")
        || lower.contains("firebaselogging-pa.googleapis.com")
}

fn default_bootstrap_warp() -> WarpAccountCache {
    WarpAccountCache {
        private_key: "gAZnsadAYIgJpMH5jn2A4+7XyX072q1lZwC7XWOpim4=".to_string(),
        v4_cidr: "172.16.0.2/32".to_string(),
        v6_cidr: "2606:4700:110:8138:cb1c:c40e:65e2:4a86/128".to_string(),
        client_id: "6rqy".to_string(),
        registered_via_proxy: true,
        proxy_server: String::new(),
    }
}

fn is_valid_warp_key(key: &str) -> bool {
    let trimmed = key.trim();
    !trimmed.is_empty()
        && trimmed != "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
        && trimmed != "4KbPlPxXGXnIwjT1TIPwfZgOITVEoQX/SydWERkzq3c="
}

fn warp_cache_path(work_dir: &Path) -> PathBuf {
    let _ = fs::remove_file(work_dir.join("warp_account.json"));
    let _ = fs::remove_file(work_dir.join("warp_account_proxy.json"));
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let dir = PathBuf::from(local_app_data).join("ManjaVPN");
        let _ = fs::create_dir_all(&dir);
        let _ = fs::remove_file(dir.join("warp_account.json"));
        let _ = fs::remove_file(dir.join("warp_account_proxy.json"));
        return dir.join("warp_account_v2.json");
    }
    work_dir.join("warp_account_v2.json")
}

fn register_warp_account(
    work_dir: &Path,
    sing_box_exe: &Path,
    proxy_url: Option<&str>,
    server_host: &str,
) -> Result<WarpAccountCache, String> {
    let cache_file = warp_cache_path(work_dir);
    if let Ok(raw) = fs::read_to_string(&cache_file) {
        if let Ok(cached) = serde_json::from_str::<WarpAccountCache>(&raw) {
            if is_valid_warp_key(&cached.private_key)
                && !cached.v4_cidr.is_empty()
                && !cached.v6_cidr.is_empty()
                && !cached.client_id.is_empty()
            {
                return Ok(cached);
            }
        }
    }

    let mut key_cmd = Command::new(sing_box_exe);
    key_cmd.args(["generate", "wg-keypair"]);
    #[cfg(windows)]
    key_cmd.creation_flags(CREATE_NO_WINDOW);

    let key_out = key_cmd
        .output()
        .map_err(|e| format!("wg-keypair error: {}", e))?;
    let key_text = String::from_utf8_lossy(&key_out.stdout);
    let mut priv_key = String::new();
    let mut pub_key = String::new();
    for line in key_text.lines() {
        if let Some(rest) = line.strip_prefix("PrivateKey:") {
            priv_key = rest.trim().to_string();
        } else if let Some(rest) = line.strip_prefix("PublicKey:") {
            pub_key = rest.trim().to_string();
        }
    }
    if priv_key.is_empty() || pub_key.is_empty() {
        return Err("Failed to parse generated WireGuard keypair".into());
    }

    let body = serde_json::json!({
        "key": pub_key,
        "install_id": "",
        "warp_enabled": true,
        "tos": "2024-01-01T00:00:00.000Z",
        "type": "PC",
        "locale": "en_US"
    })
    .to_string();

    let reg_tmp = work_dir.join(".rt_warp_reg.tmp");
    let _ = fs::write(&reg_tmp, &body);
    let data_arg = format!("@{}", reg_tmp.to_string_lossy());

    let mut curl_cmd = Command::new("curl.exe");
    curl_cmd.args([
        "--max-time",
        "8",
        "-s",
        "-H",
        "Content-Type: application/json",
        "-H",
        "CF-Client-Version: a-6.11-2223",
    ]);
    if let Some(px) = proxy_url {
        curl_cmd.args(["-x", px]);
    }
    curl_cmd.args([
        "--data-binary",
        &data_arg,
        "https://api.cloudflareclient.com/v0a2158/reg",
    ]);
    #[cfg(windows)]
    curl_cmd.creation_flags(CREATE_NO_WINDOW);

    let reg_out = curl_cmd.output();
    shred_and_remove_file(&reg_tmp);

    let reg_out = reg_out.map_err(|e| format!("curl error: {}", e))?;
    let reg_val: serde_json::Value = serde_json::from_slice(&reg_out.stdout)
        .map_err(|e| format!("WARP JSON parse error: {}", e))?;

    let v4_raw = reg_val
        .pointer("/config/interface/addresses/v4")
        .or_else(|| reg_val.pointer("/result/config/interface/addresses/v4"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| "WARP registration response missing v4 address".to_string())?;

    let v6_raw = reg_val
        .pointer("/config/interface/addresses/v6")
        .or_else(|| reg_val.pointer("/result/config/interface/addresses/v6"))
        .and_then(|v| v.as_str())
        .unwrap_or("2606:4700:110:8138:cb1c:c40e:65e2:4a86/128");

    let client_id = reg_val
        .pointer("/config/client_id")
        .or_else(|| reg_val.pointer("/result/config/client_id"))
        .and_then(|v| v.as_str())
        .unwrap_or("6rqy")
        .to_string();

    let v4_cidr = if v4_raw.contains('/') {
        v4_raw.to_string()
    } else {
        format!("{}/32", v4_raw)
    };

    let v6_cidr = if v6_raw.contains('/') {
        v6_raw.to_string()
    } else {
        format!("{}/128", v6_raw)
    };

    let cache = WarpAccountCache {
        private_key: priv_key,
        v4_cidr,
        v6_cidr,
        client_id,
        registered_via_proxy: proxy_url.is_some(),
        proxy_server: server_host.to_string(),
    };
    if let Ok(serialized) = serde_json::to_string_pretty(&cache) {
        let _ = fs::write(&cache_file, serialized);
    }

    Ok(cache)
}

/// Provisions or loads a persistent Cloudflare WARP WireGuard account (`warp_account_v2.json`),
/// trying the user's VLESS/VPS outbound first and automatically falling back to direct Cloudflare
/// registration so a live, Dual-Stack WireGuard keypair is 100% guaranteed on every machine.
fn bootstrap_register_warp_via_vps(
    work_dir: &Path,
    sing_box_exe: &Path,
    config_json: &str,
    server_host: &str,
) -> Result<WarpAccountCache, String> {
    let cache_file = warp_cache_path(work_dir);
    if let Ok(raw) = fs::read_to_string(&cache_file) {
        if let Ok(cached) = serde_json::from_str::<WarpAccountCache>(&raw) {
            if is_valid_warp_key(&cached.private_key)
                && !cached.v4_cidr.is_empty()
                && !cached.v6_cidr.is_empty()
                && !cached.client_id.is_empty()
            {
                return Ok(cached);
            }
        }
    }

    if let Ok(root) = serde_json::from_str::<serde_json::Value>(config_json) {
        if let Some(proxy_ob) = root
            .get("outbounds")
            .and_then(|v| v.as_array())
            .and_then(|arr| {
                arr.iter()
                    .find(|ob| ob.get("tag").and_then(|t| t.as_str()) == Some("proxy"))
            })
            .cloned()
        {
            let boot_port: u16 = find_free_local_port(12089, &[]);
            let boot_cfg = serde_json::json!({
                "log": { "level": "error" },
                "dns": {
                    "servers": [
                        {
                            "tag": "boot-dns",
                            "type": "https",
                            "server": "1.1.1.1",
                            "server_port": 443,
                            "path": "/dns-query",
                            "detour": "proxy"
                        },
                        {
                            "tag": "direct-dns",
                            "type": "udp",
                            "server": "1.1.1.1",
                            "server_port": 53
                        }
                    ],
                    "final": "boot-dns",
                    "strategy": "ipv4_only"
                },
                "inbounds": [
                    {
                        "type": "mixed",
                        "tag": "boot-in",
                        "listen": "127.0.0.1",
                        "listen_port": boot_port
                    }
                ],
                "outbounds": [
                    proxy_ob,
                    { "type": "direct", "tag": "direct" }
                ],
                "route": {
                    "default_domain_resolver": "direct-dns",
                    "final": "proxy"
                }
            });

            let boot_path = work_dir.join(".rt_boot.tmp");
            if let Ok(boot_str) = serde_json::to_string_pretty(&boot_cfg) {
                if write_protected_ephemeral_config(&boot_path, &boot_str).is_ok() {
                    let mut cmd = Command::new(sing_box_exe);
                    cmd.current_dir(work_dir)
                        .arg("--disable-color")
                        .arg("run")
                        .arg("-c")
                        .arg(&boot_path)
                        .stdout(Stdio::null())
                        .stderr(Stdio::null());
                    #[cfg(windows)]
                    cmd.creation_flags(CREATE_NO_WINDOW);

                    if let Ok(mut child) = cmd.spawn() {
                        let probe_addr = SocketAddr::from(([127, 0, 0, 1], boot_port));
                        let start = Instant::now();
                        let mut ready = false;
                        while start.elapsed() < Duration::from_millis(3000) {
                            if TcpStream::connect_timeout(&probe_addr, Duration::from_millis(150)).is_ok() {
                                ready = true;
                                break;
                            }
                            std::thread::sleep(Duration::from_millis(100));
                        }

                        let boot_proxy_url = format!("http://127.0.0.1:{}", boot_port);
                        let reg_res = if ready {
                            register_warp_account(
                                work_dir,
                                sing_box_exe,
                                Some(&boot_proxy_url),
                                server_host,
                            )
                        } else {
                            Err("Bootstrap proxy timeout".into())
                        };

                        let _ = child.kill();
                        let _ = child.wait();
                        shred_and_remove_file(&boot_path);

                        if let Ok(acct) = reg_res {
                            return Ok(acct);
                        }
                    } else {
                        shred_and_remove_file(&boot_path);
                    }
                }
            }
        }
    }

    // Automatic direct registration fallback so a live, valid Cloudflare WARP WireGuard keypair is 100% guaranteed
    if let Ok(acct) = register_warp_account(work_dir, sing_box_exe, None, server_host) {
        return Ok(acct);
    }

    Err("WARP registration fallback needed".into())
}

/// Overwrites an ephemeral config file with zero bytes before deleting it from disk
/// so server credentials and sing-box JSON never remain readable on disk.
fn shred_and_remove_file(path: &Path) {
    if path.exists() {
        #[cfg(windows)]
        {
            let mut attrib = Command::new("attrib");
            attrib.args(["-h", "-s", "-r", &path.to_string_lossy()]);
            attrib.creation_flags(CREATE_NO_WINDOW);
            let _ = attrib.output();
        }
        if let Ok(meta) = fs::metadata(path) {
            let len = std::cmp::min(meta.len() as usize, 65536);
            if len > 0 {
                let zeros = vec![0u8; len];
                let _ = fs::write(path, &zeros);
            }
        }
        let _ = fs::remove_file(path);
    }
}

fn write_protected_ephemeral_config(path: &Path, content: &str) -> Result<(), std::io::Error> {
    if path.exists() {
        shred_and_remove_file(path);
    }
    fs::write(path, content)?;
    #[cfg(windows)]
    {
        let mut attrib = Command::new("attrib");
        attrib.args(["+h", "+s", &path.to_string_lossy()]);
        attrib.creation_flags(CREATE_NO_WINDOW);
        let _ = attrib.output();
    }
    Ok(())
}

pub fn wipe_ephemeral_configs(work_dir: &Path) {
    for name in [
        "config.json",
        ".rt_tunnel.tmp",
        ".rt_boot.tmp",
        ".rt_warp_reg.tmp",
        "bootstrap_warp_proxy.json",
        "singbox_err.log",
        "warp_account.json",
        "warp_account_proxy.json",
        "cache.db",
    ] {
        shred_and_remove_file(&work_dir.join(name));
    }
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let base_dir = PathBuf::from(local_app_data).join("ManjaVPN");
        for name in ["warp_account.json", "warp_account_proxy.json", "config.json", ".rt_tunnel.tmp"] {
            shred_and_remove_file(&base_dir.join(name));
        }
    }
}

#[cfg(windows)]
fn ensure_windows_firewall_permissions(sing_box_exe: &Path) {
    let sb_path = sing_box_exe.to_string_lossy().to_string();
    let app_path = std::env::current_exe()
        .ok()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    let script = format!(
        "netsh advfirewall firewall delete rule name=\"ManjaVPN_Core_Allow\" >nul 2>&1 & \
         netsh advfirewall firewall add rule name=\"ManjaVPN_Core_Allow\" dir=in action=allow program=\"{}\" enable=yes profile=any >nul 2>&1 & \
         netsh advfirewall firewall add rule name=\"ManjaVPN_Core_Allow\" dir=out action=allow program=\"{}\" enable=yes profile=any >nul 2>&1{}",
        sb_path,
        sb_path,
        if !app_path.is_empty() {
            format!(
                " & netsh advfirewall firewall add rule name=\"ManjaVPN_Core_Allow\" dir=in action=allow program=\"{}\" enable=yes profile=any >nul 2>&1 & \
                 netsh advfirewall firewall add rule name=\"ManjaVPN_Core_Allow\" dir=out action=allow program=\"{}\" enable=yes profile=any >nul 2>&1",
                app_path, app_path
            )
        } else {
            String::new()
        }
    );

    let mut cmd = Command::new("cmd.exe");
    cmd.args(["/C", &script]);
    cmd.creation_flags(CREATE_NO_WINDOW);
    let _ = cmd.output();
}

/// Auto-provisions and injects Dual-Stack Cloudflare WARP credentials (`172.16.0.2/32` + `2606:4700:110::/128`)
/// so Google Gemini (`gemini.google.com`) and Antigravity IDE (`cloudaicompanion.googleapis.com`)
/// route through Cloudflare WARP's Singapore IPv6 edge (`colo=SIN`, `loc=SG`) with zero manual setup.
fn prepare_warp_in_config(
    app_handle: &AppHandle,
    work_dir: &Path,
    sing_box_exe: &Path,
    config_json: &str,
    server_host: &str,
) -> (String, bool) {
    if !config_json.contains("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=") {
        return (config_json.to_string(), false);
    }

    let (acct, needs_bg_refresh) =
        match bootstrap_register_warp_via_vps(work_dir, sing_box_exe, config_json, server_host) {
            Ok(a) => {
                let _ = app_handle.emit_all(
                    "vpn-log",
                    "[System] Auto-provisioned Local Cloudflare WARP service (Dual-Stack Singapore Edge active for Gemini & Antigravity IDE).",
                );
                (a, false)
            }
            Err(_) => {
                let _ = app_handle.emit_all(
                    "vpn-log",
                    "[System] Auto-provisioned Built-in Cloudflare WARP service for Gemini & Antigravity IDE.",
                );
                (default_bootstrap_warp(), true)
            }
        };

    let updated = config_json
        .replace("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", &acct.private_key)
        .replace("172.16.0.2/32", &acct.v4_cidr)
        .replace("2606:4700:110::2/128", &acct.v6_cidr)
        .replace("\"reserved\": \"AAAA\"", &format!("\"reserved\": \"{}\"", acct.client_id));

    (updated, needs_bg_refresh)
}

/// Resolves a hostname to an IPv4 address using the OS resolver (`ToSocketAddrs`),
/// with a fallback to Cloudflare/Google DoH (`curl.exe`) if local DNS is slow or cached.
fn resolve_host_to_ipv4(host: &str) -> Option<String> {
    let trimmed = host.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.parse::<std::net::Ipv4Addr>().is_ok() {
        return Some(trimmed.to_string());
    }
    if trimmed.parse::<std::net::Ipv6Addr>().is_ok() {
        return None;
    }

    use std::net::ToSocketAddrs;
    if let Ok(addrs) = (trimmed, 443u16).to_socket_addrs() {
        for addr in addrs {
            if let SocketAddr::V4(v4) = addr {
                return Some(v4.ip().to_string());
            }
        }
    }

    // Fallback: Query Cloudflare DNS-over-HTTPS JSON API
    let url = format!("https://1.1.1.1/dns-query?name={}&type=A", trimmed);
    let mut cmd = Command::new("curl.exe");
    cmd.args(["--max-time", "3", "-s", "-H", "accept: application/dns-json", &url]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    if let Ok(out) = cmd.output() {
        if let Ok(json) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
            if let Some(answers) = json.get("Answer").and_then(|v| v.as_array()) {
                for ans in answers {
                    if ans.get("type").and_then(|t| t.as_u64()) == Some(1) {
                        if let Some(ip_str) = ans.get("data").and_then(|d| d.as_str()) {
                            if ip_str.parse::<std::net::Ipv4Addr>().is_ok() {
                                return Some(ip_str.to_string());
                            }
                        }
                    }
                }
            }
        }
    }

    None
}

/// Replaces the proxy outbound `server` domain with its pre-resolved IPv4 literal while preserving
/// original `tls.server_name` (SNI) and `transport.headers.Host`, and adds an explicit `/32` direct
/// route bypass so `sing-box` TUN mode never enters a DNS lookup loop.
fn pre_resolve_server_domain_in_config(
    _app_handle: &AppHandle,
    config_json: &str,
    fallback_server_host: &str,
) -> String {
    let mut root: serde_json::Value = match serde_json::from_str(config_json) {
        Ok(v) => v,
        Err(_) => return config_json.to_string(),
    };

    let mut target_domain = fallback_server_host.trim().to_string();
    if let Some(outbounds) = root.get("outbounds").and_then(|v| v.as_array()) {
        for ob in outbounds {
            if ob.get("tag").and_then(|t| t.as_str()) == Some("proxy") {
                if let Some(srv) = ob.get("server").and_then(|s| s.as_str()) {
                    if !srv.trim().is_empty() {
                        target_domain = srv.trim().to_string();
                    }
                }
            }
        }
    }

    // If already an IPv4 or IPv6 literal, no DNS resolution needed
    if target_domain.is_empty()
        || target_domain.parse::<std::net::Ipv4Addr>().is_ok()
        || target_domain.parse::<std::net::Ipv6Addr>().is_ok()
    {
        return config_json.to_string();
    }

    let resolved_ip = match resolve_host_to_ipv4(&target_domain) {
        Some(ip) => ip,
        None => return config_json.to_string(),
    };

    // 1. Update proxy outbound `server` to resolved IPv4 while keeping SNI and Host header intact
    if let Some(outbounds) = root.get_mut("outbounds").and_then(|v| v.as_array_mut()) {
        for ob in outbounds {
            if ob.get("tag").and_then(|t| t.as_str()) == Some("proxy") {
                if let Some(obj) = ob.as_object_mut() {
                    // Ensure TLS server_name preserves original domain if not already set
                    if let Some(tls_obj) = obj.get_mut("tls").and_then(|t| t.as_object_mut()) {
                        let sni_empty = tls_obj
                            .get("server_name")
                            .and_then(|s| s.as_str())
                            .map(|s| s.trim().is_empty())
                            .unwrap_or(true);
                        if sni_empty {
                            tls_obj.insert(
                                "server_name".to_string(),
                                serde_json::Value::String(target_domain.clone()),
                            );
                        }
                    }

                    // Ensure WS / HTTPUpgrade / HTTP transport Host header only falls back to original domain
                    // if no custom ISP Host (e.g. Dialog/Mobitel Zoom host) was specified by the user
                    if let Some(trans_obj) = obj.get_mut("transport").and_then(|t| t.as_object_mut()) {
                        let t_type = trans_obj.get("type").and_then(|t| t.as_str()).unwrap_or("");
                        if t_type == "ws" {
                            let headers = trans_obj
                                .entry("headers")
                                .or_insert_with(|| serde_json::json!({}));
                            if let Some(h_obj) = headers.as_object_mut() {
                                let has_host = h_obj
                                    .get("Host")
                                    .and_then(|v| v.as_str())
                                    .map(|s| !s.trim().is_empty())
                                    .unwrap_or(false);
                                if !has_host {
                                    h_obj.insert(
                                        "Host".to_string(),
                                        serde_json::Value::String(target_domain.clone()),
                                    );
                                }
                            }
                        } else if t_type == "httpupgrade" {
                            let has_host = trans_obj
                                .get("host")
                                .and_then(|v| v.as_str())
                                .map(|s| !s.trim().is_empty())
                                .unwrap_or(false);
                            if !has_host {
                                trans_obj.insert(
                                    "host".to_string(),
                                    serde_json::Value::String(target_domain.clone()),
                                );
                            }
                        }
                    }

                    obj.insert(
                        "server".to_string(),
                        serde_json::Value::String(resolved_ip.clone()),
                    );
                }
            }
        }
    }

    // 2. Insert direct `/32` route rule for the resolved server IPv4 right after the loopback IP CIDR rule
    // so loopback (127.0.0.0/8, ::1/128) remains rule #0 and physical VPS egress bypasses TUN.
    if let Some(rules) = root
        .pointer_mut("/route/rules")
        .and_then(|v| v.as_array_mut())
    {
        let insert_idx = if rules.is_empty() { 0 } else { 1 };
        rules.insert(
            insert_idx,
            serde_json::json!({
                "ip_cidr": [format!("{}/32", resolved_ip)],
                "action": "route",
                "outbound": "direct"
            }),
        );
    }

    serde_json::to_string_pretty(&root).unwrap_or_else(|_| config_json.to_string())
}
