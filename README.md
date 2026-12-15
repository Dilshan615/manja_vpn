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

## 🌟 What is Manja VPN? (Overview)

**Manja VPN** is a fast, lightweight, and modern VPN desktop app built specifically for **Windows 10 & 11**. Unlike basic browser proxies that only route web browser traffic, Manja VPN routes **your entire PC's internet traffic** (games, downloads, desktop apps, and AI developer tools) through a secure, encrypted virtual network adapter.

Under the hood, it combines a **Rust + Tauri v1.8** backend and a **React 18 + TypeScript** interface with the **`sing-box v1.14.4` universal proxy core** and an embedded **`wintun.dll` kernel-level virtual network driver**. Despite its power, it uses **less than 30MB of RAM** when idle and ships as a **100% standalone `.exe`** with zero external binary folders required.

---

## ✨ Key Highlights & Features

### 🚀 Speed, Gaming & ISP Package Compatibility
- **Universal 3X-UI VLESS Engine (All ISP Packages):** Works seamlessly with any 3X-UI link supporting custom SNI/Host spoofing (ideal for Dialog Zoom, Mobitel Zoom, SLT, etc.), WebSocket (`ws` + `?ed=2048`), TCP HTTP Obfuscation (`headerType=http`), HTTPUpgrade, gRPC, Reality (`pbk`/`sid`/`spx`), TLS, and ALPN negotiation.
- **Direct Routing Override for Speedtests:** Automatically detects traffic to Ookla Speedtest servers (`speedtest.net`, `ooklaserver.net`, `cdnst.net`, `speedtestcustom.com`, `fast.com`) and routes them directly through your physical network adapter (`auto_detect_interface: true`), preventing speedtest blocks or artificial proxy bottlenecks.
- **Zero-DNS-Loop Architecture (`lookup [domain]: deadline exceeded` Fix):** Automatically pre-resolves proxy/VLESS server domain names to IPv4 addresses before starting the `sing-box` engine while preserving custom SNI & Host headers, eliminating infinite DNS resolution loops in kernel TUN mode.
- **Zero-Config Dynamic Port & Hardware Binding:** Automatically scans for collision-free local ports (`10808` SOCKS5, `10809` HTTP, `9090` Clash API) and detects your primary network adapter on startup so it never conflicts with other apps on your PC.

### 🤖 Universal AI & Developer Tool Unblocking
- **2-Card High-Speed Smart Operation Modes:** Switch between **Normal Mode** *(Default – Direct High-Speed Connection like NetMod)* and **AI & Work Mode (WARP)** *(VPS-Chained Cloudflare WARP Unlock)* with one click—no manual YAML or routing rule editing needed.
- **Universal Gemini & AI Service Bypass (All Models & Versions):** Unlocks all Gemini platforms and models (Gemini Web, Gemini API, Gemini 1.5 / 2.0 / 2.5 / 3.0 Flash, Pro, Live, Argon, AI Studio, Vertex AI, Antigravity IDE, ChatGPT, Claude, and Cursor) using rule #0 localhost loopback bypass (`127.0.0.0/8`, `::1/128` -> `direct`) and UDP/443 (QUIC) rejection for instant TCP/TLS/HTTP2 fallback.
- **VPS-Chained Cloudflare WARP:** Chains Cloudflare WARP (`tag: "warp"`, `"detour": "proxy"`, `mtu: 1280`, `persistent_keepalive_interval: 25`) strictly through your VLESS/VPS outbound (`proxy`), using synchronized 1280 MTU (MSS 1240), UDP DNS via WARP, and VPS-bootstrapped registration (`warp_account_proxy.json`) to eliminate `oauth2.googleapis.com TLS handshake timeout` and region-block errors (`loc=LK`).

