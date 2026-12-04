/**
 * Antigravity Studio v2.1 — Runtime Entry
 * Listens to main-process hotkey & system-tray IPCs so the control panel can ALWAYS be opened.
 */

import { createThemeEngine } from './theme-engine.mjs';
import { createMacOSChrome } from './macos-chrome.mjs';
import { createI18nEngine } from './i18n-engine.mjs';
import { createStudioPanel } from './studio-panel.mjs';

const STORAGE_KEY = 'antigravity_studio_config_v2';

export function bootAntigravityStudio(payload, env = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    if (window.top && window.self && window.top !== window.self) return;
  } catch {
    return;
  }
  if (window.__AGY_STUDIO_ACTIVE__) return;
  window.__AGY_STUDIO_ACTIVE__ = true;

  const {
    studioVersion = '2.9.0',
    repoSlug = 'ZF-BJ/antigravity-studio',
    presets,
    wallpapers,
    accents,
    fontStacks,
    defaultConfig,
    sponsorQrUrl,
    baseCss,
    exactDict,
    patterns,
  } = payload;
  const ipcRenderer = env.ipcRenderer || null;

  function compareVerSimple(a, b) {
    const pa = String(a || '0.0.0').replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) > (pb[i] || 0)) return 1;
      if ((pa[i] || 0) < (pb[i] || 0)) return -1;
    }
    return 0;
  }

  async function checkStudioUpdate() {
    if (ipcRenderer && typeof ipcRenderer.invoke === 'function') {
      try {
        const res = await ipcRenderer.invoke('agy-studio:check-update', {
          currentVersion: studioVersion,
          repoSlug,
        });
        if (res && typeof res === 'object') return res;
      } catch {}
    }
    // Browser / standalone preview fallback via fetch
    const repoUrl = `https://github.com/${repoSlug}`;
    try {
      const r = await fetch(`https://api.github.com/repos/${repoSlug}/contents/package.json?ref=main`);
      if (r.status === 404) {
        return {
          ok: false,
          notPublishedYet: true,
          currentVersion: studioVersion,
          repoSlug,
          repoUrl,
          canSelfUpdate: false,
          message: '远程仓库尚未发布公开版本（推送至 GitHub 后即可在线检测更新）',
        };
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const pkg = JSON.parse(atob(String(data.content || '').replace(/\s+/g, '')));
      const remoteVersion = String(pkg.version || '').trim();
      return {
        ok: true,
        hasUpdate: compareVerSimple(remoteVersion, studioVersion) > 0,
        currentVersion: studioVersion,
        remoteVersion,
        repoSlug,
        repoUrl,
        canSelfUpdate: false,
      };
    } catch (e) {
      return {
        ok: false,
        currentVersion: studioVersion,
        repoSlug,
        repoUrl,
        canSelfUpdate: false,
        message: '连接 GitHub 失败，请检查网络或使用一键检测更新脚本',
      };
    }
  }

  async function applyStudioUpdate() {
    if (ipcRenderer && typeof ipcRenderer.invoke === 'function') {
      return ipcRenderer.invoke('agy-studio:apply-update');
    }
    return {
      ok: false,
      repoUrl: `https://github.com/${repoSlug}`,
      message: '当前为浏览器预览模式，请打开 Antigravity-Studio控制台.bat 选择 [3] 在线升级',
    };
  }

  function openRepoExternal(url) {
    const target = url || `https://github.com/${repoSlug}`;
    if (ipcRenderer && typeof ipcRenderer.invoke === 'function') {
      void Promise.resolve(ipcRenderer.invoke('agy-studio:open-external', target)).catch(() => {
        window.open(target, '_blank', 'noopener');
      });
    } else {
      window.open(target, '_blank', 'noopener');
    }
  }

  function parseConfig(raw) {
    if (!raw || typeof raw !== 'string') return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? { ...defaultConfig, ...parsed } : null;
    } catch {
      return null;
    }
  }

  function loadConfig() {
    if (ipcRenderer && typeof ipcRenderer.sendSync === 'function') {
      try {
        const items = ipcRenderer.sendSync('storage:get-items-sync');
        const fromIpc = parseConfig(items && items[STORAGE_KEY]);
        if (fromIpc) return fromIpc;
      } catch {
        // fallback below
      }
    }
    try {
      const fromLs = parseConfig(window.localStorage?.getItem(STORAGE_KEY));
      if (fromLs) return fromLs;
    } catch {}
    return { ...defaultConfig };
  }

  let config = loadConfig();

  function saveConfig(next) {
    const serialized = JSON.stringify(next);
    if (ipcRenderer && typeof ipcRenderer.invoke === 'function') {
      try {
        void Promise.resolve(
          ipcRenderer.invoke('storage:update-items', { [STORAGE_KEY]: serialized })
        ).catch(() => undefined);
      } catch {}
    }
    try {
      window.localStorage?.setItem(STORAGE_KEY, serialized);
    } catch {}
  }

  const themeEngine = createThemeEngine({ presets, wallpapers, accents, fontStacks, baseCss });
  const macOSChrome = createMacOSChrome({ ipcRenderer });
  const i18nEngine = createI18nEngine({
    exactDict,
    patterns,
    initialCustomDict: config.customDict || {},
  });

  let panel = null;

  function applyConfigInPlace(nextConfig) {
    config = nextConfig;
    try { themeEngine.apply(config); } catch {}
    try { macOSChrome.apply(config.macOSMode); } catch {}
    try { i18nEngine.setCustomDict(config.customDict || {}); } catch {}
    try { i18nEngine.setEnabled(config.language === 'zh-CN'); } catch {}
    try { panel?.render(); } catch {}
  }

  function updateConfig(patch) {
    const next = { ...config, ...patch };
    saveConfig(next);
    applyConfigInPlace(next);
  }

  panel = createStudioPanel({
    studioVersion,
    repoSlug,
    presets,
    wallpapers,
    accents,
    fontStacks,
    defaultConfig,
    sponsorQrUrl,
    scanUntranslated: (limit) => i18nEngine.scanUntranslated(limit),
    checkStudioUpdate,
    applyStudioUpdate,
    openRepoExternal,
    getConfig: () => config,
    updateConfig,
  });

  const applyThemeSafe = () => {
    try { themeEngine.apply(config); } catch {}
    try { macOSChrome.apply(config.macOSMode); } catch {}
  };

  if (document.documentElement) applyThemeSafe();
  try { themeEngine.start(); } catch {}
  try { macOSChrome.start(config.macOSMode); } catch {}

  document.addEventListener('DOMContentLoaded', applyThemeSafe);
  window.addEventListener('load', applyThemeSafe);

  try { i18nEngine.start(config.language === 'zh-CN'); } catch {}
  try { panel.start(); } catch {}

  // Main-process IPC triggers (Tray menu + before-input-event global hotkeys)
  if (ipcRenderer && typeof ipcRenderer.on === 'function') {
    try {
      ipcRenderer.on('agy-studio:open-panel', () => panel?.setOpen(true));
      ipcRenderer.on('agy-studio:toggle-panel', () => panel?.toggleOpen());
      ipcRenderer.on('agy-studio:toggle-lang', () => {
        const nextLang = config.language === 'zh-CN' ? 'en' : 'zh-CN';
        updateConfig({ language: nextLang });
        panel?.showToast(nextLang === 'zh-CN' ? '已切换：简体中文' : 'Switched: English');
      });
      ipcRenderer.on('storage:changed', (_event, changes) => {
        if (!changes || !Object.prototype.hasOwnProperty.call(changes, STORAGE_KEY)) return;
        const synced = parseConfig(changes[STORAGE_KEY]);
        if (synced) applyConfigInPlace(synced);
      });
    } catch {}
  }

  window.addEventListener('storage', (ev) => {
    if (ev.key !== STORAGE_KEY || !ev.newValue) return;
    const synced = parseConfig(ev.newValue);
    if (synced) applyConfigInPlace(synced);
  });

  window.AntigravityStudio = {
    version: studioVersion,
    open: () => panel?.setOpen(true),
    close: () => panel?.setOpen(false),
    checkUpdate: () => checkStudioUpdate(),
    getConfig: () => ({ ...config }),
    setTheme: (themeId) => updateConfig({ themeId }),
    setLanguage: (language) => updateConfig({ language }),
    setMacOSMode: (macOSMode) => updateConfig({ macOSMode: Boolean(macOSMode) }),
    reset: () => updateConfig({ ...defaultConfig }),
  };
}
