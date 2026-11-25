# Manja VPN Client

A high-performance Windows desktop VPN client built with **Tauri (Rust backend)** and **React 18 + TypeScript + Tailwind CSS**, powered by the high-speed **`sing-box`** core and **`wintun.dll`**.

## ✨ Features

- **Protocol Support**: VLESS (Reality, TLS, Vision, WS, gRPC), VMess, Trojan, Shadowsocks, and raw sing-box JSON profiles.
- **Operating Modes**:
  - **TUN Mode**: Virtual network adapter via `wintun.dll` with auto-route and strict routing.
  - **System Proxy Mode**: Local mixed SOCKS5/HTTP proxy (`127.0.0.1:2080`) with automatic Windows Internet Settings registry toggling.
- **Real-Time Telemetry**: Live upload/download bandwidth charts, latency indicators, active connection counters, and sing-box core telemetry via Clash API (`127.0.0.1:9090`).
- **Interactive UI**: Futuristic 2030 cyberpunk dark glassmorphism design with Lucide icons, server drawer, settings drawer, and live telemetry log console.
- **Safe Lifecycle**: Hidden child process execution (`CREATE_NO_WINDOW`) with automatic cleanup on application exit to prevent broken internet connections.

## 🚀 Getting Started

### Prerequisites

1. [Node.js](https://nodejs.org/) (v18+)
2. [Rust](https://www.rust-lang.org/) (latest stable toolchain with `x86_64-pc-windows-msvc`)
3. `sing-box.exe` and `wintun.dll` placed in the `bin/` directory (see [`bin/README.md`](bin/README.md)).

### Development

```bash
# Install frontend dependencies
npm install

# Run the app in development mode
npx tauri dev
```

### Production Build

```bash
# Build production bundle
npm run build
npx tauri build
```

The compiled release executable and installer will be located in:
- Executable: `src-tauri/target/release/Manja VPN.exe`
- Installer: `src-tauri/target/release/bundle/nsis/`
