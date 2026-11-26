# ⚡ Manja VPN Desktop Client

<p align="center">
  <img src="src-tauri/icons/128x128.png" alt="Manja VPN Logo" width="110" />
</p>

<p align="center">
  <b>Next-Generation, Cyberpunk-Themed Windows VPN Client powered by sing-box v1.14 & Tauri.</b><br/>
  <i>Engineered for Ultra-Low Latency, High-Speed Browsing, Rock-Solid Windows 11 Stability, and Seamless AI Tool Unlocking.</i>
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

**Manja VPN** is a modern, lightweight, high-performance desktop VPN client for Windows. Built with **Tauri (Rust)** and **React 18 + TypeScript**, it leverages the bleeding-edge **`sing-box` universal proxy core** and kernel-level **`wintun.dll`** virtual network adapter to deliver maximum throughput with minimal system footprint (< 30MB RAM idle).

### Key Highlights:
- **3-Button Smart Modes**: Plain-language presets so anyone can switch between maximum browsing speed, dedicated AI unlock, or full-system gaming TUN with one click.
- **Dedicated AI Unlocking (Gemini, ChatGPT, Claude, Antigravity IDE)**: Dual-Stack Cloudflare WARP WireGuard routing to Singapore edge nodes (`2606:4700:110::`) that completely resolves *"Gemini isn't currently supported in your country"* errors and ISP geoblocks.
- **Loopback & IPC Bypass**: Local traffic (`127.0.0.1`, `localhost`, local debug ports) automatically bypasses the proxy to guarantee Antigravity IDE and local servers function without looping.
- **Automatic UAC Elevation for TUN Mode**: Starting "Full PC & Games" mode automatically prompts for standard Windows UAC elevation if the app is launched non-admin, ensuring the Wintun adapter binds seamlessly.
- **Privacy-First & Clean UI**: Completely hides sensitive Server IPs, Hostnames, Ports, and UUIDs across the dashboard and server lists.
- **Minimal & Clean Console Logs**: Silenced verbose debug traces (`"level": "error"`) displaying only user-friendly status milestones.
- **Crash-Proof Windows 11 24H2 Engine**: Direct `api-ms-win-core-synch-l1-2-0.dll` linkage eliminating the widespread Windows 11 `vertdll.dll 0xc0000005` access violation bug.
- **System Tray Integration**: Full background minimization, tray icon context menus, and single-instance safety.

---

## 🚀 Three Smart Operation Modes

Say goodbye to confusing proxy terms, complex routing tables, and routing YAML files. Choose your mode with one tap:

| Mode | Icon | Routing Architecture | Best For | Admin Rights |
| :--- | :---: | :--- | :--- | :---: |
| **Everyday Browsing** | 🚀 | **Pure Direct VLESS / Proxy** (WinINet System Proxy `127.0.0.1:2080`, TCP Fast Open enabled, zero Cloudflare WARP detour overhead) | YouTube 4K, downloads, social media, web browsing with absolute lowest ping | **No** (Standard User) |
| **AI & Work Unlock** *(Recommended)* | 🧠 | **VLESS Direct + Dual-Stack Cloudflare WARP WireGuard** (Singapore IPv6 detour for Google AI, Gemini, Antigravity IDE, Claude, ChatGPT, with loopback bypass) | **Google Gemini, Antigravity IDE, Claude, ChatGPT, GitHub Copilot** | **No** (Standard User) |
| **Full PC & Games** | 🎮 | **Kernel-Level TUN Adapter (`wintun.dll`)** (Strict global IP routing, gaming-optimized MTU 1500 & full UDP packet support) | Online multiplayer games (Valorant, Steam, Discord), torrents, all PC apps | **Auto-Elevated** (Prompts UAC automatically) |

> 💡 **Live Auto-Switching:** You can switch between presets while connected — the app automatically updates the active route without dropping your active session!

---

## 🤖 Google Gemini & Antigravity IDE Unblock Architecture

Certain international VPS providers (e.g. Linode, DigitalOcean Singapore) have IPv6 prefixes (`2600:3c15::`) mistakenly tagged by Google's internal geolocation databases as *"IR"* (Iran) or restricted regions. This causes Google Gemini and AI services to display:
> *"Gemini isn’t currently supported in your country. Stay tuned!"*

