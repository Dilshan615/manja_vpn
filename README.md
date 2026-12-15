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
- **Universal 3X-UI VLESS Engine (All ISP Packages)**: Seamlessly supports any 3X-UI link with custom SNI/Host spoofing (Dialog Zoom, Mobitel Zoom, SLT, etc.), WebSocket (`ws` + `?ed=2048`), TCP HTTP Obfuscation (`headerType=http`), HTTPUpgrade, gRPC, Reality (`pbk`/`sid`/`spx`), TLS, and ALPN negotiation.
- **Zero-Config Dynamic Port & Hardware Binding**: Scans and assigns collision-free local ports (`10808` SOCKS5, `10809` HTTP, `9090` Clash API) and detects the primary local network interface on application startup, guaranteeing zero socket collisions across all PC configurations.
- **100% Standalone Binary & Resource Embedding (No External `bin/` Folder)**: Both the `sing-box.exe` universal proxy core and the `wintun.dll` kernel driver are configured as embedded resources (`bundle -> resources`) and compiled directly into the main executable using Rust's `include_bytes!`. No external `bin/` folder is required or created during installation.
- **Irreversible One-Way Code Lock & Direct In-Memory Execution (`manja://`)**: Users and administrators can lock any server profile (`LOCK LINK`) into a one-way encrypted `manja://` code. Once locked, **nobody** (neither sender, recipient, nor UI inspection tools) can unlock, decrypt, or inspect the underlying server IP, UUID, SNI, or Reality keys. The Rust engine consumes and executes locked payloads directly in memory without ever exposing plaintext credentials in the UI, logs, or disk files, while preserving existing server database records and usage history.
- **Zero-DNS-Loop Architecture (`lookup [domain]: deadline exceeded` Fix)**: Automatically pre-resolves VLESS/proxy server domains to IPv4 before starting the `sing-box` core while preserving custom SNI & Host headers, eliminating infinite DNS loops in kernel TUN mode.
- **Active Connection Configuration Lock & Modal Loading Overlay**: Prevents accidental config corruption or crash states by strictly locking mode switching, server switching, link imports, and settings modification while the VPN tunnel is `Connected` or `Connecting`. Displays a sleek semi-transparent modal loading spinner (`"Optimizing Tunnel..."`, `"Syncing Configuration..."`) during asynchronous tasks.
- **Strict 10-Second Abort Controller**: Automatically cancels and resets the VPN connection if socket binding or network routing stalls beyond 10 seconds, returning the client safely to a clean, error-free standby state.
- **Universal Gemini & AI Service Bypass (All Models & Versions)**: Supports all Gemini models and platforms (Gemini Web, Gemini API, Gemini 1.5 / 2.0 / 2.5 / 3.0 Flash, Pro, Live, Argon, AI Studio, Vertex AI, Antigravity IDE) with rule #0 localhost loopback bypass (`127.0.0.0/8`, `::1/128` -> `direct`) and UDP/443 (QUIC) rejection for instantaneous TCP/TLS/HTTP2 fallback.
- **Direct Routing Override for Ookla Speedtest**: Automatically detects traffic to Ookla Speedtest servers (`speedtest.net`, `ooklaserver.net`, `cdnst.net`, `speedtestcustom.com`, `fast.com`) and routes them directly through the physical network interface (`auto_detect_interface: true`) via high-priority bypass rules, preventing Speedtest blocks or proxy bottlenecks.
- **Ephemeral & Auto-Clear Configuration Mechanism**: Automatically shreds and wipes all temporary runtime configuration files (`.rt_tunnel.tmp`, WARP session cache) and session telemetry data on every VPN disconnect and when closing the main application window, guaranteeing a 100% clean state and fresh network initialization on every launch.
- **2-Card High-Speed Smart Operation Modes**: Instant one-click presets for **Normal Mode** *(Default – Direct High-Speed Connection like NetMod)* and **AI & Work Mode (WARP)** *(VPS-Chained Cloudflare WARP Unlock)* — no complex YAML or routing rules required.
- **Direct High-Speed Normal Mode**: Routes all PC traffic (browsers, downloads, games, Discord Voice/Screen Share, WhatsApp Desktop) directly through your VLESS/VPS outbound with Wintun kernel TUN (`auto_route: true`) + System Proxy, TCP Fast Open, and 8192 DNS caching with zero WARP detour overhead.
- **VPS-Chained AI & Work Mode (WARP — Gemini, ChatGPT, Claude, Antigravity IDE, Cursor)**: Chains Cloudflare WARP (`tag: "warp"`, `"detour": "proxy"`, `mtu: 1280`, `persistent_keepalive_interval: 25`) strictly through your VLESS/VPS outbound (`proxy`), featuring synchronized 1280 MTU (MSS 1240), DoH via VPS, and VPS-bootstrapped WARP registration (`warp_account_proxy.json`) that completely eliminates `oauth2.googleapis.com TLS handshake timeout` and geolocation errors (`loc=LK`).
- **Production Hardening & Zero Plaintext Configs on Disk**: Replaces static disk configs with ephemeral system-hidden files (`.rt_tunnel.tmp`) that are shredded with zero-bytes (`0x00`) immediately once loaded into RAM and on exit. Automated Windows Defender Firewall rules and `requireAdministrator` UAC manifest ensure zero permission failures.
- **Fresh Install Privacy & Clean Initial State**: Ships with zero hardcoded server profiles (`DEFAULT_PROFILES = []`) and empty session history (`0 B`), ensuring every new installation starts 100% clean.
- **Compact & Modern 820x580 Desktop UI + Dedicated `SETTINGS` Tab**: Sleek 820×580 frameless window with collapsible navigation sidebar, simple everyday English labels, and a dedicated NetMod-style **SETTINGS** tab (DNS provider selector, Startup & Auto-connect behavior, Local SOCKS5/HTTP ports `10808`/`10809`, Kill Switch, and Data Reset).
- **Row-by-Row Gateway Nodes & Line-by-Line Code Inspector**: Sleek full-width server profile rows featuring protocol/security/network/flow badges, live latency pills, and an expandable syntax-highlighted `sing-box` JSON Code Inspector with **Mask / Reveal** secret protection and one-click **Copy JSON**.
- **Crash-Proof Windows 11 24H2 Engine**: Direct `api-ms-win-core-synch-l1-2-0.dll` `raw-dylib` linkage eliminating the Windows 11 `vertdll.dll 0xc0000005` VBS enclave access violation crash.
- **System Tray & Firewall Kill Switch**: Full background tray minimization, quick connect/disconnect menu, automatic WinINet proxy cleanup, and optional Windows Firewall leak protection.