### 🔒 Military-Grade Privacy, Security & Zero-Trace Architecture
- **Irreversible One-Way Code Lock (`manja://`) & In-Memory Execution:** Server admins or users can lock any server profile (`LOCK LINK`) into a one-way encrypted `manja://` share code. Once locked, **nobody** (not the sender, recipient, or UI inspection tools) can unlock, decrypt, or view the underlying server IP, UUID, SNI, or Reality keys. The Rust core executes locked payloads directly in RAM without ever exposing plaintext credentials in logs, UI, or disk files, while preserving database records and usage history.
- **Zero Plaintext Configs on Disk (Ephemeral Auto-Shredding):** No static `config.json` is ever left on your hard drive. Runtime configs are written to a hidden temporary file (`.rt_tunnel.tmp`) and immediately overwritten with zero-bytes (`0x00`) via `shred_and_remove_file` as soon as `sing-box` loads them into RAM, as well as on every disconnect and app exit.
- **Fresh Install Privacy & Clean Initial State:** Ships with zero hardcoded servers (`DEFAULT_PROFILES = []`) and empty session history (`0 B`), guaranteeing a 100% clean start on every new installation.
- **System Tray & Firewall Kill Switch:** Minimizes safely to the Windows System Tray with quick connect/disconnect controls, automatic WinINet system proxy cleanup on exit, and optional Windows Firewall leak protection.

### 🛡️ Rock-Solid Stability & Standalone Design
- **100% Standalone Single Binary (No External `bin/` Folder):** Both `sing-box.exe` and `wintun.dll` are compiled directly into the executable as embedded resources (`include_bytes!`). No external `bin/` folder is needed or left exposed.
- **Active Connection Configuration Lock & Modal Overlay:** Automatically locks mode switching, server selection, link imports, and settings edits while connected or connecting to prevent config corruption or crashes, showing a sleek loading spinner (`"Optimizing Tunnel..."`, `"Syncing Configuration..."`) during transitions.
- **Strict 10-Second Abort Controller:** If socket binding or routing stalls for more than 10 seconds during connection, the app automatically cancels and resets cleanly to standby state without freezing.
- **Crash-Proof Windows 11 24H2 Engine:** Uses direct `api-ms-win-core-synch-l1-2-0.dll` `raw-dylib` linkage to prevent the Windows 11 `vertdll.dll 0xc0000005` VBS enclave access violation crash.
- **Modern 820×580 Desktop UI + Dedicated `SETTINGS` Tab:** Features a sleek frameless window, collapsible navigation sidebar, simple English labels, a dedicated NetMod-style **SETTINGS** tab (DNS provider selector, Startup & Auto-connect, Local SOCKS5/HTTP ports `10808`/`10809`, Kill Switch, and Data Reset), and a row-by-row Gateway Node list with a syntax-highlighted JSON Code Inspector.

---

## 🚀 Two High-Speed Smart Operation Modes

Choose the mode that fits what you are doing right now — DNS, ports, WebRTC/UDP, and kernel routing configure themselves automatically:

| Mode | Badge | How It Routes Traffic | Best For |
| :--- | :---: | :--- | :--- |
| **Normal Mode** *(Default)* | `NORMAL MODE` | **Direct Wintun Kernel TUN (`ManjaTun`, `auto_route: true`, `mtu: 1500`) + Local Proxy (`127.0.0.1:10808` SOCKS5 / `:10809` HTTP)** (`TCP Fast Open`, `8192` DNS cache, full TCP & UDP/WebRTC, zero WARP overhead) | Everyday browsing, YouTube, fast downloads (IDM, Torrents, Steam), online gaming, **Discord (Voice & Screen Share)**, **WhatsApp Desktop** |
| **AI & Work Mode (WARP)** | `AI & WORK MODE` | **Wintun Kernel TUN (`ManjaTun`) + Local Proxy (`127.0.0.1:10808` / `:10809`) + VPS-Chained Cloudflare WARP WireGuard (`tag: "warp"`, `"detour": "proxy"`, `mtu: 1280`, `persistent_keepalive_interval: 25`)** (WARP is registered through your VPS so your exit IP is always Singapore/US and never `loc=LK`, routing all Google AI, Gemini, Antigravity IDE, ChatGPT, Claude & Cursor traffic through WARP while keeping normal traffic fast) | **Google Gemini 1.5 Flash (Argon), AI Studio, Antigravity IDE, ChatGPT, Claude, Cursor & all AI tools** |

