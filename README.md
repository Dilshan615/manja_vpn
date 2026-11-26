# ⚡ Manja VPN Desktop Client

<p align="center">
  <img src="src-tauri/icons/128x128.png" alt="Manja VPN Logo" width="110" />
</p>

<p align="center">
  <b>Next-Generation, Cyberpunk-Themed Windows VPN Client powered by sing-box v1.14.4 & Tauri.</b><br/>
  <i>Engineered for Pure Direct Gaming TUN, Ultra-Low Latency Browsing, Rock-Solid Windows 11 Stability, and Seamless AI Unlocking.</i>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20(x64)-0078D6?style=for-the-badge&logo=windows" alt="Platform" />
  <img src="https://img.shields.io/badge/Core-sing--box%20v1.14.4-6A0DAD?style=for-the-badge&logo=box" alt="sing-box" />
  <img src="https://img.shields.io/badge/Framework-Tauri%20v1.8%20%2B%20Rust-FFC107?style=for-the-badge&logo=rust" alt="Tauri + Rust" />
  <img src="https://img.shields.io/badge/Frontend-React%2018%20%2B%20Tailwind-00D2FF?style=for-the-badge&logo=react" alt="React + Tailwind" />
  <img src="https://img.shields.io/badge/License-MIT-success?style=for-the-badge" alt="License" />
</p>

---

## 🌟 Overview

**Manja VPN** is a modern, lightweight, high-performance desktop VPN client for Windows. Built with **Tauri (Rust)** and **React 18 + TypeScript**, it combines the **`sing-box v1.14.4` universal proxy core** with an embedded **`wintun.dll` kernel-level virtual network adapter** to deliver maximum throughput, full UDP/XUDP support, and minimal system footprint (< 30MB RAM idle).

### ✨ Key Highlights
- **4-Card Smart Operation Modes**: Instant one-click presets for **All Mode / Normal Using** *(Default)*, **AI & Work Unlock**, **Full PC & Gaming**, and **High-Speed Downloading** — no complex YAML or routing rules required.
- **Pure Direct Gaming TUN Mode**: Completely disables local HTTP/SOCKS proxy layers and resets Windows System Proxy (`ProxyEnable = 0`), routing all system TCP & UDP (`xudp`) packets directly from the kernel `ManjaTun` adapter (`MTU 1500`, `endpoint_independent_nat: true`) straight to your VPS with zero WARP detour overhead.
- **Dedicated AI Unlocking (Gemini, ChatGPT, Claude, Antigravity IDE, Cursor)**: Dual-Stack Cloudflare WARP WireGuard chaining to Singapore IPv6 edge nodes (`2606:4700:110::`) that completely eliminates *"Gemini isn't currently supported in your country"* region blocks.
- **Row-by-Row Gateway Nodes & Line-by-Line Code Inspector**: Sleek full-width server profile rows featuring protocol/security/network/flow badges, live latency pills, and an expandable syntax-highlighted `sing-box` JSON Code Inspector with **Mask / Reveal** secret protection and one-click **Copy JSON**.
- **Embedded `wintun.dll` & Self-Healing Runtime**: Compiles `wintun.dll` directly inside the Rust executable (`include_bytes!`) and automatically deploys it side-by-side with `sing-box.exe`, while writing runtime configs and WARP credentials to `%LOCALAPPDATA%\ManjaVPN\runtime` (zero `Program Files` permission errors).
- **Smart UAC Elevation & Clean Process Lifecycle**: Launches directly without prompts when already running as Administrator or in System Proxy modes, and seamlessly elevates `sing-box.exe` via Windows UAC when starting TUN mode as a standard user.
- **Crash-Proof Windows 11 24H2 Engine**: Direct `api-ms-win-core-synch-l1-2-0.dll` `raw-dylib` linkage eliminating the Windows 11 `vertdll.dll 0xc0000005` VBS enclave access violation crash.
- **System Tray & Firewall Kill Switch**: Full background tray minimization, quick connect/disconnect menu, automatic WinINet proxy cleanup, and optional Windows Firewall leak protection.

---

## 🚀 Four Smart Operation Modes

Choose your mode with a single click — DNS, ports, WebRTC/UDP, and kernel routing configure themselves automatically:

| Mode | Icon | Routing Architecture | Best For | Admin Rights |
| :--- | :---: | :--- | :--- | :---: |
| **All Mode / Normal Using** *(Default)* | 💠 | **Balanced Direct Kernel TUN (`ManjaTun`)** (`auto_route: true`, `strict_route: false`, full TCP & UDP/WebRTC, zero WARP overhead) | Chrome/Edge, YouTube, **Discord (Voice & Screen Share)**, **WhatsApp Desktop**, Telegram, daily apps | **Auto-Elevated** (Skips prompt if already Admin) |
| **AI & Work Unlock** | ✨ | **Direct Proxy + Dual-Stack Cloudflare WARP WireGuard** (Singapore IPv6 detour for Google AI, Gemini, Antigravity IDE, Claude, ChatGPT, Cursor + localhost IPC bypass) | **Google Gemini, AI Studio, Antigravity IDE, Claude, ChatGPT, Cursor** | **No** (Standard User) |
| **Full PC & Gaming** | 🎮 | **Pure Direct Kernel TUN (`ManjaTun` / `wintun.dll`)** (Local proxy disabled, `ProxyEnable = 0`, `auto_route` + `strict_route: true`, `MTU 1500`, full UDP `xudp` & `endpoint_independent_nat`) | Online multiplayer games (Valorant, CS2, Steam, Discord voice), emulators, lowest gaming ping | **Auto-Elevated** (Skips prompt if already Admin) |
| **High-Speed Downloading** | ⬇️ | **Max-Throughput Direct TUN (`ManjaTun`)** (`MTU 1500`, `TCP Fast Open`, `8192` DNS cache, unthrottled QUIC/UDP + optional `h2mux` 8x connection multiplexing) | Torrents, IDM, Steam/Epic game downloads, 4K/8K video & large file transfers | **Auto-Elevated** (Skips prompt if already Admin) |

> 💡 **Live Auto-Switching:** Switching modes while connected automatically rebuilds the `sing-box` configuration and hot-switches the active tunnel seamlessly.

---

## 🎮 Pure Direct TUN Architecture (Full PC & Games)

In **Full PC & Games** mode, Manja VPN eliminates all local proxy middlemen for minimum gaming ping and full NAT/UDP compatibility:
- **Zero Local Proxy Overhead**: Local `mixed` HTTP/SOCKS5 inbound is omitted and Windows System Proxy is explicitly disabled (`ProxyEnable = 0`).
- **Kernel-to-VPS Packet Path**: All system TCP & UDP traffic enters `ManjaTun` (`stack: "system"`, `mtu: 1500`, `endpoint_independent_nat: true`) and routes directly to the VLESS/VMess/Trojan/Shadowsocks outbound with `packet_encoding: "xudp"`.
- **Loop-Free Server Egress & DNS Hijacking**: Explicit direct bypass rules for your VPS server IP/domain plus `hijack-dns` on port `53` and `sing-box v1.14.4` native direct `local-dns` resolution prevent TUN routing loops and dial timeouts.

---

## 🤖 Google Gemini & Antigravity IDE Unblock Architecture

Certain international VPS IPv6 ranges are misclassified by Google's geolocation databases, triggering *"Gemini isn’t currently supported in your country."*

Manja VPN resolves this automatically in **AI & Work Unlock** mode:
1. **Cloudflare WARP Dual-Stack WireGuard Endpoint**: Automatically provisions and caches a Cloudflare WARP WireGuard keypair & client reservation (`%LOCALAPPDATA%\ManjaVPN\warp_account.json`, `mtu: 1420`) with an instant built-in bootstrap fallback.
2. **Targeted AI Domain Detour**: Routes Google AI & Antigravity IDE endpoints (`gemini.google.com`, `aistudio.google.com`, `generativelanguage.googleapis.com`, `cloudcode-pa.googleapis.com`, `*.google.com`, `*.gstatic.com`, `*.antigravity.*`, `chatgpt.com`, `claude.ai`, `cursor.com`) through `warp-ep` with `prefer_ipv6` DNS strategy.
3. **Localhost & LAN Bypass**: Traffic to `localhost`, `127.0.0.0/8`, `::1/128`, `.local`, `.internal`, and private RFC1918 LAN subnets routes directly so Antigravity IDE language servers and local dev servers never loop through the proxy.