---

## 🚀 Two High-Speed Smart Operation Modes

Choose your mode with a single click — DNS, ports, WebRTC/UDP, and kernel routing configure themselves automatically:

| Mode | Badge | Routing Architecture | Best For |
| :--- | :---: | :--- | :--- |
| **Normal Mode** *(Default)* | `NORMAL MODE` | **Direct Wintun Kernel TUN (`ManjaTun`, `auto_route: true`, `mtu: 1500`) + Local Proxy (`127.0.0.1:10808` SOCKS5 / `:10809` HTTP)** (`TCP Fast Open`, `8192` DNS cache, full TCP & UDP/WebRTC, zero WARP overhead) | Browsing, YouTube, high-speed downloads (IDM, Torrents, Steam), online games, **Discord (Voice & Screen Share)**, **WhatsApp Desktop** |
| **AI & Work Mode (WARP)** | `AI & WORK MODE` | **Wintun Kernel TUN (`ManjaTun`) + Local Proxy (`127.0.0.1:10808` / `:10809`) + VPS-Chained Cloudflare WARP WireGuard (`tag: "warp"`, `"detour": "proxy"`, `mtu: 1280`, `persistent_keepalive_interval: 25`)** (WARP registration bootstrapped through VPS proxy so exit IP is always Singapore/US and never `loc=LK`, routing all `*.googleapis.com`, `*.google.com`, `*.gstatic.com`, `*.googleusercontent.com`, `*.cloud.google.com`, and `*.antigravity.*` domains + `Antigravity.exe` & `language_server` processes) | **Google Gemini 1.5 Flash (Argon), AI Studio, Antigravity IDE, ChatGPT, Claude, Cursor & all AI tools** |