> 💡 **Live Auto-Switching:** Switching modes while already connected automatically rebuilds the `sing-box` config and hot-switches the active tunnel without manual restarts.

---

## ⚡ How Normal Mode Works (Maximum Raw Speed)

In **Normal Mode**, Manja VPN acts like an ultra-fast direct client with zero extra hops:
- **Dual Inbound Coverage:** Activates both the `ManjaTun` virtual network adapter (`stack: "system"`, `mtu: 1500`, `auto_route: true`, `endpoint_independent_nat: true`, `udp_timeout: "5m"`) and Local System Proxy (`127.0.0.1:2080`) so web browsers, download managers (IDM/Torrents/Steam), online games, Discord Voice/Screen Share, and WhatsApp calls all route directly through your VPS.
- **High-Throughput Tuning:** Enables `tcp_fast_open: true`, `packet_encoding: "xudp"`, an `8192`-entry DNS cache, and optional 8x `h2mux` multiplexing.

---

## 🤖 How AI & Work Mode (WARP) Unblocks Gemini & Antigravity IDE

### Why do AI tools often fail on standard VPNs?
1. **Desktop Apps Ignore Browser Proxies:** Web browsers obey the Windows System Proxy (`127.0.0.1:2080`), but desktop developer tools like **Antigravity IDE** run background processes (`language_server_windows_x64.exe`, `Antigravity.exe`) that send direct gRPC/HTTP2 traffic on TCP port 443 and completely ignore Windows WinINet proxy settings.
2. **Region Restrictions (`loc=LK`):** If Cloudflare WARP registers or connects directly from a Sri Lanka ISP IP (`loc=LK`), Google's API blocks access with HTTP 400 (`"User location is not supported for the API use"`).
3. **Packet Fragmentation (`TLS handshake timeout`):** When a standard TUN adapter (`MTU 1500`) sends large TLS 1.3 `ClientHello` packets into a WireGuard tunnel (`MTU 1280`), packets fragment and drop, causing `net/http: TLS handshake timeout` on `oauth2.googleapis.com` and `daily-cloudcode-pa.googleapis.com`.

### How Manja VPN Solves All Three Automatically:
1. **Synchronized 1280 MTU & Zero Fragmentation:** Automatically lowers `ManjaTun` MTU to **`1280`** (matching Cloudflare WireGuard) and clamps TCP MSS to `1240`, ensuring TLS 1.3 handshake packets transmit cleanly in single unfragmented frames.
2. **Single-Packet UDP `warp-dns`:** Uses lightweight UDP DNS (`1.1.1.1:53` routed through `warp`) instead of nested HTTPS DoH, avoiding double-TLS handshake delays inside the tunnel.
3. **VPS-Chained Cloudflare WARP (`tag: "warp"`, `"detour": "proxy"`):**
   - Registers and caches a Cloudflare WARP WireGuard keypair (`%LOCALAPPDATA%\ManjaVPN\warp_account_proxy.json`) **strictly through your VLESS/VPS outbound (`proxy`)**, guaranteeing a supported exit location (e.g., Singapore `SG` or United States `US`, never `loc=LK`).
   - Enforces `"detour": "proxy"`, `mtu: 1280`, `address: ["172.16.0.2/32"]` (IPv4-only PoP NAT), and `"persistent_keepalive_interval": 25`.
4. **Triple-Layer AI & IDE Routing (`outbound: "warp"`):**
   - **Domain, Suffix, Keyword & Regex Match:** Routes `*.googleapis.com`, `*.google.com`, `*.gstatic.com`, `*.googleusercontent.com`, `*.cloud.google.com`, `*.antigravity.*`, `gemini.google.com`, `aistudio.google.com`, `generativelanguage.googleapis.com`, `cloudcode-pa.googleapis.com`, `daily-cloudcode-pa.sandbox.googleapis.com`, `cloudaicompanion.googleapis.com`, `codeassist-pa.googleapis.com`, `oauth2.googleapis.com`, `chatgpt.com`, `claude.ai`, and `cursor.com` through `warp`.
   - **Process-Level Match:** Explicitly captures `Antigravity.exe` and `language_server_windows_x64.exe` traffic and sends it through `warp`.
   - **Google API IP CIDR Match:** Routes direct IP traffic to Google's `142.250.0.0/15`, `172.217.0.0/16`, `172.253.0.0/16`, `74.125.0.0/16`, `2404:6800::/32`, and `2607:f8b0::/32` blocks through `warp`.
