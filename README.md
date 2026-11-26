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

Unlike traditional clunky VPN applications, Manja VPN features:
- **3-Button Smart Modes**: Plain-language presets so anyone can switch between maximum browsing speed, full-system gaming TUN, or AI unlock with one click.
- **Dedicated AI Unlocking (Gemini, ChatGPT, Antigravity IDE)**: Dual-Stack Cloudflare WARP WireGuard routing to Singapore edge nodes that completely resolves *"Gemini isn't currently supported in your country"* errors and ISP geoblocks.
- **Crash-Proof Windows 11 24H2 Engine**: Direct `api-ms-win-core-synch-l1-2-0.dll` linkage eliminating the widespread Windows 11 `vertdll.dll 0xc0000005` access violation bug.
- **System Tray Integration**: Full background minimization, tray icon context menus, and single-instance safety.

---

## 🚀 Key Features

### 1. 🎛️ 3-Button Smart Tunnel Modes
Say goodbye to confusing proxy terms, complex routing tables, and routing YAML files. Choose your mode with one tap:

| Mode | Icon | Under the Hood | Best For | Administrator Rights |
| :--- | :---: | :--- | :--- | :---: |
| **Everyday Browsing** | 🚀 | Windows WinINet System Proxy (`127.0.0.1:2080`) mixed SOCKS5/HTTP | YouTube 4K, downloads, social media, web browsing with absolute zero lag | **No** (Standard User) |
| **AI & Work Unlock** *(Recommended)* | 🧠 | VLESS Direct + Dual-Stack Cloudflare WARP WireGuard Chaining (Singapore IPv6) | **Google Gemini, Antigravity IDE, Claude, ChatGPT, GitHub Copilot** | **No** (Standard User) |
| **Full PC & Games** | 🎮 | Kernel-level TUN adapter (`wintun.dll`) with strict global IP routing | Online multiplayer games (Valorant, Steam, Discord), CLI tools, torrents, all PC apps | **Yes** (Auto-fallback to proxy if non-admin) |

> 💡 **Live Auto-Switching:** You can switch between presets while connected — the app automatically updates the active route without dropping your active session!

---

### 2. 🤖 Google Gemini & AI Unblock Architecture
Certain international VPS providers (e.g. Linode, DigitalOcean Singapore) have IPv6 prefixes (`2600:3c15::`) mistakenly tagged by Google's internal geolocation databases as *"IR"* (Iran) or restricted regions. This causes Google Gemini and AI services to display:
> *"Gemini isn’t currently supported in your country. Stay tuned!"*

Manja VPN solves this at the core routing layer:
1. **Cloudflare WARP Dual-Stack WireGuard Chaining**: Registers a dedicated Cloudflare WARP peer client (`client_id` reserved header + private key).
2. **Deterministic Domain Routing**: All AI endpoints (`gemini.google.com`, `generativelanguage.googleapis.com`, `googleapis.com`, `openai.com`, `claude.ai`) are detoured through the WARP endpoint.
3. **IPv6 Preference Strategy**: Resolves Google domains using Cloudflare Singapore IPv6 (`2606:4700:110::`), which returns `vXmutd: "SG"` in Google's `WIZ_global_data` token — granting 100% instant, unrestricted access.

```
[User Browser / Antigravity IDE]
               │
               ▼
   [Manja VPN sing-box Core]
               │
      Is domain Google/AI?
      ├── YES ──► [Cloudflare WARP WireGuard (Singapore IPv6)] ──► Google Gemini / AI APIs (SG Unlocked)
      └── NO  ──► [VLESS / Shadowsocks Outbound Server]        ──► Normal Internet (Ultra-Low Ping)
```

---

### 3. 🛡️ Windows 11 24H2 Stability & Crash Elimination
Users on Windows 11 Build 26100+ (24H2) frequently experience crashes in modern Tauri/Rust apps with:
`Faulting module name: vertdll.dll, Exception code: 0xc0000005 (Access Violation)`.