> 💡 **Live Auto-Switching:** Switching modes while connected automatically rebuilds the `sing-box` configuration and hot-switches the active tunnel seamlessly.

---

## ⚡ Normal Mode Architecture (Default – Maximum Raw Speed)

In **Normal Mode**, Manja VPN operates like a ultra-fast direct client with zero WARP detour hops:
- **Dual Inbound Coverage**: Activates both `ManjaTun` (`stack: "system"`, `mtu: 1500`, `auto_route: true`, `endpoint_independent_nat: true`, `udp_timeout: "5m"`) and Local System Proxy (`127.0.0.1:2080`) so browsers, download managers (IDM/Torrents/Steam), online games, Discord Voice/Screen Share, and WhatsApp calls all route directly through your VPS.
- **High-Throughput Tuning**: Enforces `tcp_fast_open: true`, `packet_encoding: "xudp"`, an `8192`-entry DNS cache, and optional 8x `h2mux` multiplexing.

---

## 🤖 AI & Work Mode (WARP — Google Gemini & Antigravity IDE Unblock Architecture)

Why does **Google Gemini** work in a browser proxy while **Antigravity IDE** fails without Kernel TUN, shows `"User location is not supported for the API use"` (HTTP 400), or errors with `TLS handshake timeout` on `oauth2.googleapis.com`?
- Browsers obey the Windows System Proxy (`127.0.0.1:2080`), whereas **Antigravity IDE** spawns native background child processes (`language_server_windows_x64.exe`, `Antigravity.exe`) that make direct gRPC/HTTP2 calls on TCP port 443 and completely ignore Windows WinINet proxy settings.
- Additionally, if Cloudflare WARP connects or registers directly from a Sri Lanka ISP IP (`loc=LK`), Google's API blocks the request with HTTP 400 (`"User location is not supported for the API use"`).
- Furthermore, if the TUN adapter MTU (1500) mismatches the WireGuard tunnel MTU (1280), large TLS 1.3 `ClientHello` packets sent to `oauth2.googleapis.com` and `daily-cloudcode-pa.googleapis.com` fragment and drop, resulting in `net/http: TLS handshake timeout`.

Manja VPN solves this completely in **AI & Work Mode (WARP)**:
1. **Synchronized 1280 MTU & Zero Packet Fragmentation**: In WARP mode, `ManjaTun` automatically synchronizes its MTU to **`1280`** (matching the Cloudflare WireGuard MTU) and clamps TCP MSS to `1240`, ensuring TLS 1.3 handshake frames for Google OAuth2 and Code Assist are transmitted in single, unfragmented packets with zero timeouts.
2. **Single-Packet UDP `warp-dns`**: Utilizes lightweight UDP DNS resolution (`1.1.1.1:53` through `warp`) instead of nested HTTPS DoH, eliminating double-TLS negotiation latency inside the WireGuard tunnel.
3. **VPS-Chained Cloudflare WARP Endpoint (`tag: "warp"`, `"detour": "proxy"`)**:
   - Provisions and caches a Cloudflare WARP WireGuard keypair (`%LOCALAPPDATA%\ManjaVPN\warp_account_proxy.json`) **registered strictly through your VLESS/VPS outbound (`proxy`)**, ensuring Cloudflare assigns a WARP account in your VPS's supported country (e.g. Singapore `SG` or United States `US`, never `loc=LK`).
   - Enforces `"detour": "proxy"`, `mtu: 1280`, `address: ["172.16.0.2/32"]` (IPv4-only PoP NAT), and `"persistent_keepalive_interval": 25`.