5. **Localhost & LAN Loopback Bypass:** Traffic to `localhost`, `127.0.0.0/8`, `::1/128`, `.local`, `.internal`, and private RFC1918 LAN IPs goes straight to `direct` outbound so local IDE language servers never loop.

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

The **Gateway Nodes & Profiles** drawer (`ServerDrawer.tsx`) gives you full visibility and privacy control:
- **Full-Width Node Rows:** Displays sequential index (`#01`, `#02`), active glow indicator, protocol (`VLESS`, `VMESS`, `TROJAN`, `SHADOWSOCKS`), security (`REALITY`, `TLS`), transport (`TCP`, `WS`, `GRPC`), XTLS flow (`xtls-rprx-vision`), SNI/Port summary, and color-coded ping latency pills.
- **Expandable `{ } CODE` Inspector:** Click **`CODE`** on any server row to view its exact `sing-box` outbound JSON schema **line-by-line with line numbers** and syntax highlighting:
  - **Mask / Reveal Toggle:** Hides sensitive server IPs, UUIDs, passwords, and Reality keys (`••••••••`) by default, with one-click reveal when needed.
  - **Copy JSON:** Copies the formatted outbound JSON directly to your clipboard.
- **Multi-Format Vault Import:** Paste `nm://` (NetMod), `manja://` (Locked Code), `vless://`, `vmess://`, `trojan://`, or `ss://` share links directly from your clipboard, or import raw `sing-box` JSON via the built-in **RAW JSON** editor (includes a one-click sample template).

---

## 🛠️ Supported Protocols & 3X-UI Variations

- **VLESS:** XTLS-Reality (`xtls-rprx-vision`, `pbk`, `sid`, `spx`), TLS, uTLS (`chrome`, `firefox`, `safari`, `ios`, `randomized`), TCP, WebSocket (`ws` with early data `?ed=2048`), HTTPUpgrade, gRPC (`serviceName`), TCP HTTP Obfuscation (`headerType=http`), custom `sni` & `host` (Dialog/Mobitel Zoom packages)
- **VMess:** Auto/AEAD security, TLS, uTLS, TCP, WebSocket, gRPC, XUDP packet encoding, custom ALPN
- **Trojan:** TLS, uTLS, TCP, WebSocket, gRPC, custom SNI & Host
- **Shadowsocks:** Modern AEAD & 2022 ciphers (`2022-blake3-aes-128-gcm`, `aes-256-gcm`, `chacha20-ietf-poly1305`)
- **NetMod & Locked Codes:** Native support for `nm://` / `netmod://` links and one-way encrypted `manja://` locked links
- **Custom Sing-Box JSON:** Direct outbound or full configuration JSON import

---

## 🔒 Active Connection Configuration Lock

To prevent socket collisions or broken routes while the VPN is running:
- Whenever the VPN status is **`Connected`** or **`Connecting`**, modification controls are safely **locked** (`opacity-50 cursor-not-allowed` with a Lock icon):
  - Switching Smart Modes (`Normal Mode` <-> `Cloudflare WARP Mode`) is locked.
  - Importing new links (`PASTE LINK` / `RAW JSON`) is locked.
  - Switching to a different server node or deleting nodes is locked.
  - Changing settings (Multiplexing, Kill Switch) is locked.
- Clicking any locked control shows: **"Disconnect VPN to modify settings or servers"**.
- All controls **unlock** immediately once you click **Disconnect / Stop**.

---

## 🛡️ Windows Production Hardening & System Integration