```text
[Browser / Antigravity IDE / Desktop Apps]
               │
               ├── Localhost / 127.0.0.1 / LAN ──► [Direct Outbound] ──► Local IDE & Dev Servers (Zero Loop)
               │
               ▼
   [Manja VPN sing-box v1.14.4 Core]
               │
      Is domain AI / Google / Antigravity? (AI & Work Unlock Mode)
      ├── YES ──► [Cloudflare WARP WireGuard (Singapore IPv6)] ──► Gemini / Antigravity Unlocked
      └── NO  ──► [Direct VLESS / VMess / Trojan / SS Server]  ──► Full-Speed Low-Latency Internet
```

---

## 🖥️ Gateway Nodes & Row-by-Row Code Inspector

The **Gateway Nodes & Profiles** vault (`ServerDrawer.tsx`) features a clean, privacy-safe row-by-row interface:
- **Full-Width Node Rows**: Displays sequential index (`#01`, `#02`), active glow indicator, protocol (`VLESS`, `VMESS`, `TROJAN`, `SHADOWSOCKS`), security (`REALITY`, `TLS`), transport (`TCP`, `WS`, `GRPC`), XTLS flow (`xtls-rprx-vision`), SNI/Port summary, and color-coded ping latency badges.
- **Expandable `{ } CODE` Inspector**: Click **`CODE`** on any node row to inspect the exact `sing-box` outbound JSON schema rendered **row-by-row with line numbers** and syntax highlighting:
  - **Mask / Reveal Toggle**: Keeps server IPs, UUIDs, passwords, and Reality keys masked (`••••••••`) by default, with one-click reveal when needed.
  - **Copy JSON**: Copies the formatted outbound JSON directly to the clipboard.
- **Multi-Format Vault Import**: Paste `vless://`, `vmess://`, `trojan://`, `ss://` share links directly from clipboard or import raw `sing-box` JSON via the built-in **RAW JSON** editor (includes a one-click sample template).

---

## 🛡️ Windows 11 24H2 Stability & Self-Contained Runtime

- **Windows 11 24H2 `vertdll.dll` Crash Fix**: Enforces `raw-dylib` linkage against `api-ms-win-core-synch-l1-2-0` (`WaitOnAddress`, `WakeByAddressSingle`, `WakeByAddressAll`) in `src-tauri/src/main.rs` and uses solid frameless window composition (`"transparent": false`).
- **Guaranteed Binary & Driver Discovery**:
  - `src-tauri/build.rs` automatically stages `sing-box.exe`, sidecar binaries, and `wintun.dll` into `target/<profile>/` during every build.
  - `wintun.dll` is embedded directly inside the Rust binary (`include_bytes!("../bin/wintun.dll")`) and automatically extracted beside `sing-box.exe` (`LOAD_LIBRARY_SEARCH_APPLICATION_DIR` compliant) if missing on disk.
  - Runtime `config.json`, `warp_account.json`, and core error logs execute from `%LOCALAPPDATA%\ManjaVPN\runtime`, guaranteeing write access whether installed per-user or in `C:\Program Files\Manja VPN`.
- **Dedicated WebView2 User Data Folder**: Isolates WebView2 state in `%LOCALAPPDATA%\ManjaVPN\EBWebView` so elevated and standard launches never conflict on permissions.

---

## 🛠️ Supported Protocols

- **VLESS**: XTLS-Reality (`xtls-rprx-vision`), TLS, uTLS (`chrome` / `firefox` / `safari`), TCP, WebSocket, gRPC, XUDP packet encoding
- **VMess**: Auto/AEAD security, TLS, uTLS, TCP, WebSocket, XUDP packet encoding
- **Trojan**: TLS, uTLS, TCP, WebSocket
- **Shadowsocks**: Modern AEAD & 2022 ciphers (`2022-blake3-aes-128-gcm`, `aes-256-gcm`, `chacha20-ietf-poly1305`)
- **Custom Sing-Box JSON**: Direct outbound or full configuration JSON import

---

## 📂 Project Structure