4. **Triple-Layer Antigravity & AI Routing (`outbound: "warp"`)**:
   - **Domain, Suffix, Keyword & Regex Match**: Routes all `*.googleapis.com`, `*.google.com`, `*.gstatic.com`, `*.googleusercontent.com`, `*.cloud.google.com`, `*.antigravity.*`, `gemini.google.com`, `aistudio.google.com`, `generativelanguage.googleapis.com`, `cloudcode-pa.googleapis.com`, `daily-cloudcode-pa.sandbox.googleapis.com`, `cloudaicompanion.googleapis.com`, `codeassist-pa.googleapis.com`, `oauth2.googleapis.com`, `chatgpt.com`, `claude.ai`, and `cursor.com` traffic through `warp`.
   - **Process-Level Match**: Explicitly routes `Antigravity.exe` and `language_server_windows_x64.exe` traffic through `warp`.
   - **Google API IP CIDR Match**: Routes direct IP connections to Google's `142.250.0.0/15`, `172.217.0.0/16`, `172.253.0.0/16`, `74.125.0.0/16`, `2404:6800::/32`, `2607:f8b0::/32` blocks through `warp`.
5. **Localhost & LAN Loopback Bypass**: Traffic to `localhost`, `127.0.0.0/8`, `::1/128`, `.local`, `.internal`, and private RFC1918 LAN subnets routes directly via `direct` outbound so Antigravity IDE local IPC ports never loop.

```text
[Browser / Antigravity IDE + language_server_windows_x64.exe]
               │
               ├── Localhost / 127.0.0.1 / LAN IPC ──► [Direct Outbound] ──► Local IDE Language Server (Zero Loop)
               │
               ▼ (Captured via Wintun Kernel TUN [MTU 1280] + System Proxy)
   [Manja VPN sing-box v1.14.4 Core]
               │
      Is traffic Antigravity IDE / Google AI / Gemini / Claude / OpenAI? (AI & Work Mode)
      ├── YES ──► [VLESS/VPS ──► Cloudflare WARP WireGuard (Singapore IPv4 PoP)] ──► Antigravity IDE & Gemini Unlocked
      └── NO  ──► [Direct VLESS / VMess / Trojan / SS Server]                    ──► High-Speed Internet
```

---

## 🖥️ Gateway Nodes & Row-by-Row Code Inspector

The **Gateway Nodes & Profiles** vault (`ServerDrawer.tsx`) features a clean, privacy-safe row-by-row interface:
- **Full-Width Node Rows**: Displays sequential index (`#01`, `#02`), active glow indicator, protocol (`VLESS`, `VMESS`, `TROJAN`, `SHADOWSOCKS`), security (`REALITY`, `TLS`), transport (`TCP`, `WS`, `GRPC`), XTLS flow (`xtls-rprx-vision`), SNI/Port summary, and color-coded ping latency badges.
- **Expandable `{ } CODE` Inspector**: Click **`CODE`** on any node row to inspect the exact `sing-box` outbound JSON schema rendered **row-by-row with line numbers** and syntax highlighting:
  - **Mask / Reveal Toggle**: Keeps server IPs, UUIDs, passwords, and Reality keys masked (`••••••••`) by default, with one-click reveal when needed.
  - **Copy JSON**: Copies the formatted outbound JSON directly to the clipboard.
- **Multi-Format Vault Import**: Paste `nm://` (NetMod), `manja://` (Locked Code), `vless://`, `vmess://`, `trojan://`, or `ss://` share links directly from clipboard, or import raw `sing-box` JSON via the built-in **RAW JSON** editor (includes a one-click sample template).

---

## 🛡️ Production Hardening, Zero-Trace Ephemeral Configs & Windows Stability