- **Automated Windows Defender Firewall Rules:** Automatically creates bidirectional allow rules (`ensure_windows_firewall_permissions`) for both `Manja VPN.exe` and `sing-box.exe` so Windows Firewall never silently blocks TUN traffic.
- **Native Windows UAC Elevation (`requireAdministrator`):** Configured with `requireAdministrator` manifest privileges so the virtual network adapter initializes cleanly on launch without permission errors.
- **Optimized Release Binary:** Compiled with Rust Link-Time Optimization (`lto = true`), symbol stripping (`strip = true`), ~2.5 MB host binary overhead (bundling the embedded `sing-box` core & `wintun` driver into a single executable), and Vite production bundling without sourcemaps.
- **Automatic Embedded Resource Staging:** `sing-box.exe` and `wintun.dll` are embedded inside the binary (`include_bytes!("../embedded/sing-box.exe")` and `include_bytes!("../embedded/wintun.dll")`) and automatically extracted to `%LOCALAPPDATA%\ManjaVPN\runtime` (`LOAD_LIBRARY_SEARCH_APPLICATION_DIR` compliant) whenever missing or updated.
- **Isolated WebView2 Data Directory:** Stores WebView2 state in `%LOCALAPPDATA%\ManjaVPN\EBWebView` so elevated administrator runs never conflict with standard user permissions.

---

## 📂 Project Structure