```text
manja_vpn/
├── bin/                              # Source core binaries
│   ├── sing-box.exe                  # sing-box v1.14.4 universal proxy engine
│   ├── sing-box-x86_64-pc-windows-msvc.exe
│   └── wintun.dll                    # WireGuard Wintun kernel driver (x64)
├── src-tauri/                        # Rust Backend & Native Windows Integration
│   ├── build.rs                      # Auto-stages binaries & embeds admin.manifest
│   ├── Cargo.toml                    # Rust dependencies & Tauri v1.8 features
│   ├── tauri.conf.json               # Window, tray, externalBin & NSIS bundle config
│   ├── admin.manifest                # Windows 10/11 PerMonitorV2 DPI & UAC manifest
│   └── src/
│       ├── main.rs                   # Entrypoint, crash hook, tray menu, Win11 raw-dylib fix
│       └── vpn.rs                    # Core lifecycle, embedded wintun, WinINet proxy, WARP & UAC
├── src/                              # React 18 + TypeScript + Tailwind Frontend
│   ├── components/
│   │   ├── TitleBar.tsx              # Custom draggable frameless cyberpunk titlebar
│   │   ├── Sidebar.tsx               # Collapsible left navigation rail
│   │   ├── HeroConnectionHub.tsx     # Holographic power ring, uptime & status banner
│   │   ├── LiveTelemetry.tsx         # Real-time upload/download gauges & traffic graph
│   │   ├── ServerDrawer.tsx          # Row-by-row gateway nodes & line-by-line code inspector
│   │   ├── SettingsDrawer.tsx        # 3-Button Smart Mode selector & Kill Switch toggle
│   │   ├── LogDrawer.tsx             # Sanitized real-time system & core log console
│   │   ├── DataHistoryScreen.tsx     # Session history & bandwidth analytics
│   │   └── ErrorBoundary.tsx         # Resilient UI error boundary
│   ├── hooks/
│   │   └── useVpnStorage.ts          # Persistent local storage for profiles, settings & history
│   ├── utils/
│   │   ├── configGenerator.ts        # sing-box v1.14.4 config builder (Direct, WARP & Pure TUN)
│   │   └── linkParser.ts             # VLESS / VMess / Trojan / Shadowsocks / JSON parser
│   ├── types/
│   │   └── vpn.ts                    # TypeScript interfaces & mode definitions
│   ├── App.tsx                       # Central state & StrictMode-safe Tauri IPC listeners
│   └── index.css                     # Tailwind CSS & Cyberpunk neon glass styling
└── package.json                      # Scripts & frontend dependencies
```

---

## 💻 Installation, Development & Building

### Prerequisites
1. **Node.js**: v18+ ([nodejs.org](https://nodejs.org/))
2. **Rust**: Stable `x86_64-pc-windows-msvc` toolchain ([rust-lang.org](https://www.rust-lang.org/))
3. **Visual Studio C++ Build Tools**: Desktop development with C++ & Windows 10/11 SDK
4. **Core Binaries**: `sing-box.exe` (v1.14+) and `wintun.dll` in `bin/`

### Run in Development Mode
```powershell
# 1. Install dependencies
npm install

# 2. Start Vite + Tauri desktop window with hot-reload
npm run tauri dev
```

### Build Production `.exe` & Windows Installer
```powershell
# Compile optimized Rust release binary + NSIS setup installer
npm run tauri build
```

Generated release artifacts:
- **Standalone Portable `.exe`**: `src-tauri/target/release/Manja VPN.exe`
- **Windows Setup Installer (NSIS)**: `src-tauri/target/release/bundle/nsis/Manja VPN_1.0.0_x64-setup.exe`

---

## ❓ Troubleshooting & FAQ

- **Google Gemini shows *"Gemini isn't currently supported in your country"*?**
  Open **Connection Mode** and select **`AI & Work Unlock`**. Google & AI traffic will automatically route via Cloudflare WARP IPv6 (Singapore).
- **Online games or voice chat (UDP) need full-system VPN?**
  Select **`Full PC & Games`** and click **Connect**. Approve the Windows UAC prompt if asked — Manja VPN will bind the `ManjaTun` kernel adapter with full `xudp` UDP support and disable local proxy overhead.
- **Antigravity IDE or localhost servers cannot connect while VPN is on?**
  Handled automatically — `localhost`, `127.0.0.0/8`, and private LAN IPs bypass both the Windows proxy and `sing-box` tunnel directly.
- **Where does the app go when clicking `X` (Close)?**
  Manja VPN minimizes safely to the **Windows System Tray** (near the clock) so your active VPN tunnel stays protected. Right-click the tray icon and choose **Exit / Quit** to close completely.

---

## ⚖️ License & Disclaimer

Distributed under the **MIT License**.

*Disclaimer: Manja VPN is built for personal network security, privacy protection, and developer workflow reliability. Users are responsible for complying with applicable local laws and network policies.*