- **Zero Plaintext Configs on Disk**: No static `config.json` remains on disk. Configurations are written to a hidden ephemeral temporary file (`.rt_tunnel.tmp`) and overwritten with zero-bytes (`0x00`) before deletion (`shred_and_remove_file`) as soon as `sing-box` loads the data into RAM, as well as on disconnect and application exit.
- **Automated Windows Defender Firewall Allow Rules**: Automatically provisions bidirectional firewall allow rules (`ensure_windows_firewall_permissions`) for both `Manja VPN.exe` and `sing-box.exe`, preventing silent blocking of network traffic or kernel driver binding.
- **Native Windows UAC Elevation (`requireAdministrator`)**: Manifest level is configured to `requireAdministrator`, ensuring the app seamlessly acquires necessary adapter configuration privileges upon startup.
- **Optimized Stripped Release Binary**: Rust release profile with Link-Time Optimization (`lto = true`), symbol stripping (`strip = true`), ~2.5 MB host binary overhead (bundling the embedded `sing-box` core & `wintun` driver into a single zero-dependency executable), and Vite frontend optimization with zero sourcemaps.
- **Windows 11 24H2 `vertdll.dll` Crash Fix**: Enforces `raw-dylib` linkage against `api-ms-win-core-synch-l1-2-0` (`WaitOnAddress`, `WakeByAddressSingle`, `WakeByAddressAll`) in `src-tauri/src/main.rs` and uses solid frameless window composition (`"transparent": false`).
- **Guaranteed Binary & Driver Discovery**:
  - `sing-box.exe` and `wintun.dll` are embedded directly inside the Rust binary (`include_bytes!("../embedded/sing-box.exe")` and `include_bytes!("../embedded/wintun.dll")`) and automatically staged into `%LOCALAPPDATA%\ManjaVPN\runtime` (`LOAD_LIBRARY_SEARCH_APPLICATION_DIR` compliant) whenever missing or updated.
  - `scripts/setup-binaries.ps1` (`npm run setup:binaries`) automatically downloads and extracts both core binaries into `src-tauri/embedded/` for clean Git clones.
- **Dedicated WebView2 User Data Folder**: Isolates WebView2 state in `%LOCALAPPDATA%\ManjaVPN\EBWebView` so elevated and standard launches never conflict on permissions.

---

## 🛠️ Supported Protocols & 3X-UI Variations

- **Universal 3X-UI Support**:
  - **VLESS**: XTLS-Reality (`xtls-rprx-vision`, `pbk`, `sid`, `spx`), TLS, uTLS (`chrome`, `firefox`, `safari`, `ios`, `randomized`), TCP, WebSocket (`ws` with early data `?ed=2048`), HTTPUpgrade, gRPC (`serviceName`), TCP HTTP Obfuscation (`headerType=http`), custom `sni` & `host` (ideal for Dialog/Mobitel Zoom packages)
  - **VMess**: Auto/AEAD security, TLS, uTLS, TCP, WebSocket, gRPC, XUDP packet encoding, custom ALPN
  - **Trojan**: TLS, uTLS, TCP, WebSocket, gRPC, custom SNI & Host
  - **Shadowsocks**: Modern AEAD & 2022 ciphers (`2022-blake3-aes-128-gcm`, `aes-256-gcm`, `chacha20-ietf-poly1305`)
  - **NetMod & Locked Codes**: Native support for `nm://` / `netmod://` payloads and one-way encrypted `manja://` locked links
  - **Custom Sing-Box JSON**: Direct outbound or full configuration JSON import

---

## 🔒 Active Connection Configuration Lock

To guarantee stability and prevent socket or routing conflicts:
- Whenever the VPN is in **`Connected`** or **`Connecting`** state, all modification controls are **locked** (`opacity-50 cursor-not-allowed` with a visible Lock badge):
  - Smart Mode switching (`Normal Mode` <-> `Cloudflare WARP Mode`) is locked.
  - Adding new server links (`PASTE LINK` / `RAW JSON`) is locked.
  - Selecting another gateway node or deleting existing profiles is locked.
  - Settings changes (Multiplexing, Kill Switch) are locked.
