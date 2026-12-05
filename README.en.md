<div align="center">

# ✦ Antigravity Studio

**Architectural UI Overhaul · Simulated macOS Traffic Lights on Windows · Full Localization Suite for Google Antigravity 2.0**

[![Version](https://img.shields.io/badge/version-2.9.5-6366f1?style=flat-square)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-10b981?style=flat-square)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-f59e0b?style=flat-square)](#)
[![Node](https://img.shields.io/badge/node-%3E%3D18-22c55e?style=flat-square)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-0ea5e9?style=flat-square)](#)

**[🇺🇸 English](README.en.md) · [🇨🇳 简体中文](README.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)**

<br/>

<img src="assets/promo/x-card-1-hero.png" width="100%" alt="Antigravity Studio Showcase" />

</div>

---

## 📖 Overview

**Antigravity Studio** is a **zero-dependency**, open-source visual customization and localization suite built specifically for the **Antigravity 2.0 Desktop App**.

Whether you want **8 handcrafted dark & light architectural themes**, **authentic interactive macOS Red/Yellow/Green traffic lights on Windows**, **custom frosted wallpapers**, or **instant bilingual switching (`English ⇄ 简体中文`)**, Antigravity Studio injects cleanly into Antigravity's preload with version-safe backup protection — and runs automatically every time you launch Antigravity!

> 💡 **English UI Users**: Pass `--lang en` during installation (`node cli.mjs install --lang en`) or press `Ctrl+Shift+L` anytime in-app to keep 100% original English text while enjoying all themes, wallpapers, and macOS window controls!

---

## ✨ Key Highlights

### 1.  Simulated macOS Window Chrome on Windows (Zero-Restart Live Toggle)
- **Real Interactive Traffic Lights**: Hides right-side Windows `─ ☐ ✕` caption buttons and mounts authentic top-left macOS **Red / Yellow / Green traffic lights** wired directly to Electron's native `window:close`, `window:minimize`, and `window:maximize` IPCs — complete with unified hover glyphs (`× − ⤢`) and unfocused window dimming!
- **Instant Toggle**: Flip between ** macOS Mode** and **Windows Native Controls** live inside the `Alt + S` Studio panel with zero restart, while keeping Windows Aero Snap and edge resizing intact.

### 2. 🎨 8 Handcrafted Architectural Themes + 7 Modular Craft Switches
Engineered around Antigravity 2.0's semantic tokens — avoiding Chromium `backdrop-filter` containing-block traps (so Radix submenus never clip) and strictly preserving built-in browser holes (`data-has-browser-hole`):

| Theme ID | Theme Name | Mode | Aesthetic Direction |
| :--- | :--- | :---: | :--- |
| `aurora-obsidian` | **Aurora Glass** | Dark | Deep cosmic obsidian + breathing aurora + floating islands (Default) |
| `cyber-neon` | **Cyber HUD** | Dark | Midnight tech grid + crisp corner geometry + cyan/magenta neon beam |
| `liquid-glass-dark` | **Liquid Glass** | Dark | macOS Tahoe / visionOS obsidian glass with specular rim highlights |
| `catppuccin-mocha` | **Catppuccin Mocha** | Dark | Beloved warm-dark pastel mauve & lavender palette |
| `everforest-dark` | **Everforest Dark** | Dark | Low-contrast warm forest timber & moss green for night coding |
| `sage-eyecare` | **Sage Eyecare** | Light | Soothing low-blue-light celadon sage green for all-day comfort |
| `frost-porcelain` | **Apple Bento** | Light | Crisp porcelain white islands with soft natural elevation & cobalt accents |
| `warm-ivory` | **Warm Ivory** | Light | Paper-inspired ivory & terracotta palette for distraction-free reading |

<p align="center">
  <img src="assets/promo/x-card-2-themes-bento.png" width="100%" alt="8 Architectural Themes Bento Grid" />
  <br/>
  <img src="assets/promo/x-card-3-features.png" width="100%" alt="Zero-Friction Architecture" />
</p>

### 3. 🖼️ Frosted Wallpapers & Shareable JSON Presets
- Includes **8 tone-on-tone ultra-smooth companion wallpapers** (1-to-1 matched to every theme for buttery-smooth surface transitions), plus support for custom **Image URLs** or **Local Image Uploads** with live opacity & blur sliders.
- **1-Click Export & Import JSON**: Share your exact theme, accent, radius, and wallpaper setup with the community.

### 4. 🔄 GitHub Remote Update Checker + Version-Safe Backup
- **1-Click Self-Updater (In-App & CLI)**: Click **`🔄 Check Update`** inside the `Alt + S` Studio Control Center (or run `node cli.mjs update`) to fetch the latest themes and dictionary updates directly from GitHub — works for **both** `git clone` users and `.zip` downloaders (via a built-in pure Node.js PAX/USTAR tarball extractor, no `git` binary needed)!
- **Anti-Downgrade Protection**: Built with a **100% pure Node.js ASAR parser & SHA-256 block integrity builder**. Tracks the exact client version (`app.asar.studio-meta.json`) so official Antigravity updates (e.g. `2.38.0 → 2.39.0`) automatically refresh the clean backup without ever downgrading the app!

---

## 🚀 Quick Start

> **Prerequisite**: [Node.js](https://nodejs.org/) `>= 18.0.0`. Zero `npm install` needed!

```bash
# Launch the Unified Interactive Console (Install / Check Update / Auto-Heal / Preview / Restore)
node cli.mjs
# (Or double-click Antigravity-Studio控制台.bat on Windows / Antigravity-Studio.command on macOS)

# Install directly via subcommand with English UI + Full Theme Studio
node cli.mjs install --lang en

# Or install with Full Simplified Chinese Localization + Theme Studio
node cli.mjs install

# Check GitHub for new Antigravity Studio releases & 1-click self-update
node cli.mjs check-update
node cli.mjs update

# Fast <30ms health check & auto-heal launcher after official Antigravity updates
node cli.mjs ensure --launch

# Check installation status / list all built-in themes
node cli.mjs status
node cli.mjs themes

# Safely restore the clean official Antigravity build
node cli.mjs restore
```

---

## ⌨️ In-App Shortcuts

| Shortcut / Trigger | Action |
| :--- | :--- |
| `Alt + S` or `Ctrl + Shift + T` (`Cmd + Shift + T`) | Open / close **Antigravity Studio Control Center** |
| `Ctrl + Shift + L` (`Cmd + Shift + L`) | Instant zero-reload toggle between **English ⇄ 简体中文** |
| System Tray Icon → Right Click | Click **`✦ 打开美化与汉化控制中心`** to open Studio anytime |

---

## 🤝 Contributing

Contributions, new theme presets, and translation improvements are warmly welcome! Run `node scripts/test-studio.mjs` to execute the full automated test suite. See [CONTRIBUTING.md](CONTRIBUTING.md) for details.

---

## ☕ Sponsor & Appreciation

If **Antigravity Studio** makes your daily workflow more enjoyable, consider starring **⭐** this repository or buying the author (**蛋维尼亚**) a coffee!

<div align="center">
  <img src="assets/sponsor-qr.jpg" width="280" alt="Appreciation QR Code" />
  <p><em>Thank you for your generous support — wishing you unstoppable success ahead!</em></p>
</div>

---

## 📄 License

Released under the [MIT License](LICENSE).
