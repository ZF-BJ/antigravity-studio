/**
 * Antigravity Studio v2.2 — Translucent Theme-Synced Shadow-DOM Control Center
 * Dynamically syncs light/dark palette, accent color, and frosted glass translucency
 * with the active Antigravity theme in real time!
 */

export function createStudioPanel({
  studioVersion = '2.9.0',
  repoSlug = 'ZF-BJ/antigravity-studio',
  presets,
  wallpapers,
  accents,
  fontStacks,
  defaultConfig,
  sponsorQrUrl,
  scanUntranslated,
  checkStudioUpdate,
  applyStudioUpdate,
  openRepoExternal,
  getConfig,
  updateConfig,
}) {
  let hostEl = null;
  let shadow = null;
  let isOpen = false;
  let showSponsor = false;
  let showImportBox = false;
  let updateState = null; // null | { status: 'checking' | 'applying' | 'result', info?: object }
  let toastTimer = null;

  const PANEL_CSS = `
    :host {
      all: initial;
      --sp-modal-bg: rgba(15, 20, 34, 0.68);
      --sp-footer-bg: rgba(10, 14, 24, 0.45);
      --sp-surface: rgba(255, 255, 255, 0.055);
      --sp-surface-hover: rgba(255, 255, 255, 0.10);
      --sp-input-bg: rgba(10, 14, 24, 0.45);
      --sp-border: rgba(255, 255, 255, 0.13);
      --sp-highlight: rgba(255, 255, 255, 0.16);
      --sp-fg: #f1f5f9;
      --sp-fg-soft: #cbd5e1;
      --sp-muted: #94a3b8;
      --sp-accent: #7c8cff;
      --sp-accent-2: #38bdf8;
      --sp-accent-fg: #ffffff;
      --sp-accent-soft: rgba(124, 140, 255, 0.18);
      --sp-accent-border: rgba(124, 140, 255, 0.45);
      --sp-pill-bg: rgba(15, 20, 34, 0.68);
      --sp-backdrop: rgba(4, 7, 14, 0.34);
      --sp-shadow: 0 30px 80px -16px rgba(0, 0, 0, 0.62);
      --sp-switch-off: rgba(148, 163, 184, 0.28);
      --sp-select-opt-bg: #141a29;
      font-family: "SF Pro Text", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
      color: var(--sp-fg);
    }
    * { box-sizing: border-box; }

    .trigger-pill {
      position: fixed;
      right: 16px;
      bottom: 14px;
      z-index: 2147483000;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 32px;
      padding: 0 13px;
      border-radius: 999px;
      border: 1px solid var(--sp-border);
      background: var(--sp-pill-bg);
      color: var(--sp-fg);
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      backdrop-filter: blur(22px) saturate(1.75);
      -webkit-backdrop-filter: blur(22px) saturate(1.75);
      box-shadow: 0 10px 26px -8px rgba(0, 0, 0, 0.30), inset 0 1px 0 var(--sp-highlight);
      transition: transform 180ms ease, border-color 160ms ease, opacity 180ms ease, right 180ms ease, padding 180ms ease, background 220ms ease;
      opacity: 0.86;
      user-select: none;
    }
    .trigger-pill:hover {
      opacity: 1;
      transform: translateY(-1px);
      border-color: var(--sp-accent-border);
    }

    /* Zero-lockout edge-peek mode when user hides floating pill */
    .trigger-pill.peek-only {
      right: -2px;
      bottom: 22px;
      height: 30px;
      padding: 0 7px 0 8px;
      border-radius: 999px 0 0 999px;
      opacity: 0.38;
    }
    .trigger-pill.peek-only .trigger-text {
      max-width: 0;
      overflow: hidden;
      opacity: 0;
      white-space: nowrap;
      transition: max-width 200ms ease, opacity 180ms ease;
    }
    .trigger-pill.peek-only:hover {
      opacity: 1;
      padding: 0 12px;
      transform: none;
    }
    .trigger-pill.peek-only:hover .trigger-text {
      max-width: 110px;
      opacity: 1;
    }

    .trigger-dot {
      width: 8px; height: 8px; border-radius: 999px;
      background: linear-gradient(135deg, var(--sp-accent), var(--sp-accent-2));
      box-shadow: 0 0 10px var(--sp-accent);
      flex-shrink: 0;
    }

    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483100;
      background: var(--sp-backdrop);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 180ms ease;
    }
    .backdrop.open { opacity: 1; pointer-events: auto; }

    .modal {
      width: min(720px, 95vw);
      max-height: min(86vh, 800px);
      display: flex;
      flex-direction: column;
      border-radius: 22px;
      border: 1px solid var(--sp-border);
      background: var(--sp-modal-bg);
      backdrop-filter: blur(34px) saturate(1.9);
      -webkit-backdrop-filter: blur(34px) saturate(1.9);
      color: var(--sp-fg);
      box-shadow: var(--sp-shadow), inset 0 1px 0 var(--sp-highlight);
      overflow: hidden;
      transform: translateY(10px) scale(0.98);
      transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), background 240ms ease, color 220ms ease, border-color 220ms ease;
    }
    .backdrop.open .modal { transform: translateY(0) scale(1); }

    .header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 16px 22px 14px;
      border-bottom: 1px solid var(--sp-border);
      background: radial-gradient(540px 140px at 18% 0%, var(--sp-accent-soft), transparent 74%);
    }
    .title-wrap { display: flex; align-items: center; gap: 11px; }
    .logo-badge {
      width: 34px; height: 34px; border-radius: 11px;
      display: grid; place-items: center;
      background: linear-gradient(135deg, var(--sp-accent), var(--sp-accent-2));
      color: var(--sp-accent-fg); font-size: 16px; font-weight: 700;
      box-shadow: 0 6px 18px -4px var(--sp-accent-border);
    }
    .title { font-size: 15px; font-weight: 600; color: var(--sp-fg); }
    .subtitle { font-size: 11.5px; color: var(--sp-muted); margin-top: 2px; }
    .header-actions { display: flex; align-items: center; gap: 8px; }
    .kbd-hint {
      font-size: 11px; color: var(--sp-muted); padding: 3px 8px;
      border-radius: 7px; background: var(--sp-surface);
      border: 1px solid var(--sp-border);
    }
    .update-btn {
      display: inline-flex; align-items: center; gap: 5px;
      height: 28px; padding: 0 10px; border-radius: 8px;
      border: 1px solid var(--sp-accent-border);
      background: var(--sp-accent-soft); color: var(--sp-fg);
      font-size: 11.5px; font-weight: 600; cursor: pointer;
      transition: all 150ms ease;
    }
    .update-btn:hover { filter: brightness(1.08); transform: translateY(-1px); }
    .update-btn.has-new {
      border-color: rgba(34, 197, 94, 0.55);
      background: rgba(34, 197, 94, 0.20);
      color: #16a34a;
    }
    :host([data-sp-mode="dark"]) .update-btn.has-new { color: #4ade80; }
    .update-banner {
      display: none; align-items: center; justify-content: space-between; gap: 12px;
      padding: 11px 14px; border-radius: 13px;
      border: 1px solid var(--sp-accent-border);
      background: var(--sp-surface);
      font-size: 12px; color: var(--sp-fg);
    }
    .update-banner.visible { display: flex; flex-wrap: wrap; }
    .update-banner.has-new {
      border-color: rgba(34, 197, 94, 0.50);
      background: linear-gradient(135deg, rgba(34, 197, 94, 0.14), var(--sp-surface));
    }
    .update-actions { display: flex; align-items: center; gap: 7px; flex-shrink: 0; }
    .close-btn {
      width: 30px; height: 30px; border-radius: 9px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface); color: var(--sp-fg-soft);
      font-size: 16px; cursor: pointer; display: grid; place-items: center;
      transition: background 140ms ease;
    }
    .close-btn:hover { background: var(--sp-surface-hover); color: var(--sp-fg); }

    .body {
      padding: 16px 22px 20px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .body::-webkit-scrollbar { width: 6px; }
    .body::-webkit-scrollbar-thumb {
      background: var(--sp-border);
      border-radius: 999px;
    }

    /* Highlighted macOS Traffic Lights Switch Card */
    .macos-card {
      display: flex; align-items: center; justify-content: space-between; gap: 14px;
      padding: 13px 15px; border-radius: 15px;
      background: linear-gradient(135deg, var(--sp-accent-soft), var(--sp-surface));
      border: 1px solid var(--sp-accent-border);
      cursor: pointer; user-select: none;
      transition: border-color 150ms ease, background 180ms ease;
    }
    .macos-left { display: flex; align-items: center; gap: 11px; }
    .apple-badge {
      width: 36px; height: 36px; border-radius: 11px;
      display: flex; align-items: center; justify-content: center; gap: 3px;
      background: var(--sp-surface);
      border: 1px solid var(--sp-border);
      flex-shrink: 0;
    }
    .mini-light { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
    .macos-title {
      font-size: 13px; font-weight: 600; color: var(--sp-fg);
      display: flex; align-items: center; gap: 7px; flex-wrap: wrap;
    }
    .macos-pill {
      font-size: 10px; padding: 2px 7px; border-radius: 999px;
      background: rgba(34, 197, 94, 0.20); color: #16a34a; font-weight: 600;
    }
    :host([data-sp-mode="dark"]) .macos-pill { color: #4ade80; }
    .macos-card:not(.on) .macos-pill {
      background: var(--sp-surface); color: var(--sp-muted);
    }
    .macos-desc { font-size: 11px; color: var(--sp-muted); margin-top: 3px; line-height: 1.45; }

    .ios-switch {
      width: 46px; height: 26px; border-radius: 999px;
      background: var(--sp-switch-off);
      position: relative; flex-shrink: 0;
      transition: background 180ms ease;
    }
    .ios-switch::after {
      content: ""; position: absolute; top: 3px; left: 3px;
      width: 20px; height: 20px; border-radius: 50%;
      background: #fff; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
      transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .macos-card.on .ios-switch { background: #28c840; }
    .macos-card.on .ios-switch::after { transform: translateX(20px); }

    .section-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 9px; }
    .section-title { font-size: 12.5px; font-weight: 600; color: var(--sp-fg); }
    .section-sub { font-size: 11px; color: var(--sp-muted); }

    .lang-bar { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .seg-btn {
      padding: 9px 13px; border-radius: 12px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface); color: var(--sp-fg-soft);
      font-size: 12.5px; font-weight: 500; cursor: pointer;
      display: flex; align-items: center; justify-content: space-between;
      transition: all 150ms ease;
    }
    .seg-btn:hover { background: var(--sp-surface-hover); }
    .seg-btn.active {
      border-color: var(--sp-accent); background: var(--sp-accent-soft);
      color: var(--sp-fg); box-shadow: 0 0 0 1px var(--sp-accent-border);
    }
    .seg-badge {
      font-size: 10px; padding: 2px 7px; border-radius: 999px;
      background: var(--sp-surface); color: var(--sp-muted);
    }
    .seg-btn.active .seg-badge { background: var(--sp-accent); color: var(--sp-accent-fg); }

    .theme-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
    @media (max-width: 560px) { .theme-grid { grid-template-columns: repeat(2, 1fr); } }
    .theme-card {
      text-align: left; padding: 10px 11px; border-radius: 13px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface); color: var(--sp-fg);
      cursor: pointer; transition: all 150ms ease;
    }
    .theme-card:hover {
      transform: translateY(-1px); background: var(--sp-surface-hover);
      border-color: var(--sp-accent-border);
    }
    .theme-card.active {
      border-color: var(--sp-accent); background: var(--sp-accent-soft);
      box-shadow: 0 0 0 1px var(--sp-accent-border);
    }
    .swatch-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    .swatches { display: flex; gap: 4px; }
    .swatch { width: 13px; height: 13px; border-radius: 999px; border: 1px solid rgba(128, 128, 128, 0.35); }
    .mode-pill {
      font-size: 10px; padding: 2px 6px; border-radius: 6px;
      background: var(--sp-surface); color: var(--sp-muted);
    }
    .theme-name { font-size: 12.5px; font-weight: 600; color: var(--sp-fg); }
    .theme-en { font-size: 10.5px; color: var(--sp-muted); margin-top: 2px; }

    .toggles-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    @media (max-width: 560px) { .toggles-grid { grid-template-columns: 1fr; } }
    .toggle-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 9px 12px; border-radius: 11px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface);
      font-size: 12px; color: var(--sp-fg-soft); cursor: pointer;
      transition: border-color 140ms ease, background 140ms ease;
    }
    .toggle-row:hover { background: var(--sp-surface-hover); }
    .toggle-row.on { border-color: var(--sp-accent-border); background: var(--sp-accent-soft); color: var(--sp-fg); }
    .switch {
      width: 32px; height: 18px; border-radius: 999px;
      background: var(--sp-switch-off); position: relative;
      transition: background 150ms ease; flex-shrink: 0;
    }
    .switch::after {
      content: ""; position: absolute; top: 2px; left: 2px;
      width: 14px; height: 14px; border-radius: 999px;
      background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
      transition: transform 150ms ease;
    }
    .toggle-row.on .switch { background: var(--sp-accent); }
    .toggle-row.on .switch::after { transform: translateX(14px); }

    .wp-row { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 9px; }
    .chip-btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 6px 10px; border-radius: 999px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface); color: var(--sp-fg-soft);
      font-size: 11.5px; cursor: pointer; transition: all 140ms ease;
    }
    .chip-btn:hover { background: var(--sp-surface-hover); }
    .chip-btn.active { border-color: var(--sp-accent); background: var(--sp-accent-soft); color: var(--sp-fg); font-weight: 500; }
    .accent-dot { width: 11px; height: 11px; border-radius: 999px; border: 1px solid rgba(128, 128, 128, 0.35); }
    .wp-input-row { display: flex; gap: 8px; align-items: center; }
    .text-input {
      flex: 1; padding: 7px 10px; border-radius: 9px;
      border: 1px solid var(--sp-border);
      background: var(--sp-input-bg); color: var(--sp-fg);
      font-size: 12px; outline: none;
    }
    .text-input::placeholder { color: var(--sp-muted); }
    .text-input:focus { border-color: var(--sp-accent); }

    .controls-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    @media (max-width: 560px) { .controls-grid { grid-template-columns: 1fr; } }
    .ctrl-box {
      padding: 11px 13px; border-radius: 12px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface);
    }
    .ctrl-label { display: flex; justify-content: space-between; font-size: 12px; color: var(--sp-fg-soft); margin-bottom: 7px; }
    .ctrl-val { color: var(--sp-accent); font-variant-numeric: tabular-nums; font-weight: 600; }
    input[type="range"] { width: 100%; accent-color: var(--sp-accent); cursor: pointer; }
    select {
      width: 100%; padding: 7px 10px; border-radius: 9px;
      border: 1px solid var(--sp-border);
      background: var(--sp-input-bg); color: var(--sp-fg); font-size: 12px; outline: none;
    }
    select option {
      background: var(--sp-select-opt-bg);
      color: var(--sp-fg);
    }

    .footer {
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 22px; border-top: 1px solid var(--sp-border);
      background: var(--sp-footer-bg); font-size: 11.5px; color: var(--sp-muted);
    }
    .footer-btns { display: flex; gap: 8px; }
    .ghost-btn {
      padding: 6px 12px; border-radius: 9px;
      border: 1px solid var(--sp-border);
      background: var(--sp-surface); color: var(--sp-fg-soft);
      font-size: 12px; cursor: pointer; transition: background 140ms ease;
    }
    .ghost-btn:hover { background: var(--sp-surface-hover); color: var(--sp-fg); }
    .primary-btn {
      padding: 6px 14px; border-radius: 9px; border: none;
      background: linear-gradient(135deg, var(--sp-accent), var(--sp-accent-2));
      color: var(--sp-accent-fg); font-size: 12px; font-weight: 600; cursor: pointer;
    }

    .sponsor-btn {
      padding: 6px 12px; border-radius: 9px;
      border: 1px solid rgba(245, 158, 11, 0.42);
      background: rgba(245, 158, 11, 0.14); color: #f59e0b;
      font-size: 12px; font-weight: 600; cursor: pointer; transition: all 140ms ease;
    }
    .sponsor-btn:hover { background: rgba(245, 158, 11, 0.24); }
    .sub-modal {
      position: absolute; inset: 0; z-index: 20;
      background: rgba(6, 10, 18, 0.62);
      backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
      display: none; align-items: center; justify-content: center; padding: 20px;
    }
    .sub-modal.open { display: flex; }
    .sub-card {
      width: min(360px, 90%); border-radius: 18px; padding: 18px;
      background: var(--sp-modal-bg); border: 1px solid var(--sp-border);
      box-shadow: var(--sp-shadow); text-align: center;
      backdrop-filter: blur(30px); -webkit-backdrop-filter: blur(30px);
    }
    .qr-img {
      width: 220px; height: 220px; object-fit: contain;
      border-radius: 14px; margin: 10px auto; display: block;
      border: 1px solid var(--sp-border);
    }
    .scan-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .scan-chip {
      font-size: 11px; padding: 4px 8px; border-radius: 7px;
      background: var(--sp-surface); border: 1px solid var(--sp-border);
      color: var(--sp-fg-soft); cursor: pointer;
    }
    .scan-chip:hover { border-color: var(--sp-accent); color: var(--sp-fg); }

    .toast {
      position: fixed; top: 18px; left: 50%;
      transform: translateX(-50%) translateY(-16px);
      z-index: 2147483200; padding: 8px 16px; border-radius: 999px;
      background: var(--sp-pill-bg); border: 1px solid var(--sp-accent-border);
      backdrop-filter: blur(22px) saturate(1.7);
      -webkit-backdrop-filter: blur(22px) saturate(1.7);
      color: var(--sp-fg); font-size: 12.5px; font-weight: 500;
      box-shadow: 0 12px 32px -8px rgba(0, 0, 0, 0.36);
      opacity: 0; pointer-events: none;
      transition: opacity 180ms ease, transform 180ms ease;
    }
    .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
  `;

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length !== 6) return `rgba(124, 140, 255, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getContrastFg(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length !== 6) return '#ffffff';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#0b101b' : '#ffffff';
  }

  function syncPanelTheme(cfg) {
    if (!hostEl) return;
    const preset = presets.find((p) => p.id === cfg.themeId);
    const accentOpt = accents.find((a) => a.id === cfg.accentId);

    const isLight = preset
      ? preset.mode === 'light'
      : document.documentElement && !document.documentElement.classList.contains('dark');

    const baseBgHex = preset
      ? preset.tokens['--card']
      : isLight
        ? '#ffffff'
        : '#141926';
    const footerHex = preset
      ? preset.tokens['--sidebar']
      : isLight
        ? '#f3f5fa'
        : '#0d111c';
    const primaryHex = (accentOpt && accentOpt.color) || (preset ? preset.tokens['--primary'] : '#007acc');
    const accent2Hex = (preset && preset.ambient && preset.ambient.accent2) || primaryHex;

    hostEl.setAttribute('data-sp-mode', isLight ? 'light' : 'dark');
    const s = hostEl.style;
    s.setProperty('--sp-modal-bg', hexToRgba(baseBgHex, isLight ? 0.72 : 0.64));
    s.setProperty('--sp-footer-bg', hexToRgba(footerHex, isLight ? 0.55 : 0.45));
    s.setProperty('--sp-pill-bg', hexToRgba(baseBgHex, isLight ? 0.76 : 0.68));
    s.setProperty('--sp-surface', isLight ? 'rgba(15, 23, 42, 0.045)' : 'rgba(255, 255, 255, 0.055)');
    s.setProperty('--sp-surface-hover', isLight ? 'rgba(15, 23, 42, 0.085)' : 'rgba(255, 255, 255, 0.105)');
    s.setProperty('--sp-input-bg', isLight ? 'rgba(255, 255, 255, 0.65)' : 'rgba(8, 12, 22, 0.48)');
    s.setProperty('--sp-border', isLight ? 'rgba(30, 41, 59, 0.13)' : 'rgba(255, 255, 255, 0.13)');
    s.setProperty('--sp-highlight', isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.16)');
    s.setProperty('--sp-fg', preset ? preset.tokens['--foreground'] : isLight ? '#18181b' : '#f1f5f9');
    s.setProperty('--sp-fg-soft', preset ? preset.tokens['--secondary-foreground'] : isLight ? '#334155' : '#cbd5e1');
    s.setProperty('--sp-muted', preset ? preset.tokens['--muted-foreground'] : isLight ? '#64748b' : '#94a3b8');
    s.setProperty('--sp-accent', primaryHex);
    s.setProperty('--sp-accent-2', accent2Hex);
    s.setProperty('--sp-accent-fg', getContrastFg(primaryHex));
    s.setProperty('--sp-accent-soft', hexToRgba(primaryHex, isLight ? 0.13 : 0.18));
    s.setProperty('--sp-accent-border', hexToRgba(primaryHex, isLight ? 0.40 : 0.46));
    s.setProperty('--sp-backdrop', isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(4, 7, 14, 0.34)');
    s.setProperty(
      '--sp-shadow',
      isLight
        ? '0 26px 70px -16px rgba(15, 23, 42, 0.22)'
        : '0 30px 80px -16px rgba(0, 0, 0, 0.65)'
    );
    s.setProperty('--sp-switch-off', isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.18)');
    s.setProperty('--sp-select-opt-bg', isLight ? '#ffffff' : '#141a29');
  }

  function showToast(msg) {
    if (!shadow) return;
    const toast = shadow.querySelector('.toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  function render() {
    if (!shadow) return;
    const cfg = getConfig();
    const isZh = cfg.language === 'zh-CN';

    syncPanelTheme(cfg);

    const trigger = shadow.querySelector('.trigger-pill');
    if (trigger) {
      trigger.classList.toggle('peek-only', !cfg.showFloatingTrigger);
      const label = trigger.querySelector('.trigger-text');
      if (label) label.textContent = isZh ? (cfg.macOSMode ? ' 美化 · 汉化' : '美化 · 汉化') : 'Studio';
    }

    const backdrop = shadow.querySelector('.backdrop');
    if (backdrop) backdrop.classList.toggle('open', isOpen);

    const macCard = shadow.querySelector('#agy-macos-card');
    if (macCard) {
      macCard.classList.toggle('on', Boolean(cfg.macOSMode));
      const pill = macCard.querySelector('.macos-pill');
      if (pill) pill.textContent = cfg.macOSMode ? '已开启（左上角三色灯）' : '已关闭（Windows 右上角）';
    }

    shadow.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-lang') === cfg.language);
    });
    shadow.querySelectorAll('[data-theme-id]').forEach((card) => {
      card.classList.toggle('active', card.getAttribute('data-theme-id') === cfg.themeId);
    });
    shadow.querySelectorAll('[data-accent-id]').forEach((chip) => {
      chip.classList.toggle('active', chip.getAttribute('data-accent-id') === cfg.accentId);
    });
    shadow.querySelectorAll('[data-wp-id]').forEach((chip) => {
      chip.classList.toggle(
        'active',
        !cfg.wallpaperCustomUrl && chip.getAttribute('data-wp-id') === cfg.wallpaperPreset
      );
    });

    const spModal = shadow.querySelector('#agy-sponsor-modal');
    if (spModal) spModal.classList.toggle('open', showSponsor);

    const impModal = shadow.querySelector('#agy-import-modal');
    if (impModal) impModal.classList.toggle('open', showImportBox);

    const updBtn = shadow.querySelector('#agy-check-update-btn');
    const updBanner = shadow.querySelector('#agy-update-banner');
    if (updBtn) {
      const hasNew = Boolean(updateState?.info?.ok && updateState?.info?.hasUpdate);
      updBtn.classList.toggle('has-new', hasNew);
      updBtn.textContent =
        updateState?.status === 'checking'
          ? '⏳ 检测中...'
          : updateState?.status === 'applying'
            ? '🚀 正在升级...'
            : hasNew
              ? `🟢 发现 v${updateState.info.remoteVersion}`
              : '🔄 检查更新';
    }
    if (updBanner) {
      if (!updateState) {
        updBanner.className = 'update-banner';
        updBanner.innerHTML = '';
      } else if (updateState.status === 'checking') {
        updBanner.className = 'update-banner visible';
        updBanner.innerHTML = `<span style="color:var(--sp-fg-soft)">⏳ 正在连接 GitHub (${repoSlug}) 检测最新词库与主题版本...</span>`;
      } else if (updateState.status === 'applying') {
        updBanner.className = 'update-banner visible has-new';
        updBanner.innerHTML = `<span>🚀 正在从 GitHub 拉取新版本并准备自动重启客户端（所有主题与自定义配置将自动保留）...</span>`;
      } else if (updateState.info) {
        const inf = updateState.info;
        const hasNew = Boolean(inf.ok && inf.hasUpdate);
        updBanner.className = `update-banner visible${hasNew ? ' has-new' : ''}`;
        if (!inf.ok) {
          updBanner.innerHTML = `
            <div>
              <div style="font-weight:600">${inf.message || '暂时无法获取远程版本信息'}</div>
              <div style="font-size:11px;color:var(--sp-muted);margin-top:2px">本地当前版本：v${studioVersion} · 也可打开 Antigravity-Studio控制台.bat 执行更新</div>
            </div>
            <div class="update-actions">
              <button class="ghost-btn" type="button" data-upd-act="repo">GitHub 仓库</button>
              <button class="ghost-btn" type="button" data-upd-act="dismiss">收起</button>
            </div>
          `;
        } else if (hasNew) {
          updBanner.innerHTML = `
            <div>
              <div style="font-weight:600">🎉 发现新版本 v${inf.remoteVersion}（当前 v${inf.currentVersion}）</div>
              <div style="font-size:11px;color:var(--sp-muted);margin-top:2px">${inf.latestSummary ? `更新摘要：${inf.latestSummary}` : '包含最新主题优化与补全汉化词条'}</div>
            </div>
            <div class="update-actions">
              ${inf.canSelfUpdate ? `<button class="primary-btn" type="button" data-upd-act="apply">🚀 一键更新并重启</button>` : ''}
              <button class="ghost-btn" type="button" data-upd-act="repo">查看详情</button>
            </div>
          `;
        } else {
          updBanner.innerHTML = `
            <div>
              <div style="font-weight:600">✔ 当前已是最新版本（v${inf.currentVersion}）</div>
              <div style="font-size:11px;color:var(--sp-muted);margin-top:2px">${inf.latestSummary ? `远端最近提交：${inf.latestSummary}` : `已与 GitHub (${repoSlug}) 保持同步`}</div>
            </div>
            <div class="update-actions">
              <button class="ghost-btn" type="button" data-upd-act="repo">GitHub 仓库</button>
              <button class="ghost-btn" type="button" data-upd-act="dismiss">收起</button>
            </div>
          `;
        }
        updBanner.querySelectorAll('[data-upd-act]').forEach((b) => {
          b.addEventListener('click', async () => {
            const act = b.getAttribute('data-upd-act');
            if (act === 'dismiss') {
              updateState = null;
              render();
            } else if (act === 'repo') {
              openRepoExternal?.(inf.repoUrl);
            } else if (act === 'apply' && typeof applyStudioUpdate === 'function') {
              updateState = { status: 'applying', info: inf };
              render();
              const res = await applyStudioUpdate();
              if (res && res.ok) {
                showToast('✔ 新版本已拉取完成，正在自动重启 Antigravity...');
              } else {
                updateState = { status: 'result', info: { ok: false, repoUrl: inf.repoUrl, message: res?.message || '自动升级失败' } };
                render();
                showToast(res?.message || '自动更新失败，请打开 Antigravity-Studio控制台.bat 升级');
              }
            }
          });
        });
      }
    }

    const dictCountEl = shadow.querySelector('#agy-custom-dict-count');
    if (dictCountEl) {
      const cnt = Object.keys(cfg.customDict || {}).length;
      dictCountEl.textContent = cnt > 0 ? `已自定义 ${cnt} 条` : '支持当场补翻漏网英文';
    }
    const wpUrlInput = shadow.querySelector('#agy-wp-url');
    if (wpUrlInput && document.activeElement !== wpUrlInput) {
      wpUrlInput.value =
        cfg.wallpaperCustomUrl && !cfg.wallpaperCustomUrl.startsWith('data:')
          ? cfg.wallpaperCustomUrl
          : '';
    }

    const fontSel = shadow.querySelector('#agy-font-sel');
    if (fontSel) fontSel.value = cfg.fontId;

    const bindVal = (inId, valId, v, suffix) => {
      const inp = shadow.querySelector(inId);
      const out = shadow.querySelector(valId);
      if (inp) inp.value = String(v);
      if (out) out.textContent = `${v}${suffix}`;
    };
    bindVal('#agy-radius-input', '#agy-radius-val', cfg.radius, 'px');
    bindVal('#agy-blur-input', '#agy-blur-val', cfg.glassBlur, 'px');
    bindVal('#agy-scale-input', '#agy-scale-val', cfg.fontScale, '%');
    bindVal('#agy-wp-opacity-input', '#agy-wp-opacity-val', cfg.wallpaperOpacity, '%');

    shadow.querySelectorAll('[data-toggle]').forEach((row) => {
      const key = row.getAttribute('data-toggle');
      row.classList.toggle('on', Boolean(cfg[key]));
    });
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    render();
  }

  function toggleOpen() {
    setOpen(!isOpen);
  }

  function compressImageToDataUrl(file, cb) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1440;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          cb(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          cb(reader.result);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function mount() {
    if (hostEl || !document.body) return;
    hostEl = document.createElement('div');
    hostEl.setAttribute('data-agy-studio-root', 'true');
    shadow = hostEl.attachShadow({ mode: 'open' });

    const themeCardsHtml = [
      ...presets.map(
        (p) => `
        <button class="theme-card" data-theme-id="${p.id}" title="${p.description}">
          <div class="swatch-row">
            <div class="swatches">
              ${p.swatches.map((c) => `<span class="swatch" style="background:${c}"></span>`).join('')}
            </div>
            <span class="mode-pill">${p.tag}</span>
          </div>
          <div class="theme-name">${p.name}</div>
          <div class="theme-en">${p.nameEn}</div>
        </button>`
      ),
      `
      <button class="theme-card" data-theme-id="original" title="关闭自定义配色与浮岛美化，恢复原生外观">
        <div class="swatch-row">
          <div class="swatches">
            <span class="swatch" style="background:#131313"></span>
            <span class="swatch" style="background:#fafafa"></span>
            <span class="swatch" style="background:#007acc"></span>
          </div>
          <span class="mode-pill">原版</span>
        </div>
        <div class="theme-name">原版默认</div>
        <div class="theme-en">Original UI</div>
      </button>`,
    ].join('');

    const wpChipsHtml = (wallpapers || [])
      .map((w) => `<button class="chip-btn" type="button" data-wp-id="${w.id}">${w.name}</button>`)
      .join('');

    const accentChipsHtml = accents
      .map(
        (a) => `
      <button class="chip-btn" type="button" data-accent-id="${a.id}">
        <span class="accent-dot" style="background:${
          a.color || 'conic-gradient(#7c8cff, #38bdf8, #e879f9, #7c8cff)'
        }"></span>
        <span>${a.name}</span>
      </button>`
      )
      .join('');

    const fontOptionsHtml = fontStacks
      .map((f) => `<option value="${f.id}">${f.name}</option>`)
      .join('');

    shadow.innerHTML = `
      <style>${PANEL_CSS}</style>
      <button class="trigger-pill" type="button" title="打开 Antigravity Studio 控制中心 (Alt+S / Ctrl+Shift+T)">
        <span class="trigger-dot"></span>
        <span class="trigger-text"> 美化 · 汉化</span>
      </button>
      <div class="toast" role="status" aria-live="polite"></div>
      <div class="backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-label="Antigravity Studio">
          <div class="header">
            <div class="title-wrap">
              <div class="logo-badge">✦</div>
              <div>
                <div class="title">Antigravity Studio v${studioVersion} · 视觉重构与翻译中心</div>
                <div class="subtitle">实时同步深浅主题与强调色 · 支持 GitHub 在线更新 · Alt+S 随时唤出</div>
              </div>
            </div>
            <div class="header-actions">
              <button class="update-btn" id="agy-check-update-btn" type="button" title="从 GitHub 检查是否有新版词库或主题">🔄 检查更新</button>
              <span class="kbd-hint">Alt+S</span>
              <button class="close-btn" type="button" aria-label="关闭">×</button>
            </div>
          </div>

          <div class="body">
            <div class="update-banner" id="agy-update-banner"></div>
            <div class="macos-card" id="agy-macos-card">
              <div class="macos-left">
                <div class="apple-badge" aria-hidden="true">
                  <span class="mini-light" style="background:#ff5f57"></span>
                  <span class="mini-light" style="background:#febc2e"></span>
                  <span class="mini-light" style="background:#28c840"></span>
                </div>
                <div>
                  <div class="macos-title">
                    <span>模拟苹果窗口栏（左上角红黄绿三色灯）</span>
                    <span class="macos-pill">已开启（左上角三色灯）</span>
                  </div>
                  <div class="macos-desc">
                    点击此处直接开关左上角红/黄/绿三色交通灯：开启显示苹果三色灯，关闭立即恢复右上角 Windows 按钮（无需重启）
                  </div>
                </div>
              </div>
              <div class="ios-switch"></div>
            </div>

            <div>
              <div class="section-head">
                <span class="section-title">界面语言 · Language</span>
                <span class="section-sub">快捷键 Ctrl+Shift+L 一键秒切</span>
              </div>
              <div class="lang-bar">
                <button class="seg-btn" type="button" data-lang="zh-CN">
                  <span>简体中文</span>
                  <span class="seg-badge">深度汉化</span>
                </button>
                <button class="seg-btn" type="button" data-lang="en">
                  <span>English</span>
                  <span class="seg-badge">原版英文</span>
                </button>
              </div>
            </div>

            <div>
              <div class="section-head">
                <span class="section-title">架构级视觉主题 · Theme Presets</span>
                <span class="section-sub">8 套深浅重构风格 + 原生默认</span>
              </div>
              <div class="theme-grid">${themeCardsHtml}</div>
            </div>

            <div>
              <div class="section-head">
                <span class="section-title">结构级美化模块 · Structural Craft</span>
                <span class="section-sub">实时开关，自由组合</span>
              </div>
              <div class="toggles-grid">
                <div class="toggle-row" data-toggle="floatingIslands">
                  <span>🏝️ 悬浮玻璃岛分层布局</span>
                  <span class="switch"></span>
                </div>
                <div class="toggle-row" data-toggle="auroraBackdrop">
                  <span>🌌 呼吸极光 + 质感底纹</span>
                  <span class="switch"></span>
                </div>
                <div class="toggle-row" data-toggle="glowComposer">
                  <span>✨ 磨砂流光输入框 &amp; 发光发送键</span>
                  <span class="switch"></span>
                </div>
                <div class="toggle-row" data-toggle="macCodeChrome">
                  <span>💻 代码块顶部三点装饰栏</span>
                  <span class="switch"></span>
                </div>
                <div class="toggle-row" data-toggle="sidebarIndicator">
                  <span>⚡ 侧边栏发光指示条 + 悬停微移</span>
                  <span class="switch"></span>
                </div>
                <div class="toggle-row" data-toggle="bubblePolish">
                  <span>💬 渐变磨砂用户消息气泡</span>
                  <span class="switch"></span>
                </div>
                <div class="toggle-row" data-toggle="compactSidebar">
                  <span>📐 紧凑侧边栏列表密度</span>
                  <span class="switch"></span>
                </div>
                <div class="toggle-row" data-toggle="showFloatingTrigger">
                  <span>🔘 常驻右下角悬浮入口（关后自动收边）</span>
                  <span class="switch"></span>
                </div>
              </div>
            </div>

            <div>
              <div class="section-head">
                <span class="section-title">🖼️ 磨砂氛围壁纸 · Frosted Wallpaper</span>
                <span class="section-sub">内置流光壁纸 / 粘贴图片链接 / 本地上传</span>
              </div>
              <div class="wp-row">${wpChipsHtml}</div>
              <div class="wp-input-row">
                <input id="agy-wp-url" class="text-input" type="text" placeholder="粘贴自定义图片 URL，或点击右侧上传本地图片..." />
                <button class="ghost-btn" id="agy-wp-upload-btn" type="button">本地上传</button>
                <button class="ghost-btn" id="agy-wp-clear-btn" type="button">清除</button>
                <input id="agy-wp-file" type="file" accept="image/*" style="display:none" />
              </div>
            </div>

            <div>
              <div class="section-head">
                <span class="section-title">主题强调色 · Accent Color</span>
                <span class="section-sub">实时覆盖按钮、发光条、输入框与本控制中心配色</span>
              </div>
              <div class="wp-row">${accentChipsHtml}</div>
            </div>

            <div>
              <div class="section-head">
                <span class="section-title">精细参数微调 · Fine-Tuning</span>
              </div>
              <div class="controls-grid">
                <div class="ctrl-box">
                  <div class="ctrl-label"><span>中文字体栈</span></div>
                  <select id="agy-font-sel">${fontOptionsHtml}</select>
                </div>
                <div class="ctrl-box">
                  <div class="ctrl-label"><span>壁纸可见度</span><span class="ctrl-val" id="agy-wp-opacity-val">28%</span></div>
                  <input id="agy-wp-opacity-input" type="range" min="0" max="80" step="2" />
                </div>
                <div class="ctrl-box">
                  <div class="ctrl-label"><span>卡片圆角</span><span class="ctrl-val" id="agy-radius-val">18px</span></div>
                  <input id="agy-radius-input" type="range" min="8" max="24" step="2" />
                </div>
                <div class="ctrl-box">
                  <div class="ctrl-label"><span>毛玻璃模糊度</span><span class="ctrl-val" id="agy-blur-val">24px</span></div>
                  <input id="agy-blur-input" type="range" min="0" max="32" step="2" />
                </div>
                <div class="ctrl-box" style="grid-column: 1 / -1">
                  <div class="ctrl-label"><span>界面文字缩放</span><span class="ctrl-val" id="agy-scale-val">100%</span></div>
                  <input id="agy-scale-input" type="range" min="90" max="115" step="1" />
                </div>
              </div>
            </div>
            <div>
              <div class="section-head">
                <span class="section-title">🔍 漏翻英文雷达 &amp; 自定义词条本</span>
                <span class="section-sub" id="agy-custom-dict-count">支持当场补翻漏网英文</span>
              </div>
              <div class="wp-input-row">
                <input id="agy-dict-en" class="text-input" type="text" placeholder="英文原文 (点右侧扫描可自动抓取)..." />
                <input id="agy-dict-zh" class="text-input" type="text" placeholder="替换成的中文..." />
                <button class="primary-btn" id="agy-dict-add" type="button">保存</button>
                <button class="ghost-btn" id="agy-dict-scan" type="button">扫描当前页</button>
              </div>
              <div class="scan-chips" id="agy-scan-results"></div>
            </div>
          </div>

          <div class="footer">
            <button class="sponsor-btn" id="agy-sponsor-btn" type="button">☕ 赞赏支持</button>
            <div class="footer-btns">
              <button class="ghost-btn" id="agy-import-btn" type="button">导入配置</button>
              <button class="ghost-btn" id="agy-copy-cfg" type="button">复制配置</button>
              <button class="ghost-btn" id="agy-reset-cfg" type="button">恢复默认</button>
              <button class="primary-btn" id="agy-done-btn" type="button">完成</button>
            </div>
          </div>

          <!-- In-App Sponsor QR Overlay -->
          <div class="sub-modal" id="agy-sponsor-modal">
            <div class="sub-card">
              <div style="font-size:14px;font-weight:700;color:var(--sp-fg)">☕ 赞赏支持 · 蛋维尼亚</div>
              <div style="font-size:11.5px;color:var(--sp-muted);margin-top:4px">
                “感谢各位大佬的馈赠，大佬 2027 年铁定是崛起势不可挡”
              </div>
              ${sponsorQrUrl ? `<img class="qr-img" src="${sponsorQrUrl}" alt="赞赏码" />` : ''}
              <button class="primary-btn" id="agy-sponsor-close" type="button" style="width:100%;margin-top:6px">感谢支持 · 关闭</button>
            </div>
          </div>

          <!-- Config JSON Import Overlay -->
          <div class="sub-modal" id="agy-import-modal">
            <div class="sub-card" style="width:min(440px,92%);text-align:left">
              <div style="font-size:14px;font-weight:700;color:var(--sp-fg);margin-bottom:8px">📥 粘贴导入配置 JSON</div>
              <textarea id="agy-import-text" class="text-input" style="width:100%;min-height:120px;resize:vertical;font-family:monospace" placeholder='粘贴别人分享的 Antigravity Studio 配置 JSON...'></textarea>
              <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px">
                <button class="ghost-btn" id="agy-import-cancel" type="button">取消</button>
                <button class="primary-btn" id="agy-import-apply" type="button">立即应用</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    shadow.querySelector('.trigger-pill').addEventListener('click', () => setOpen(!isOpen));
    shadow.querySelector('.close-btn').addEventListener('click', () => setOpen(false));
    shadow.querySelector('#agy-done-btn').addEventListener('click', () => setOpen(false));
    shadow.querySelector('#agy-check-update-btn').addEventListener('click', async () => {
      if (typeof checkStudioUpdate !== 'function' || updateState?.status === 'checking' || updateState?.status === 'applying') return;
      updateState = { status: 'checking' };
      render();
      const info = await checkStudioUpdate();
      updateState = { status: 'result', info };
      render();
      if (info && info.ok) {
        showToast(info.hasUpdate ? `🎉 发现新版本 v${info.remoteVersion}！` : `✔ 当前已是最新版 v${info.currentVersion}`);
      }
    });
    shadow.querySelector('.backdrop').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) setOpen(false);
    });

    shadow.querySelector('#agy-macos-card').addEventListener('click', () => {
      const next = !getConfig().macOSMode;
      updateConfig({ macOSMode: next });
      showToast(next ? '已开启左上角苹果红黄绿三色灯' : '已关闭苹果三色灯，恢复 Windows 窗口栏');
    });

    shadow.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.getAttribute('data-lang');
        updateConfig({ language: lang });
        showToast(lang === 'zh-CN' ? '已切换为简体中文界面' : 'Switched to Original English UI');
      });
    });

    shadow.querySelectorAll('[data-theme-id]').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-theme-id');
        if (id === 'original') {
          updateConfig({ themeId: 'original', macOSMode: false });
          showToast('已切回原版默认外观与 Windows 窗口栏');
        } else {
          const found = presets.find((p) => p.id === id);
          const curCfg = getConfig();
          const patch = { themeId: id };
          if (found && !curCfg.wallpaperCustomUrl && curCfg.wallpaperPreset !== 'none') {
            const darkWps = ['nebula', 'tahoe-mesh', 'cyber-grid'];
            const lightWps = ['daylight-silk', 'forest-mist'];
            if (found.mode === 'light' && darkWps.includes(curCfg.wallpaperPreset)) {
              patch.wallpaperPreset = id === 'sage-eyecare' ? 'forest-mist' : 'daylight-silk';
            } else if (found.mode === 'dark' && lightWps.includes(curCfg.wallpaperPreset)) {
              patch.wallpaperPreset = id === 'cyber-neon' ? 'cyber-grid' : 'nebula';
            }
          }
          updateConfig(patch);
          showToast(found ? `已应用主题：${found.name}` : '已更新主题');
        }
      });
    });

    shadow.querySelectorAll('[data-wp-id]').forEach((chip) => {
      chip.addEventListener('click', () => {
        updateConfig({ wallpaperPreset: chip.getAttribute('data-wp-id'), wallpaperCustomUrl: '' });
      });
    });

    const wpUrlInput = shadow.querySelector('#agy-wp-url');
    wpUrlInput.addEventListener('change', (e) => {
      const val = (e.target.value || '').trim();
      updateConfig({ wallpaperCustomUrl: val });
      if (val) showToast('已应用自定义图片壁纸');
    });

    const wpFile = shadow.querySelector('#agy-wp-file');
    shadow.querySelector('#agy-wp-upload-btn').addEventListener('click', () => wpFile.click());
    wpFile.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      compressImageToDataUrl(file, (dataUrl) => {
        updateConfig({ wallpaperCustomUrl: dataUrl });
        showToast(`已载入本地壁纸：${file.name}`);
      });
      wpFile.value = '';
    });
    shadow.querySelector('#agy-wp-clear-btn').addEventListener('click', () => {
      updateConfig({ wallpaperPreset: 'none', wallpaperCustomUrl: '' });
      showToast('已清除壁纸');
    });

    shadow.querySelectorAll('[data-accent-id]').forEach((chip) => {
      chip.addEventListener('click', () => {
        updateConfig({ accentId: chip.getAttribute('data-accent-id') });
      });
    });

    shadow.querySelector('#agy-font-sel').addEventListener('change', (e) => {
      updateConfig({ fontId: e.target.value });
    });
    shadow.querySelector('#agy-wp-opacity-input').addEventListener('input', (e) => {
      updateConfig({ wallpaperOpacity: Number(e.target.value) });
    });
    shadow.querySelector('#agy-scale-input').addEventListener('input', (e) => {
      updateConfig({ fontScale: Number(e.target.value) });
    });
    shadow.querySelector('#agy-radius-input').addEventListener('input', (e) => {
      updateConfig({ radius: Number(e.target.value) });
    });
    shadow.querySelector('#agy-blur-input').addEventListener('input', (e) => {
      updateConfig({ glassBlur: Number(e.target.value) });
    });

    shadow.querySelectorAll('[data-toggle]').forEach((row) => {
      row.addEventListener('click', () => {
        const key = row.getAttribute('data-toggle');
        const nextVal = !getConfig()[key];
        updateConfig({ [key]: nextVal });
        if (key === 'showFloatingTrigger' && !nextVal) {
          showToast('入口已收起至右下角边缘（悬停或按 Alt+S 随时打开）');
        }
      });
    });

    shadow.querySelector('#agy-sponsor-btn').addEventListener('click', () => {
      showSponsor = true;
      render();
    });
    shadow.querySelector('#agy-sponsor-close').addEventListener('click', () => {
      showSponsor = false;
      render();
    });
    shadow.querySelector('#agy-sponsor-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) { showSponsor = false; render(); }
    });

    shadow.querySelector('#agy-import-btn').addEventListener('click', () => {
      showImportBox = true;
      render();
    });
    shadow.querySelector('#agy-import-cancel').addEventListener('click', () => {
      showImportBox = false;
      render();
    });
    shadow.querySelector('#agy-import-apply').addEventListener('click', () => {
      const raw = (shadow.querySelector('#agy-import-text').value || '').trim();
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') throw new Error('invalid');
        if (parsed.wallpaperCustomUrl === '[local-image-data-omitted]') {
          delete parsed.wallpaperCustomUrl;
        }
        updateConfig(parsed);
        showImportBox = false;
        render();
        showToast('已成功导入并应用配置！');
      } catch {
        showToast('JSON 格式有误，请检查后重试');
      }
    });

    const dictEnIn = shadow.querySelector('#agy-dict-en');
    const dictZhIn = shadow.querySelector('#agy-dict-zh');
    const scanOut = shadow.querySelector('#agy-scan-results');

    shadow.querySelector('#agy-dict-add').addEventListener('click', () => {
      const enKey = (dictEnIn.value || '').trim();
      const zhVal = (dictZhIn.value || '').trim();
      if (!enKey || !zhVal) {
        showToast('请同时填写英文原文和中文译文');
        return;
      }
      const nextDict = { ...(getConfig().customDict || {}), [enKey]: zhVal };
      updateConfig({ customDict: nextDict });
      dictEnIn.value = '';
      dictZhIn.value = '';
      showToast(`已保存词条：${enKey} → ${zhVal}`);
    });

    shadow.querySelector('#agy-dict-scan').addEventListener('click', () => {
      const list = typeof scanUntranslated === 'function' ? scanUntranslated(18) : [];
      if (!list.length) {
        scanOut.innerHTML = '<span style="font-size:11px;color:var(--sp-muted)">✔ 当前页面未发现漏翻的短英文词条！</span>';
        return;
      }
      scanOut.innerHTML = list
        .map((item) => `<button type="button" class="scan-chip" data-en="${item.replace(/"/g, '&quot;')}">${item}</button>`)
        .join('');
      scanOut.querySelectorAll('.scan-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          dictEnIn.value = chip.getAttribute('data-en');
          dictZhIn.focus();
        });
      });
    });

    shadow.querySelector('#agy-reset-cfg').addEventListener('click', () => {
      updateConfig({ ...defaultConfig });
      showToast('已恢复 Antigravity Studio 默认配置');
    });

    shadow.querySelector('#agy-copy-cfg').addEventListener('click', () => {
      const copy = { ...getConfig() };
      if (copy.wallpaperCustomUrl && copy.wallpaperCustomUrl.startsWith('data:')) {
        copy.wallpaperCustomUrl = '[local-image-data-omitted]';
      }
      const json = JSON.stringify(copy, null, 2);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(json).then(
          () => showToast('配置 JSON 已复制到剪贴板'),
          () => showToast('复制失败，请检查剪贴板权限')
        );
      }
    });

    document.body.appendChild(hostEl);
    render();
  }

  function bindHotkeys() {
    window.addEventListener(
      'keydown',
      (e) => {
        const mod = e.ctrlKey || e.metaKey;
        const code = e.code || '';
        const key = (e.key || '').toLowerCase();

        if (e.altKey && !mod && !e.shiftKey && (code === 'KeyS' || key === 's')) {
          e.preventDefault();
          toggleOpen();
          return;
        }
        if (mod && e.shiftKey && (code === 'KeyT' || key === 't')) {
          e.preventDefault();
          toggleOpen();
          return;
        }
        if (mod && e.shiftKey && (code === 'KeyL' || key === 'l')) {
          e.preventDefault();
          const nextLang = getConfig().language === 'zh-CN' ? 'en' : 'zh-CN';
          updateConfig({ language: nextLang });
          showToast(nextLang === 'zh-CN' ? '已切换：简体中文' : 'Switched: English');
        }
      },
      true
    );
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) setOpen(false);
    });
  }

  function start() {
    bindHotkeys();
    if (document.body) {
      mount();
    } else {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    }
  }

  return { start, render, setOpen, toggleOpen, showToast };
}