- Clicking on any locked control displays the prompt: **"Disconnect VPN to modify settings or servers"**.
- Controls automatically **unlock** immediately upon clicking **Disconnect / Stop**.

---

## 📂 Project Structure

> **Note on GitHub Repository Files:** Large compiled binaries (`sing-box.exe`, `wintun.dll`), frontend packages (`node_modules/`), and build outputs (`dist/`, `src-tauri/target/`) are intentionally excluded via `.gitignore` to keep the Git repository lightweight and clean. All excluded dependencies and core binaries are automatically downloaded via terminal commands (see [Installation & Terminal Setup](#-installation-terminal-setup--building) below).

```text
manja_vpn/
├── scripts/
│   └── setup-binaries.ps1            # Automated terminal downloader for sing-box.exe & wintun.dll
├── src-tauri/                        # Rust Backend & Native Windows Integration
│   ├── .cargo/
│   │   └── config.toml               # Cargo sparse registry & network retry settings
│   ├── embedded/                     # Core binaries folder (populated via `npm run setup:binaries`)
│   │   ├── .gitkeep                  # Tracked placeholder keeping directory structure in Git
│   │   ├── sing-box.exe              # [Auto-Downloaded] sing-box v1.14.4 universal proxy engine
│   │   └── wintun.dll                # [Auto-Downloaded] WireGuard Wintun v0.14.1 kernel driver (x64)
│   ├── icons/                        # Application & Windows installer icons
│   ├── build.rs                      # Tracks embedded binaries & embeds admin.manifest
│   ├── Cargo.toml                    # Rust dependencies & Tauri v1.8 features
│   ├── tauri.conf.json               # Window, tray, embedded resources & NSIS bundle config
│   ├── admin.manifest                # Windows 10/11 PerMonitorV2 DPI & UAC requireAdministrator manifest
│   └── src/
│       ├── main.rs                   # Entrypoint, crash hook, tray menu, Win11 raw-dylib fix
│       └── vpn.rs                    # Core lifecycle, embedded binaries, WinINet proxy, WARP & UAC
├── src/                              # React 18 + TypeScript + Tailwind CSS Frontend
│   ├── components/
│   │   ├── TitleBar.tsx              # Custom draggable frameless cyberpunk titlebar
│   │   ├── Sidebar.tsx               # Collapsible left navigation rail
│   │   ├── HeroConnectionHub.tsx     # Holographic power ring, uptime & status banner
│   │   ├── LiveTelemetry.tsx         # Real-time upload/download gauges & traffic graph
│   │   ├── ServerDrawer.tsx          # Row-by-row gateway nodes & line-by-line code inspector
│   │   ├── SettingsDrawer.tsx        # 2-Card Smart Mode selector (Normal Mode & AI/WARP Mode)
│   │   ├── SettingsScreen.tsx        # Dedicated Settings tab (DNS, Ports, Startup, Kill Switch, Reset)
│   │   ├── LogDrawer.tsx             # Sanitized real-time system & core log console
│   │   ├── DataHistoryScreen.tsx     # Session history & bandwidth analytics
│   │   └── ErrorBoundary.tsx         # Resilient UI error boundary
│   ├── hooks/
│   │   └── useVpnStorage.ts          # Persistent local storage for profiles, settings & history
│   ├── utils/
│   │   ├── configGenerator.ts        # sing-box v1.14.4 config builder (Normal & WARP modes)
│   │   └── linkParser.ts             # nm://, manja://, VLESS, VMess, Trojan, Shadowsocks & JSON parser
│   ├── types/
│   │   └── vpn.ts                    # TypeScript interfaces & mode definitions
│   ├── App.tsx                       # Central state & StrictMode-safe Tauri IPC listeners
│   ├── main.tsx                      # React DOM root mount
│   └── index.css                     # Tailwind CSS & Cyberpunk neon glass styling
├── public/                           # Static public assets
├── .gitignore                        # Excludes node_modules, target, dist & binary executables
├── package.json                      # Automated setup scripts & frontend dependencies
├── tailwind.config.js                # Tailwind theme configuration
├── tsconfig.json                     # TypeScript compiler configuration
└── vite.config.ts                    # Vite bundler configuration
```

---

## 💻 Installation, Terminal Setup & Building

Because GitHub repositories only store clean source code, heavy packages and pre-compiled native binaries are **not** uploaded to GitHub. After cloning this repository, run the terminal commands below to automatically download and install every required dependency and binary.

### 📦 What Gets Downloaded via Terminal (Excluded from GitHub)

| Excluded Path | Description | Terminal Command that Installs It |
| :--- | :--- | :--- |
| `node_modules/` | React 18, TypeScript, Vite, Tailwind CSS & `@tauri-apps/cli` packages | `npm install` |
| `src-tauri/embedded/sing-box.exe` | Official **sing-box v1.14.4** (`windows-amd64`) proxy core binary (~82 MB) | `npm run setup:binaries` |
| `src-tauri/embedded/wintun.dll` | Official **Wintun v0.14.1** (`amd64`) WireGuard virtual TUN driver | `npm run setup:binaries` |
| `src-tauri/target/` & Cargo crates | Rust crates (`tauri`, `tokio`, `serde`, etc.) & compiled native binaries | `npm run tauri dev` / `npm run tauri build` |
| `dist/` | Production-bundled frontend assets | `npm run build` / `npm run tauri build` |

---

### 1️⃣ Install System Prerequisites (First-Time PC Setup)

Make sure the following tools are installed on **Windows 10 / 11 (x64)**. You can install all of them directly from **PowerShell / Windows Terminal** using `winget`:

```powershell
# 1. Git
winget install --id Git.Git -e --source winget

# 2. Node.js LTS (v18 or newer)
winget install --id OpenJS.NodeJS.LTS -e --source winget

# 3. Rust Toolchain (rustup + Cargo, x86_64-pc-windows-msvc)
winget install --id Rustlang.Rustup -e --source winget

# 4. Visual Studio 2022 C++ Build Tools & Windows 10/11 SDK (required by Rust & Tauri on Windows)
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

> 💡 *After installing Node.js and Rust for the first time, close and reopen your terminal so `node`, `npm`, `rustc`, and `cargo` are available in your `PATH`.*

---

### 2️⃣ Clone Repository & Download Dependencies / Binaries

Open **PowerShell** (or Windows Terminal) and run:

```powershell
# 1. Clone the project from GitHub
git clone https://github.com/Dilshan615/manja_vpn.git
cd manja_vpn

# 2. Install all Node.js packages + automatically download sing-box.exe & wintun.dll
npm run setup
```

*(Alternatively, you can run each step individually)*:

```powershell
# Install Node.js / frontend dependencies (node_modules/)
npm install

# Download & extract sing-box v1.14.4 + Wintun v0.14.1 into src-tauri/embedded/
npm run setup:binaries
```

<details>
<summary><b>🔧 Optional: Re-download binaries or run PowerShell downloader directly</b></summary>

```powershell
# Run the PowerShell downloader script directly
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-binaries.ps1

# Force a fresh re-download of sing-box.exe and wintun.dll
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-binaries.ps1 -Force
```

If you ever wish to download `sing-box.exe` and `wintun.dll` manually via PowerShell without the script:

```powershell
New-Item -ItemType Directory -Force -Path "src-tauri\embedded" | Out-Null

# Download & extract sing-box v1.14.4 (windows-amd64)
Invoke-WebRequest -Uri "https://github.com/SagerNet/sing-box/releases/download/v1.14.4/sing-box-1.14.4-windows-amd64.zip" -OutFile "sing-box.zip"
Expand-Archive -Path "sing-box.zip" -DestinationPath "sing-box_tmp" -Force
Copy-Item "sing-box_tmp\sing-box-1.14.4-windows-amd64\sing-box.exe" "src-tauri\embedded\sing-box.exe" -Force
Remove-Item "sing-box.zip", "sing-box_tmp" -Recurse -Force

# Download & extract Wintun v0.14.1 (amd64)
Invoke-WebRequest -Uri "https://www.wintun.net/builds/wintun-0.14.1.zip" -OutFile "wintun.zip"
Expand-Archive -Path "wintun.zip" -DestinationPath "wintun_tmp" -Force
Copy-Item "wintun_tmp\wintun\bin\amd64\wintun.dll" "src-tauri\embedded\wintun.dll" -Force
Remove-Item "wintun.zip", "wintun_tmp" -Recurse -Force
```
</details>

---

### 3️⃣ Run in Development Mode

```powershell
# Starts Vite dev server + compiles & launches the Tauri desktop app with hot-reload
# (Automatically verifies src-tauri/embedded/ binaries via `predev` before starting)
npm run tauri dev
```

---

### 4️⃣ Build Production `.exe` & Windows Setup Installer

```powershell
# Compiles optimized frontend + stripped Rust release binary + NSIS Windows installer
# (Automatically verifies src-tauri/embedded/ binaries via `prebuild` before building)
npm run tauri build
```

Generated release artifacts:
- **Standalone Portable `.exe`**: `src-tauri/target/release/Manja VPN.exe` *(Self-contained executable with embedded `sing-box` core & `wintun.dll` driver)*
- **Windows Setup Installer (NSIS)**: `src-tauri/target/release/bundle/nsis/Manja VPN_1.0.0_x64-setup.exe` *(Complete Windows installer package)*

---

## ❓ Troubleshooting & FAQ

- **Antigravity IDE or Gemini shows *"failed to get load code assist response: Post https://daily-cloudcode-pa.googleapis.com/...: Post https://oauth2.googleapis.com/token: net/http: TLS handshake timeout"*?**
  This happens in other clients when TUN MTU (1500) fragments large TLS 1.3 `ClientHello` frames inside WireGuard. In Manja VPN, select **`AI & Work Mode (WARP)`**. The client automatically clamps MTU to `1280` (MSS `1240`), uses single-packet UDP DNS (`1.1.1.1:53`), and routes Google token & Code Assist streams without packet loss or handshake stalls.
- **Google Gemini or Antigravity IDE shows *"isn't currently supported in your country"* or HTTP 400?**
  Open **Smart Mode** and select **`AI & Work Mode (WARP)`**. Manja VPN routes AI domains through a Cloudflare WARP tunnel chained strictly through your VPS proxy (`warp_account_proxy.json`), ensuring your egress IP is geolocated to a supported country (e.g., Singapore `SG` or US) rather than `loc=LK`.
- **Online games, Discord Screen Share, WhatsApp calls, or high-speed downloads?**
  Select **`Normal Mode`** (the default mode) and click **Connect**. Manja VPN binds the `ManjaTun` kernel adapter (`MTU 1500`, `TCP Fast Open`) directly to your VPS with zero WARP overhead.
- **Antigravity IDE or localhost servers cannot connect while VPN is on?**
  Handled automatically — `localhost`, `127.0.0.0/8`, and private LAN IPs bypass both the Windows proxy and `sing-box` tunnel directly.
- **Where does the app go when clicking `X` (Close)?**
  Manja VPN minimizes safely to the **Windows System Tray** (near the clock) so your active VPN tunnel stays protected. Right-click the tray icon and choose **Exit / Quit** to close completely.

---

## ⚖️ License & Disclaimer

Distributed under the **MIT License**.

*Disclaimer: Manja VPN is built for personal network security, privacy protection, and developer workflow reliability. Users are responsible for complying with applicable local laws and network policies.*