Manja VPN solves this at the core routing layer:
1. **Cloudflare WARP Dual-Stack WireGuard Chaining**: Registers a dedicated Cloudflare WARP peer client (`client_id` reserved header + private key, `mtu: 1420`).
2. **Deterministic Domain Routing**: All AI endpoints (`gemini.google.com`, `generativelanguage.googleapis.com`, `googleapis.com`, `openai.com`, `claude.ai`) and Antigravity IDE services (`*.google.com`, `*.gstatic.com`, `*.googleusercontent.com`, `*.cloud.google.com`, `*.antigravity.*`) are detoured through the WARP endpoint.
3. **Loopback Bypass**: Local IPC ports (`127.0.0.1`, `localhost`, `.local`, `.internal`) route directly to `direct` outbound, preventing IDE local servers and debuggers from proxy looping.
4. **IPv6 Preference Strategy**: Resolves Google domains using Cloudflare Singapore IPv6 (`2606:4700:110::`), which returns `vXmutd: "SG"` in Google's `WIZ_global_data` token — granting 100% instant, unrestricted access.

```
[User Browser / Antigravity IDE]
               │
               ├── Localhost / 127.0.0.1 ──► [Direct Outbound] ──► Local IDE Services (No Loop)
               │
               ▼
   [Manja VPN sing-box Core]
               │
      Is domain Google/AI/Antigravity?
      ├── YES ──► [Cloudflare WARP WireGuard (Singapore IPv6)] ──► Google Gemini / Antigravity (SG Unlocked)
      └── NO  ──► [VLESS / Shadowsocks Outbound Server]        ──► Normal Internet (Ultra-Low Ping)
```

---

## 🛡️ Windows 11 24H2 Stability & Crash Elimination

Users on Windows 11 Build 26100+ (24H2) frequently experience crashes in modern Tauri/Rust apps with:
`Faulting module name: vertdll.dll, Exception code: 0xc0000005 (Access Violation)`.

Manja VPN includes native architectural fixes:
- **Direct MSVC Raw-Dylib Linkage**: Enforces synchronization primitives (`WaitOnAddress`, `WakeByAddressSingle`, `WakeByAddressAll`) through `api-ms-win-core-synch-l1-2-0.dll` rather than loading `vertdll.dll` (VBS enclave isolation).
- **Solid Frameless DWM Window**: Employs non-transparent window composition (`"transparent": false`) and custom draggable TitleBar to prevent desktop window manager hit-testing memory violations.
- **UAC Manifest (`admin.manifest`)**: Requests highest available privileges with Microsoft Common-Controls v6.0.0.0 support.

---

## 🗔 System Tray & Background Minimization

- **Minimize (`_`) & Close (`X`) Behavior**: Minimizes to the Windows System Notification Area (System Tray) without terminating the active VPN connection.
- **Tray Menu**: Right-click context menu with options to *Show Window*, *Quick Connect*, *Quick Disconnect*, and *Exit Manja VPN*.
- **Emergency Kill Switch**: Automatically disables the Windows WinINet system proxy and halts child processes on exit so your normal internet connection is never left broken.

---

## 📊 Privacy-First Dashboard & Telemetry

- **Zero Information Leakage**: Server IP addresses, Hostnames, Ports, and UUIDs are completely hidden from the Dashboard and Server cards to protect user privacy.
- **Clean Console**: Filters verbose internal packet debug lines, showing only essential milestones:
  - `[System] Ready to connect.`
  - `[System] Connecting...`
  - `[System] Connected Successfully.`
  - `[System] Disconnected.`
- **Live Traffic Meters**: Real-time Upload/Download speeds, Ping latency (ms), and active connection counters via Clash API integration (`127.0.0.1:9090`).
- **Telemetry History**: Automatically logs past connection sessions with total data consumed and session duration (with one-click JSON export).

---

## 🛠️ Supported Protocols

Manja VPN supports all modern, censorship-resistant proxy protocols:
- **VLESS**: Reality, TLS, Vision, WebSocket, gRPC
- **VMess**: WebSocket, TCP, TLS
- **Trojan**: TLS, gRPC
- **Shadowsocks**: AEAD ciphers (2022-blake3, chacha20-ietf-poly1305, aes-256-gcm)
- **Raw JSON**: Import custom sing-box configuration files directly

---

## 📂 Project Architecture