Manja VPN includes native architectural fixes:
- **Direct MSVC Raw-Dylib Linkage**: Enforces synchronization primitives (`WaitOnAddress`, `WakeByAddressSingle`, `WakeByAddressAll`) through `api-ms-win-core-synch-l1-2-0.dll` rather than loading `vertdll.dll` (VBS enclave isolation).
- **Solid Frameless DWM Window**: Employs non-transparent window composition (`"transparent": false`) and custom draggable TitleBar to prevent desktop window manager hit-testing memory violations.
- **UAC Manifest (`admin.manifest`)**: Requests highest available privileges with Microsoft Common-Controls v6.0.0.0 support.

---

### 4. 🗔 System Tray & Background Minimization
- **Minimize (`_`) & Close (`X`) Behavior**: Minimizes to the Windows System Notification Area (System Tray) without terminating the active VPN connection.
- **Tray Menu**: Right-click context menu with options to *Show Window*, *Quick Connect*, *Quick Disconnect*, and *Exit Manja VPN*.
- **Emergency Kill Switch**: Automatically disables the Windows WinINet system proxy and halts child processes on exit so your normal internet connection is never left broken.

---

### 5. 📊 Real-Time Telemetry & History
- **Live Traffic Meters**: Real-time Upload/Download speeds, Ping latency (ms), and active TCP/UDP connection counters via Clash API integration (`127.0.0.1:9090`).
- **Telemetry History**: Automatically logs past connection sessions with total data consumed, average speed, and session duration.
- **Export Analytics**: One-click JSON data export for usage audits.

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
│       ├── vpn.rs                # sing-box process management, WinINet proxy toggles
│       └── wintun.rs             # Wintun adapter validation & admin checks
├── src/                          # React 18 Frontend
│   ├── components/
│   │   ├── TitleBar.tsx          # Custom draggable titlebar with minimize/close
│   │   ├── Dashboard.tsx         # Connection circle, speedometers, latency badge
│   │   ├── SettingsDrawer.tsx    # 3-Button Smart Mode selection drawer
│   │   ├── ServerDrawer.tsx      # Server profiles list, add, ping test
│   │   ├── ConsoleDrawer.tsx     # Real-time sing-box log viewer
│   │   ├── DataHistoryDrawer.tsx # Session history & data usage analytics
│   │   └── ErrorBoundary.tsx     # Graceful UI exception catchers
│   ├── utils/
│   │   ├── configGenerator.ts    # Generates sing-box config.json with WARP detour
│   │   └── dataHistory.ts        # Persistent connection history store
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
👉 Open the **Tunnel Mode** drawer in Manja VPN and click **`AI & Work Unlock`**. The app will immediately detour Google and Gemini API domains through a dedicated Singapore Cloudflare WARP IPv6 tunnel.

### Q2: TUN Mode doesn't start or shows an error?
👉 TUN mode requires Administrator privileges to bind the kernel network adapter via `wintun.dll`. Right-click `Manja VPN.exe` and select **Run as administrator**. If you run as a standard user, Manja VPN will automatically fall back to **Everyday Browsing (System Proxy Mode)**.

### Q3: App closes to tray and cannot be found?
👉 Look at the bottom-right of your Windows Taskbar (near the clock). Click the `^` arrow to view hidden icons and find the **Manja VPN** tray icon. Click it to restore the window.

### Q4: Windows Defender shows a SmartScreen alert on first run?
👉 Because this is an unsigned community executable, Windows Defender SmartScreen may display an alert. Click **More Info** ➔ **Run Anyway**.

---

## ⚖️ License & Disclaimer

Distributed under the **MIT License**. See `LICENSE` for details.

*Disclaimer: Manja VPN is intended for privacy enhancement, network diagnostics, and legitimate censorship circumvention. Users are responsible for complying with all applicable local telecommunication laws and service provider terms.*