> **Note for Anyone Downloading / Cloning This Repo:** Large compiled binaries (`sing-box.exe`, `wintun.dll`), Node packages (`node_modules/`), and build folders (`dist/`, `src-tauri/target/`) are intentionally excluded from Git via `.gitignore` to keep the repository fast and lightweight. One terminal command (`npm run setup`) automatically downloads and sets up everything you need (see [Installation & Building](#-how-to-install-run--build-step-by-step) below).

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

## 💻 How to Install, Run & Build (Step-by-Step)

Because GitHub repositories only host clean source code, heavy packages and pre-compiled `.exe`/`.dll` binaries are **not** stored directly in the repo. Follow these 4 simple steps in **PowerShell / Windows Terminal** to set up and build the app from scratch.

### 📦 What Gets Downloaded Automatically via Terminal

| Excluded Path | What It Is | Terminal Command That Downloads It |
| :--- | :--- | :--- |
| `node_modules/` | React 18, TypeScript, Vite, Tailwind CSS & `@tauri-apps/cli` packages | `npm install` |
| `src-tauri/embedded/sing-box.exe` | Official **sing-box v1.14.4** (`windows-amd64`) proxy core (~82 MB) | `npm run setup:binaries` |
| `src-tauri/embedded/wintun.dll` | Official **Wintun v0.14.1** (`amd64`) WireGuard virtual TUN driver | `npm run setup:binaries` |
| `src-tauri/target/` & Cargo crates | Rust crates (`tauri`, `tokio`, `serde`, etc.) & compiled native binaries | `npm run tauri dev` / `npm run tauri build` |
| `dist/` | Production-bundled frontend assets | `npm run build` / `npm run tauri build` |

---

### Step 1️⃣: Install System Prerequisites (One-Time PC Setup)

Make sure these 4 tools are installed on **Windows 10 / 11 (x64)**. You can install all of them quickly using `winget` in **PowerShell**:

```powershell
# 1. Git (to clone the repository)
winget install --id Git.Git -e --source winget

# 2. Node.js LTS (v18 or newer)
winget install --id OpenJS.NodeJS.LTS -e --source winget

# 3. Rust Toolchain (rustup + Cargo, x86_64-pc-windows-msvc)
winget install --id Rustlang.Rustup -e --source winget

# 4. Visual Studio 2022 C++ Build Tools & Windows 10/11 SDK (required by Rust & Tauri on Windows)
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

> 💡 **Important:** After installing Node.js and Rust for the first time, **close and reopen your terminal** so `node`, `npm`, `rustc`, and `cargo` are recognized.

---

### Step 2️⃣: Clone Repository & Auto-Download Dependencies + Binaries

Open **PowerShell** (or Windows Terminal) and run:

```powershell
# 1. Clone the project from GitHub
git clone https://github.com/Dilshan615/manja_vpn.git
cd manja_vpn

# 2. Install all Node.js packages + automatically download sing-box.exe & wintun.dll
npm run setup
```

*(Or run each command individually if you prefer)*:

```powershell
# Install frontend packages (node_modules/)
npm install

# Download & extract sing-box v1.14.4 + Wintun v0.14.1 into src-tauri/embedded/
npm run setup:binaries
```

<details>
<summary><b>🔧 Optional: Re-download binaries or run PowerShell downloader manually</b></summary>

```powershell
# Run the PowerShell downloader script directly
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-binaries.ps1

# Force a fresh re-download of sing-box.exe and wintun.dll
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-binaries.ps1 -Force
```

If you want to download `sing-box.exe` and `wintun.dll` manually via PowerShell without using the script:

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

### Step 3️⃣: Run in Development Mode (Test & Preview)

```powershell
# Starts Vite dev server + compiles & launches the Tauri desktop app with hot-reload
# (Automatically verifies src-tauri/embedded/ binaries via `predev` before starting)
npm run tauri dev
```

---

### Step 4️⃣: Build Production `.exe` & Windows Installer

```powershell
# Compiles optimized frontend + stripped Rust release binary + NSIS Windows installer
# (Automatically verifies src-tauri/embedded/ binaries via `prebuild` before building)
npm run tauri build
```

Once complete, you will find your ready-to-use files here:
- **Standalone Portable `.exe`:** `src-tauri/target/release/Manja VPN.exe` *(Self-contained executable with embedded `sing-box` core & `wintun.dll` driver)*
- **Windows Setup Installer (NSIS):** `src-tauri/target/release/bundle/nsis/Manja VPN_1.0.0_x64-setup.exe` *(Full Windows installer package)*

---

## ❓ Troubleshooting & FAQ

- **Antigravity IDE or Gemini shows *"failed to get load code assist response: Post https://daily-cloudcode-pa.googleapis.com/...: Post https://oauth2.googleapis.com/token: net/http: TLS handshake timeout"*?**
  This happens in standard VPN clients when TUN MTU (1500) fragments large TLS 1.3 `ClientHello` packets inside WireGuard. In Manja VPN, switch to **`AI & Work Mode (WARP)`**. It automatically sets MTU to `1280` (MSS `1240`), uses single-packet UDP DNS (`1.1.1.1:53`), and routes Google token & Code Assist streams with zero packet loss.
- **Google Gemini or Antigravity IDE says *"isn't currently supported in your country"* (HTTP 400)?**
  Open **Smart Mode** and select **`AI & Work Mode (WARP)`**. Manja VPN routes AI domains through a Cloudflare WARP tunnel chained strictly through your VPS (`warp_account_proxy.json`), so your exit IP is geolocated to a supported region (e.g., Singapore `SG` or US) instead of `loc=LK`.
- **What mode should I use for online games, Discord Screen Share, WhatsApp calls, or fast downloads?**
  Keep **`Normal Mode`** selected (the default mode) and click **Connect**. It binds the `ManjaTun` kernel adapter (`MTU 1500`, `TCP Fast Open`) directly to your VPS with zero WARP overhead.
- **Localhost servers or Antigravity IDE local IPC cannot connect while VPN is on?**
  Handled automatically — `localhost`, `127.0.0.0/8`, and private LAN IPs bypass both the Windows proxy and `sing-box` tunnel directly.
- **Where does the app go when I click the `X` (Close) button?**
  Manja VPN minimizes to the **Windows System Tray** (bottom-right near the clock) so your VPN tunnel stays active. To exit completely, right-click the tray icon and select **Exit / Quit**.

---

## ⚖️ License & Disclaimer

Distributed under the **MIT License**.

*Disclaimer: Manja VPN is built for personal network security, privacy protection, and developer workflow reliability. Users are responsible for complying with applicable local laws and network policies.*