```
manja_vpn/
├── bin/                          # Core external binaries
│   ├── sing-box.exe              # sing-box v1.14.4 core engine
│   └── wintun.dll                # WireGuard Wintun kernel driver
├── src-tauri/                    # Rust Backend & Native Windows IPC
│   ├── build.rs                  # Build script embedding admin manifest
│   ├── Cargo.toml                # Rust dependencies & Tauri features
│   ├── admin.manifest            # UAC execution level & Windows 10/11 manifest
│   └── src/
│       ├── main.rs               # App entrypoint, tray handler, raw-dylib synch fix
│       └── vpn.rs                # sing-box process management, WinINet proxy toggles, UAC elevation
├── src/                          # React 18 Frontend
│   ├── components/
│   │   ├── TitleBar.tsx          # Custom draggable titlebar with minimize/close
│   │   ├── HeroConnectionHub.tsx # Central connection ring, uptime, privacy-first status badge
│   │   ├── LiveTelemetry.tsx     # Real-time downlink/uplink speed gauges & sparkline chart
│   │   ├── SettingsDrawer.tsx    # 3-Button Smart Mode selection drawer
│   │   ├── ServerDrawer.tsx      # Server profiles list, add, ping test (IPs hidden)
│   │   ├── LogDrawer.tsx         # Clean, sanitized console status viewer
│   │   ├── DataHistoryScreen.tsx # Session history & data usage analytics
│   │   ├── Sidebar.tsx           # Collapsible Cyberpunk left navigation panel
│   │   └── ErrorBoundary.tsx     # Graceful UI exception catchers
│   ├── utils/
│   │   ├── configGenerator.ts    # Generates sing-box config.json with WARP detour & loopback bypass
│   │   └── linkParser.ts         # VLESS/VMess/Trojan/SS link parser
│   ├── App.tsx                   # Main state coordinator & keyboard shortcuts
│   └── index.css                 # Tailwind CSS styles & Cyberpunk glowing theme
└── package.json                  # Frontend dependencies and build scripts
```

---

## 💻 Installation & Development

### Prerequisites
1. **Node.js**: v18.0.0 or higher ([Download Node.js](https://nodejs.org/))
2. **Rust**: Latest stable MSVC toolchain (`x86_64-pc-windows-msvc`) ([Download Rust](https://www.rust-lang.org/))
3. **C++ Build Tools**: Visual Studio 2022 C++ Build Tools with Windows 10/11 SDK.
4. **Binaries**: Ensure `sing-box.exe` and `wintun.dll` are in `bin/` directory.

### Quick Start (Dev Mode)
```powershell
# 1. Clone repository
git clone https://github.com/your-username/manja_vpn.git
cd manja_vpn

# 2. Install NPM dependencies
npm install

# 3. Launch in Tauri development mode
npx tauri dev
```

### Production Build
To compile the standalone optimized release binary:
```powershell
# 1. Build frontend bundle
npm run build

# 2. Compile Rust backend into release binary
npx tauri build --bundles none
```

The optimized standalone executable will be generated at:
`src-tauri/target/release/Manja VPN.exe`

---

## ❓ Troubleshooting & FAQ

### Q1: Google Gemini says "Gemini isn't currently supported in your country"?
👉 Open the **Connection Mode** drawer in Manja VPN and select **`AI & Work Unlock`**. The app will immediately detour Google and Gemini API domains through a dedicated Singapore Cloudflare WARP IPv6 tunnel.

### Q2: Antigravity IDE local server cannot connect?
👉 Handled automatically! Manja VPN includes high-priority loopback routing rules (`127.0.0.1`, `localhost`, local ports) that route directly to `direct` outbound, ensuring local IDE services and IPC communicate locally without proxy interception.

### Q3: TUN Mode doesn't start or asks for Administrator rights?
👉 TUN mode binds the kernel network adapter via `wintun.dll`. If Manja VPN is running as a standard user, it will automatically prompt standard Windows UAC elevation for `sing-box.exe` to run with the required network adapter permissions.

### Q4: App closes to tray and cannot be found?
👉 Look at the bottom-right of your Windows Taskbar (near the clock). Click the `^` arrow to view hidden icons and find the **Manja VPN** tray icon. Click it to restore the window.

---

## ⚖️ License & Disclaimer

Distributed under the **MIT License**. See `LICENSE` for details.

*Disclaimer: Manja VPN is intended for privacy enhancement, network diagnostics, and legitimate censorship circumvention. Users are responsible for complying with all applicable local telecommunication laws and service provider terms.*
